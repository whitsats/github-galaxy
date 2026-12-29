import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  graphUser,
  historyOf,
  lang,
  link,
  percent,
  planetScale,
  ratio,
  seedOf,
  sortRepos,
  themeOf,
  validName,
  type Repo,
} from '../src/model.ts'

const url = 'https://github.com/example/project'
const day = (n: number) => `2026-03-${String(n).padStart(2, '0')}T00:00:00Z`

function repo(fields: Partial<Repo> = {}): Repo {
  return {
    name: 'project',
    url,
    description: '',
    createdAt: day(2),
    isArchived: false,
    isFork: false,
    languages: [],
    history: false,
    events: [],
    ...fields,
  }
}

test('login validation permits mixed case, numbers and at most 39 characters', () => {
  for (const name of ['a', '7', 'A-b2-C', 'x'.repeat(39)]) assert.ok(validName(name), name)
  for (const name of ['', 'x'.repeat(40), '-x', 'x-', 'a--b', 'a_b', 'a.b', 'a/b', '@user', ' x', '昵称']) {
    assert.equal(validName(name), false, name)
  }
})

test('homepage links must be absolute HTTP(S) URLs', () => {
  assert.equal(link('https://example.org'), 'https://example.org/')
  assert.equal(link('http://example.org/demo?q=1#view'), 'http://example.org/demo?q=1#view')
  for (const input of [
    undefined,
    '',
    '/relative',
    '//example.org',
    'data:text/plain,hi',
    'javascript:void(0)',
  ]) {
    assert.equal(link(input), undefined)
  }
})

test('language proportions honor byte counts and format very small nonzero shares', () => {
  const languages = [lang('Python', 24), lang('Custom', 1, '#abcdab')]
  const r = repo({ languages, bytes: 25 })
  assert.equal(ratio(r, languages[0]), 0.96)
  assert.equal(languages[1].color, '#abcdab')
  assert.equal(lang('Unknown', 0).color, '#b6c5ff')
  assert.equal(ratio(repo({ languages }), languages[1]), 0.5)
  assert.equal(ratio(repo({ languages, bytes: 0 }), languages[0]), 0.5)
  assert.deepEqual([0, 0.0001, 0.001, 1 / 3, 1].map(percent), ['0%', '<0.1%', '0.1%', '33.3%', '100%'])
})

test('theme combines languages by terrain and falls back deterministically', () => {
  const languages = [lang('JavaScript', 7), lang('Python', 5), lang('Go', 4)]
  assert.equal(themeOf(repo({ languages })), 'forest')
  assert.equal(themeOf(repo()), 'ice')
  assert.equal(themeOf(repo({ languages: [lang('JavaScript', 0)] })), 'peach')
  const custom = repo({ languages: [lang('Custom', 147)] })
  assert.equal(themeOf(custom), themeOf(structuredClone(custom)))
  assert.ok(['ice', 'forest', 'peach'].includes(themeOf(custom)))
  assert.equal(seedOf('repo-a'), seedOf(['repo', 'a'].join('-')))
  assert.notEqual(seedOf('repo-a'), seedOf('repo-b'))
})

test('scale distinguishes unknown and empty repos, caps very large repos and marks forks', () => {
  assert.ok(planetScale(repo({ bytes: 0 })) < planetScale(repo({ bytes: 100 })))
  assert.equal(planetScale(repo()), 0.92)
  assert.equal(planetScale(repo({ bytes: 1e12 })), 1.13)
  assert.equal(planetScale(repo({ isFork: true, bytes: 1e12 })), 0.71)
})

test('curation applies only to the featured account and does not reorder source data', () => {
  const source = [
    repo({ name: 'fork', isFork: true, createdAt: day(4) }),
    repo({ name: 'margin', createdAt: day(1) }),
    repo({ name: 'recent', createdAt: day(3) }),
  ]
  const names = (repos: Repo[]) => repos.map((r) => r.name)
  assert.deepEqual(names(sortRepos(source, 'example')), ['recent', 'margin', 'fork'])
  assert.deepEqual(names(sortRepos(source, 'Whitsats')), ['margin', 'recent', 'fork'])
  assert.deepEqual(names(source), ['fork', 'margin', 'recent'])
})

test('REST history prefers the human-readable repo URL and skips missing evidence', () => {
  const rest = { created_at: day(1), html_url: url, url: 'https://api.github.com/repos/example/project' }
  const events = historyOf(rest)
  assert.equal(events.length, 1)
  assert.equal(events[0].kind, 'created')
  assert.equal(events[0].date, day(1))
  assert.equal(events[0].url, url)
  assert.deepEqual(
    historyOf({
      created_at: day(1),
      defaultBranchRef: null,
      releases: { nodes: [{ tagName: 'draft', publishedAt: null, url }] },
      issues: { nodes: [{ createdAt: day(2), url: '' }] },
    }),
    [],
  )
})

