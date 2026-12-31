import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import {
  TOKEN_CREATE_URL,
  authSession,
  checkStar,
  connectPersonalToken,
  loadReadme,
  loadUser,
  loggedIn,
  logout,
  setRepositoryStar,
  starPermission,
  starState,
  loadStarred,
} from '../src/api.ts'
import { repositoryTarget, starLight, type Repo } from '../src/model.ts'
import { starStops } from '../src/itinerary.ts'
import { readmeUrl } from '../src/readmeLinks.ts'

const repo: Repo = {
  name: 'garden',
  url: 'https://github.com/rose/garden',
  createdAt: '2026-01-02',
  description: '',
  isArchived: false,
  isFork: false,
  languages: [],
  events: [],
  history: false,
  stargazerCount: 12,
}
const signal = new AbortController().signal
const profile = { login: 'luna', avatar_url: 'https://avatars.githubusercontent.com/u/1' }
const star = '/user/starred/rose/garden'
function fixture(
  t: TestContext,
  handler: (path: string, request: RequestInit) => Promise<Response> | Response,
  headers?: HeadersInit,
) {
  logout()
  t.after(logout)
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const parsed = new URL(url)
    assert.equal(parsed.origin, 'https://api.github.com')
    assert.equal(init.credentials, 'omit')
    if (parsed.pathname === '/user') return Response.json(profile, { headers })
    return handler(parsed.pathname + parsed.search, init)
  })
}

test('the Token creation link asks for Starring only, and a classic read-only token can still browse', async (t) => {
  const link = new URL(TOKEN_CREATE_URL)
  assert.equal(link.pathname, '/settings/personal-access-tokens/new')
  assert.deepEqual(
    [...link.searchParams],
    [
      ['name', 'CodeOrbit'],
      ['starring', 'write'],
    ],
  )
  fixture(
    t,
    (path, init) => {
      assert.equal(path, '/graphql')
      assert.match(JSON.parse(String(init.body)).query, /stargazerCount\s+viewerHasStarred/)
      return Response.json({
        data: {
          user: {
            login: 'rose',
            avatarUrl: '',
            repositories: { nodes: [{ ...repo, visibility: 'PUBLIC', viewerHasStarred: true }] },
          },
        },
      })
    },
    { 'x-oauth-scopes': '' },
  )
  await connectPersonalToken('ghp_read', false)
  const u = await loadUser('rose', signal)
  assert.equal(u.repos[0].stargazerCount, 12)
  assert.equal(starState(repo).starred, true)
  assert.equal(starPermission(), 'read')
  await assert.rejects(setRepositoryStar(repo, false), /Starring/)
  assert.equal(loggedIn(), true)
  logout()
  assert.equal(starState(repo).starred, undefined)
})

test('204 and 404 map to starred and unstarred, no duplicate writes or local updates before confirmation', async (t) => {
  const methods: string[] = []
  fixture(t, (path, init) => {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer github_pat_fake')
    assert.equal(path, star)
    methods.push(init.method ?? 'GET')
    if (init.method) assert.equal(init.redirect, 'error')
    return new Response(null, { status: init.method ? 204 : 404 })
  })
  await connectPersonalToken('github_pat_fake', false)
  await checkStar(repo, signal)
  assert.equal(starState(repo).starred, false)
  const first = setRepositoryStar(repo, true)
  assert.ok(starState(repo).pending)
  assert.equal(starState(repo).starred, false)
  await Promise.all([first, setRepositoryStar(repo, true)])
  assert.equal(starState(repo).count, 13)
  assert.equal(starState(repo).starred, true)
  await setRepositoryStar(repo, false)
  assert.equal(starState(repo).starred, false)
  assert.equal(starState(repo).count, 12)
  assert.deepEqual(methods, ['GET', 'PUT', 'DELETE'])
  await assert.rejects(setRepositoryStar({ ...repo, url: 'https://github.com/rose/..', name: '..' }, true))
})

test('write failures distinguish rate limits from missing permission and retain the confirmed Star', async (t) => {
  let rate = true
  fixture(t, (_, init) =>
    init.method
      ? Response.json(
          {
            message: rate ? 'API rate limit exceeded' : 'Resource not accessible by personal access token',
          },
          { status: 403 },
        )
      : new Response(null, { status: 204 }),
  )
  await connectPersonalToken('github_pat_fake', false)
  await checkStar(repo, signal)
  await assert.rejects(setRepositoryStar(repo, false), /限制/)
  assert.equal(starPermission(), 'unknown')
  rate = false
  await assert.rejects(setRepositoryStar(repo, false), /Starring/)
  assert.equal(starPermission(), 'read')
  assert.equal(starState(repo).starred, true)
  assert.ok(!starState(repo).pending)
  assert.ok(loggedIn())
})

