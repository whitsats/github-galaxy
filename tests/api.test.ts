import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { loadUser, loadPlanet, contributors } from '../src/api.ts'
import { graphUser } from '../src/model.ts'

const signal = new AbortController().signal
const date = '2023-05-05T00:00:00Z'

function stub(t: TestContext, respond: (url: URL) => unknown) {
  const seen: URL[] = []
  t.mock.method(globalThis, 'fetch', async (target: string, options: RequestInit) => {
    const url = new URL(target)
    assert.equal(url.origin, 'https://api.github.com')
    assert.equal(options.credentials, 'omit')
    assert.equal(new Headers(options.headers).has('Authorization'), false)
    seen.push(url)
    const body = respond(url)
    return body instanceof Response ? body : Response.json(body)
  })
  return seen
}

function project(owner: string, name = 'demo') {
  return {
    name,
    html_url: 'https://github.com/' + owner + '/' + name,
    owner: { login: owner },
    created_at: date,
    description: 'first',
    language: 'Python',
    visibility: 'public',
    private: false,
    fork: false,
    archived: false,
  }
}

test('cached details preserve current metadata and manual refresh invalidates all three detail types', async (t) => {
  let revision = 1
  const login = 'refresh'
  const calls = stub(t, ({ pathname }) => {
    if (pathname === '/users/refresh') return { login }
    if (pathname === '/users/refresh/repos')
      return [{ ...project(login), description: 'round-' + revision }]
    if (pathname.endsWith('/languages')) return { Ruby: revision, Python: revision * 10 }
    if (pathname.endsWith('/contributors')) return [{ login: 'friend-' + revision, type: 'User' }]
    if (pathname.endsWith('/commits')) {
      return [
        {
          html_url: 'https://github.com/refresh/demo/commit/abc',
          commit: { message: 'v' + revision + '\n\nbody', committer: { date } },
        },
      ]
    }
    return []
  })
  const [first] = (await loadUser(login, signal)).repos
  const meta = await loadPlanet(login, first, false, signal)
  assert.equal(meta.bytes, 11)
  assert.equal(meta.languages[0].name, 'Python')
  assert.equal(calls.length, 3)
  const details = await loadPlanet(login, meta, true, signal)
  assert.equal(details.history, true)
  assert.equal(details.events.at(-1)?.title, 'v1')
  const history = calls.slice(3)
  assert.equal(history.length, 5)
  for (const url of history) assert.equal(url.searchParams.get('per_page'), '100')
  assert.deepEqual(await contributors(login, details), ['friend-1'])
  const cached = await loadPlanet(
    login,
    { ...first, description: 'edited title', isArchived: true },
    true,
    signal,
  )
  assert.equal(cached.description, 'edited title')
  assert.equal(cached.isArchived, true)
  assert.equal(cached.bytes, 11)
  assert.deepEqual(cached.events, details.events)
  assert.equal(calls.length, 9)
  revision++
  const [newer] = (await loadUser(login, signal, true)).repos
  const refreshed = await loadPlanet(login, newer, true, signal)
  assert.equal(refreshed.description, 'round-2')
  assert.equal(refreshed.bytes, 22)
  assert.equal(refreshed.events.at(-1)?.title, 'v2')
  assert.deepEqual(await contributors(login, refreshed), ['friend-2'])
})

test('empty repository is compatible with GitHub 409 on commits and retains public issues', async (t) => {
  const login = 'empty'
  stub(t, ({ pathname }) => {
    if (pathname === '/users/empty') return { login }
    if (pathname === '/users/empty/repos') return [{ ...project(login), language: null }]
    if (pathname.endsWith('/languages')) return {}
    if (pathname.endsWith('/commits'))
      return Response.json({ message: 'Git Repository is empty.' }, { status: 409 })
    if (pathname.endsWith('/issues'))
      return [
        { title: 'Plan', created_at: date, html_url: 'https://github.com/empty/demo/issues/1' },
        {
          title: 'Exclude PR',
          created_at: date,
          html_url: 'https://github.com/empty/demo/pull/1',
          pull_request: {},
        },
      ]
    return []
  })
  const [repo] = (await loadUser(login, signal)).repos
  const full = await loadPlanet(login, repo, true, signal)
  assert.equal(full.history, true)
  assert.equal(full.isEmpty, true)
  assert.equal(full.bytes, 0)
  assert.deepEqual(
    full.events.map((e) => e.kind),
    ['created', 'issue'],
  )
  assert.deepEqual(await contributors(login, full), [])
})