test('events preserve pre-import commits, release types and original source links', () => {
  const commit = { messageHeadline: 'Initial experiment', committedDate: day(1), url: url + '/commit/42' }
  const events = historyOf({
    createdAt: day(2),
    url,
    defaultBranchRef: { target: { history: { nodes: [commit] } } },
    releases: {
      nodes: [
        { tagName: 'v1', publishedAt: day(4), url: url + '/releases/tag/v1', isPrerelease: false },
        { tagName: 'rc', publishedAt: day(3), url: url + '/releases/tag/rc', isPrerelease: true },
      ],
    },
  })
  assert.deepEqual(
    events.map((e) => [e.kind, e.title, e.state, e.date, e.url]),
    [
      ['commit', commit.messageHeadline, undefined, day(1), commit.url],
      ['created', '在 GitHub 创建仓库', undefined, day(2), url],
      ['release', 'rc', '预发布', day(3), url + '/releases/tag/rc'],
      ['release', 'v1', '正式版', day(4), url + '/releases/tag/v1'],
    ],
  )
})

test('creation, closure and merge are separate events, with no double count for merged PRs', () => {
  const events = historyOf({
    pullRequests: {
      nodes: [
        { title: 'accepted', url: url + '/pull/1', createdAt: day(2), mergedAt: day(6), closedAt: day(7) },
        { title: 'declined', url: url + '/pull/2', createdAt: day(3), mergedAt: null, closedAt: day(5) },
        { title: 'pending', url: url + '/pull/3', createdAt: day(8), mergedAt: null, closedAt: null },
      ],
    },
    issues: { nodes: [{ title: 'bug', url: url + '/issues/4', createdAt: day(1), closedAt: day(4) }] },
    milestones: {
      nodes: [{ title: 'goal', url: url + '/milestone/1', createdAt: day(9), closedAt: day(10) }],
    },
  })
  assert.deepEqual(
    events.map((e) => [e.kind, e.title, e.state, e.date]),
    [
      ['issue', 'bug', '已创建', day(1)],
      ['pr', 'accepted', '已创建', day(2)],
      ['pr', 'declined', '已创建', day(3)],
      ['issue', 'bug', '已关闭', day(4)],
      ['pr', 'declined', '已关闭', day(5)],
      ['pr', 'accepted', '已合并', day(6)],
      ['pr', 'pending', '已创建', day(8)],
      ['milestone', 'goal', '已创建', day(9)],
      ['milestone', 'goal', '已关闭', day(10)],
    ],
  )
})

test('GraphQL metadata alone does not claim a complete history or invent activity', () => {
  const user = { login: 'example', avatarUrl: 'https://example.org/avatar' }
  assert.deepEqual(graphUser({ ...user, repositories: { nodes: [] } }).repos, [])
  const [r] = graphUser({
    ...user,
    repositories: {
      nodes: [
        {
          name: 'Empty.Project',
          url,
          description: null,
          homepageUrl: 'bad URL',
          createdAt: day(2),
          isFork: false,
          isArchived: true,
          isEmpty: true,
          defaultBranchRef: null,
          languages: { edges: [], totalSize: 0 },
        },
      ],
    },
  }).repos
  assert.equal(r.name, 'Empty.Project')
  assert.equal(r.description, '')
  assert.equal(r.homepageUrl, undefined)
  assert.equal(r.history, false)
  assert.equal(r.bytes, 0)
  assert.ok(r.isArchived && r.isEmpty)
  assert.deepEqual(
    r.events.map((e) => e.kind),
    ['created'],
  )
})

test('the bundled public snapshot retains exact names, fork lineage and chronological histories', () => {
  const raw = JSON.parse(readFileSync(new URL('../public/whitsats.json', import.meta.url), 'utf8'))
  const { login, avatarUrl, repos } = graphUser(raw)
  assert.equal(login, 'whitsats')
  assert.equal(avatarUrl, raw.avatarUrl)
  assert.equal(repos.length, raw.repositories.totalCount)
  assert.equal(new Set(repos.map((r) => r.url)).size, repos.length)
  assert.deepEqual(
    repos.slice(0, 4).map((r) => r.name),
    ['dsh-composer-pet', 'margin', 'langgraph-agent-course', 'Project-models'],
  )
  assert.equal(themeOf(repos[0]), 'forest')
  assert.equal(repos.find((r) => r.name === 'muse-gadget-sdk')?.parent, 'meta/muse-gadget-sdk')
  for (const r of repos) {
    assert.equal(r.url, 'https://github.com/whitsats/' + r.name)
    assert.ok(r.history)
    assert.equal(r.events.filter((e) => e.kind === 'created').length, 1, r.name)
    const dates = r.events.map((e) => e.date)
    assert.deepEqual(dates, [...dates].sort(), r.name)
  }
  // Counts refer only to the checked-in snapshot, not all activity on GitHub.
  const totals: Record<string, number> = {}
  for (const event of repos.flatMap((r) => r.events)) totals[event.kind] = (totals[event.kind] ?? 0) + 1
  assert.deepEqual(totals, { created: 28, commit: 526, release: 14, pr: 6, issue: 16 })
})