test('a slow PUT cannot leak into a new session', async (t) => {
  let complete!: (r: Response) => void
  const slow = new Promise<Response>((resolve) => (complete = resolve))
  fixture(t, (_, init) => (init.method ? slow : new Response(null, { status: 404 })))
  await connectPersonalToken('first', false)
  const old = authSession()
  await checkStar(repo, signal)
  const put = setRepositoryStar(repo, true)
  await connectPersonalToken('second', false)
  complete(new Response(null, { status: 204 }))
  await assert.rejects(put, { name: 'AbortError' })
  assert.ok(old.aborted)
  assert.deepEqual(starState(repo), {})
})

test('Star pages use the full unfiltered length and only expose valid public stops, shared across case changes', async (t) => {
  const item = {
    owner: { login: 'rose' },
    name: 'garden',
    html_url: repo.url,
    created_at: repo.createdAt,
    stargazers_count: 10,
    visibility: 'public',
    private: false,
    language: 'Rust',
  }
  const hidden = {
    ...item,
    private: true,
    visibility: 'private',
    name: 'private',
    html_url: 'https://github.com/rose/private',
  }
  fixture(t, (path) => {
    if (path.startsWith('/user/starred?')) return Response.json([item, ...Array(99).fill(hidden)])
    assert.ok(path.startsWith('/users/colleague/starred?'))
    return Response.json([
      { ...item, owner: { login: 'ROSE' }, html_url: 'https://github.com/ROSE/garden' },
      { ...item, html_url: 'https://example.org/rose/garden' },
      hidden,
    ])
  })
  await connectPersonalToken('github_pat_fake', false)
  const mine = await loadStarred(undefined, 1, signal)
  const theirs = await loadStarred('colleague', 1, signal)
  assert.equal(mine.stops.length, 1)
  assert.equal(mine.next, 2)
  assert.equal(theirs.stops.length, 1)
  const source = { kind: 'shared', login: 'colleague' } as const
  assert.equal(starStops(source, mine.stops, [...theirs.stops, ...theirs.stops], 'Rust').length, 1)
  assert.equal(starStops(source, mine.stops, theirs.stops, 'Python').length, 0)
  logout()
  await assert.rejects(loadStarred(undefined, 1, signal), /Token/)
})

test('returning to a constellation restores later pages until refresh or a confirmed Star', async (t) => {
  let pages = 0
  fixture(t, (path, init) => {
    if (init.method === 'DELETE') return new Response(null, { status: 204 })
    pages++
    const item = {
      owner: { login: 'rose' },
      name: repo.name,
      html_url: repo.url,
      created_at: repo.createdAt,
      stargazers_count: 12,
      private: false,
    }
    return Response.json(path.endsWith('page=2') ? [item] : Array(100).fill({ private: true }))
  })
  await connectPersonalToken('github_pat_fake', false)
  const first = () => loadStarred(undefined, 1, signal)
  assert.equal((await first()).next, 2)
  await loadStarred(undefined, 2, signal)
  const restored = await first()
  assert.equal(restored.stops[0].repo.url, repo.url)
  assert.equal(restored.next, 0)
  assert.equal(pages, 2)
  await loadStarred(undefined, 1, signal, true)
  assert.equal((await first()).next, 2)
  await setRepositoryStar(repo, false)
  await first()
  assert.equal(pages, 4)
})

test('README preserves UTF-8, directory and branch and caches a successful response; missing files are distinct', async (t) => {
  const text = '## 你好，🌍'
  let calls = 0
  fixture(t, (path, init) => {
    assert.equal(new Headers(init.headers).has('Authorization'), false)
    if (path.includes('empty')) return new Response(null, { status: 404 })
    assert.equal(path, '/repos/rose/garden/readme')
    calls++
    return Response.json({
      encoding: 'base64',
      content: Buffer.from(text).toString('base64'),
      path: 'docs/README.md',
      html_url: repo.url + '/blob/release/one/docs/README.md',
    })
  })
  const f = await loadReadme('rose', repo, signal)
  assert.equal(f?.text, text)
  assert.equal(f?.branch, 'release/one')
  assert.equal((await loadReadme('rose', repo, signal))?.text, text)
  assert.equal(calls, 1)
  assert.equal(
    await loadReadme('rose', { ...repo, url: 'https://github.com/rose/empty', name: 'empty' }, signal),
    null,
  )
  assert.equal(
    readmeUrl('../logo.png', true, repo.url, f!),
    'https://raw.githubusercontent.com/rose/garden/release/one/logo.png',
  )
  assert.equal(
    readmeUrl('./more.md#help', false, repo.url, f!),
    repo.url + '/blob/release/one/docs/more.md#help',
  )
  for (const bad of [
    'javascript:alert(0)',
    'data:text/html,hello',
    'file:///secret',
    'https://person:secret@example.org',
  ])
    assert.equal(readmeUrl(bad, false, repo.url, f!), '')
  assert.equal(repositoryTarget('https://github.com/rose/garden/issues'), undefined)
  assert.deepEqual(repositoryTarget(repo.url), { login: 'rose', name: 'garden' })
})

test('starlight can distinguish small projects and caps the brightness of popular ones', () => {
  assert.equal(starLight(), 0)
  assert.ok(starLight(1) > 0)
  assert.ok(starLight(30) > starLight(1))
  assert.equal(starLight(100000), 1)
})