test('a failed endpoint leaves other events usable and does not poison retries', async (t) => {
  const login = 'partial'
  let recovering = false
  stub(t, ({ pathname }) => {
    if (pathname === '/users/partial') return { login }
    if (pathname === '/users/partial/repos') return [project(login)]
    if (pathname.endsWith('/languages'))
      return recovering ? { Python: 10 } : new Response(null, { status: 503 })
    if (pathname.endsWith('/milestones') && !recovering) return new Response(null, { status: 503 })
    if (pathname.endsWith('/releases')) {
      return [
        { tag_name: 'v1', published_at: date, html_url: 'https://github.com/partial/demo/releases/tag/v1' },
      ]
    }
    return []
  })
  const [repo] = (await loadUser(login, signal)).repos
  const partial = await loadPlanet(login, repo, true, signal)
  assert.equal(partial.history, false)
  assert.equal(partial.bytes, undefined)
  assert.equal(partial.languages[0].name, 'Python')
  assert.deepEqual(
    partial.events.map((e) => e.kind),
    ['created', 'release'],
  )
  recovering = true
  const complete = await loadPlanet(login, partial, true, signal)
  assert.equal(complete.history, true)
  assert.equal(complete.bytes, 10)
  assert.deepEqual(complete.events, partial.events)
})

test('public access reports rate limits without prompting for sign-in', async (t) => {
  const reset = String(Math.floor(Date.now() / 1000) + 90)
  stub(t, ({ pathname }) =>
    pathname.endsWith('known')
      ? new Response(null, {
          status: 403,
          headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset },
        })
      : new Response(null, { status: 429 }),
  )
  await assert.rejects(loadUser('known', signal), {
    message: 'GitHub 暂时限制了访问，请在约 2 分钟后重试。',
  })
  await assert.rejects(loadUser('limited', signal), { message: 'GitHub 暂时限制了访问，请稍后再试。' })
})

test('an unavailable second page does not discard public stars or cache a partial result', async (t) => {
  const login = 'paged'
  let failed = true
  stub(t, ({ pathname, searchParams }) => {
    if (pathname === '/users/paged') return { login }
    if (searchParams.get('page') === '1')
      return Array.from({ length: 100 }, (_, i) => project(login, String(i)))
    if (failed) return new Response(null, { status: 429 })
    return [
      project(login, 'last'),
      { ...project(login, 'private'), private: true },
      { ...project(login, 'internal'), visibility: 'internal' },
      project('different-owner'),
    ]
  })
  const partial = await loadUser(login, signal)
  assert.equal(partial.partial, true)
  assert.equal(partial.repos.length, 100)
  failed = false
  const recovered = await loadUser(login, signal)
  assert.equal(recovered.repos.length, 101)
  assert.ok(recovered.repos.some((repo) => repo.name === 'last'))
})

test('GraphQL drops unavailable or nonpublic nodes and supports missing language breakdowns', () => {
  const info = {
    name: 'example',
    url: 'https://github.com/any/example',
    createdAt: date,
    primaryLanguage: { name: 'C' },
  }
  const u = graphUser({
    login: 'any',
    repositories: {
      nodes: [
        null,
        { ...info, visibility: 'PRIVATE' },
        { ...info, isPrivate: true },
        { ...info, parent: { nameWithOwner: 'secret/parent', visibility: 'PRIVATE' } },
      ],
    },
  })
  assert.equal(u.repos.length, 1)
  assert.equal(u.repos[0].parent, undefined)
  assert.equal(u.repos[0].bytes, undefined)
  assert.equal(u.repos[0].languages[0].name, 'C')
})
