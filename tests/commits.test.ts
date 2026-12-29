import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadOlderCommits, loadPlanet } from '../src/api.ts'
import { commitWindow, graphUser } from '../src/model.ts'

const signal = new AbortController().signal
const sha = (n: number) => n.toString(16).padStart(40, '0')
const url = 'https://github.com/catalog/example'
const history = Array.from({ length: 101 }, (_, i) => ({
  sha: sha(i),
  html_url: url + '/commit/' + sha(i),
  commit: { message: 'change ' + i, committer: { date: new Date(Date.UTC(2025, 0, 1 - i)).toISOString() } },
}))
const example = () =>
  graphUser({
    login: 'catalog',
    repositories: {
      nodes: [
        {
          name: 'example',
          url,
          createdAt: '2024-01-01T00:00:00Z',
          languages: { totalSize: 40, edges: [] },
          releases: { nodes: [] },
          issues: {
            nodes: [
              { title: 'done', url: url + '/issues/1', createdAt: '2025-01-01', closedAt: '2025-02-01' },
            ],
          },
          defaultBranchRef: {
            target: {
              history: {
                nodes: history.slice(0, 10).map((c) => ({
                  oid: c.sha,
                  url: c.html_url,
                  committedDate: c.commit.committer.date,
                  messageHeadline: c.commit.message,
                })),
              },
            },
          },
        },
      ],
    },
  }).repos[0]

test('the snapshot exposes pagination only for the truncated history and pins the original tip', () => {
  const data = JSON.parse(readFileSync(new URL('../public/whitsats.json', import.meta.url), 'utf8'))
  const incomplete = graphUser(data).repos.filter((r) => r.commits?.next)
  assert.deepEqual(
    incomplete.map((r) => r.name),
    ['muse-gadget-sdk'],
  )
  assert.equal(incomplete[0].commits?.total, 637)
  assert.equal(incomplete[0].commits?.next, 2)
  assert.equal(commitWindow(sha(7), 100, 100, 100)?.next, undefined)
  assert.equal(commitWindow(sha(7), 10, 10)?.next, 1)
})

test('an overlapping GraphQL window is deduplicated by commit SHA without losing issue transitions or selection', async (t) => {
  const repo = example()
  const selected = repo.events.find((e) => e.kind === 'commit')!
  const requests: URL[] = []
  t.mock.method(globalThis, 'fetch', async (target: string, opts: RequestInit) => {
    const path = new URL(target)
    requests.push(path)
    assert.equal(path.origin, 'https://api.github.com')
    assert.equal(path.searchParams.get('sha'), sha(0))
    assert.equal(path.searchParams.get('per_page'), '100')
    assert.equal(opts.credentials, 'omit')
    assert.equal(new Headers(opts.headers).has('Authorization'), false)
    return Response.json(path.searchParams.get('page') === '1' ? history.slice(0, 100) : history.slice(99))
  })
  const page1 = await loadOlderCommits('catalog', repo, signal)
  assert.equal(page1.commits?.next, 2)
  assert.equal(page1.events.filter((e) => e.kind === 'commit').length, 100)
  assert.deepEqual(await loadOlderCommits('catalog', repo, signal), page1)
  const page2 = await loadOlderCommits('catalog', page1, signal)
  assert.equal(page2.commits?.next, undefined)
  assert.equal(page2.events.filter((e) => e.kind === 'commit').length, 101)
  assert.equal(page2.events.filter((e) => e.kind === 'issue').length, 2)
  assert.ok(page2.events.indexOf(selected) > repo.events.indexOf(selected))
  const dates = page2.events.map((e) => e.date)
  assert.deepEqual(dates, [...dates].sort())
  assert.equal(await loadOlderCommits('catalog', page2, signal), page2)
  assert.equal(requests.length, 2)
})

test('REST pages pin the tip, propagate abort and allow a retry after rate limiting', async (t) => {
  const repo = { ...example(), history: false }
  let pages = 0
  t.mock.method(globalThis, 'fetch', async (target: string) => {
    const path = new URL(target)
    if (!path.pathname.endsWith('/commits')) return Response.json([])
    if (!path.searchParams.has('page')) return Response.json(history.slice(0, 100))
    pages++
    assert.equal(path.searchParams.get('page'), '2')
    return pages === 1 ? new Response(null, { status: 429 }) : Response.json(history.slice(100))
  })
  const initial = await loadPlanet('rest', repo, true, signal)
  assert.equal(initial.commits?.next, 2)
  assert.equal(pages, 0)
  await assert.rejects(loadOlderCommits('rest', initial, AbortSignal.abort()), { name: 'AbortError' })
  await assert.rejects(loadOlderCommits('rest', initial, signal), /限制/)
  const final = await loadOlderCommits('rest', initial, signal)
  assert.equal(final.commits?.next, undefined)
  assert.equal(final.events.filter((e) => e.kind === 'commit').length, 101)
  assert.equal(pages, 2)
})
