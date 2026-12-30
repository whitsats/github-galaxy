import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import {
  loadUser,
  loadPlanet,
  contributors,
  contributorCrew,
  contributorPage,
  popularRoute,
  connectPersonalToken,
  clearPersonalToken,
  authMode,
  loggedIn,
  logout,
  rateLimitInfo,
  tokenRemembered,
  userInfo,
} from '../src/api.ts'
import { graphUser } from '../src/model.ts'
import { destination, nextStation, visitedByOwner } from '../src/itinerary.ts'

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

test('a full contributor response still offers the next batch after filtering', async (t) => {
  const calls = stub(t, ({ pathname, searchParams }) => {
    if (pathname === '/users/studio') return { login: 'studio' }
    if (pathname === '/users/studio/repos') return [project('studio')]
    assert.equal(searchParams.get('per_page'), '100')
    return searchParams.get('page') === '1'
      ? Array.from({ length: 100 }, (_, i) => ({ type: i ? 'User' : 'Bot', login: 'member-' + i }))
      : [{ type: 'User', login: 'far' }]
  })
  const [repo] = (await loadUser('studio', signal)).repos
  const first = await contributorPage('studio', repo, 1)
  assert.equal(first.members.length, 99)
  assert.equal(first.more, true)
  assert.deepEqual(await contributorPage('studio', repo, 2), { members: [{ login: 'far' }], more: false })
  await contributorPage('studio', repo, 2)
  await assert.rejects(contributorPage('studio', repo, 0))
  assert.equal(calls.length, 4)
})

test('popular routes cache public search results and choose unseen destinations first', async (t) => {
  const item = (name: string, stars: number) => ({
    ...project('sky', name),
    created_at: new Date().toISOString(),
    stargazers_count: stars,
  })
  const calls = stub(t, ({ pathname, searchParams }) => {
    assert.equal(pathname, '/search/repositories')
    assert.match(
      searchParams.get('q')!,
      /created:>=.* is:public archived:false fork:false stars:>0 language:C\+\+$/,
    )
    assert.equal(searchParams.get('sort'), 'stars')
    assert.equal(searchParams.get('order'), 'desc')
    return {
      items: [
        item('sea', 17),
        item('moon', 52),
        item('sea', 17),
        item('snow', 5),
        { ...item('private', 43), private: true },
        { ...item('mirror', 77), fork: true },
        { ...item('bad', 71), html_url: 'https://example.org/sky/bad' },
      ],
    }
  })
  const route = await popularRoute('C++', signal)
  assert.deepEqual(
    route.stops.map((s) => s.repo.name),
    ['moon', 'sea', 'snow'],
  )
  const urls = route.stops.map((s) => s.repo.url)
  assert.equal(nextStation(route, 0, [urls[1]]), 2)
  assert.equal(nextStation(route, 0, [urls[1]], true), 2)
  assert.equal(nextStation(route, 2, []), 0)
  assert.equal(nextStation(route, 1, urls), -1)
  assert.notEqual(nextStation(route, 1, urls, true), 1)
  assert.equal(visitedByOwner(urls, 'SKY'), 3)
  assert.equal(destination({ route, index: 1 }).repos[0].name, 'sea')
  await popularRoute('C++', signal)
  await assert.rejects(popularRoute('bogus', signal))
  assert.equal(calls.length, 1)
  await popularRoute('C++', signal, true)
  assert.equal(calls.length, 2)
})

test('the archive and its room share one roster of human contributors', async (t) => {
  const calls = stub(t, ({ pathname }) => {
    if (pathname === '/users/crew') return { login: 'crew' }
    if (pathname === '/users/crew/repos') return [project('crew')]
    return [
      { type: 'User', login: 'Crew', contributions: 12 },
      { type: 'Bot', login: 'bot' },
      {
        type: 'User',
        login: 'spark',
        avatar_url: 'https://avatars.githubusercontent.com/u/34?v=4',
        contributions: 8,
      },
      { type: 'User', login: 'Spark' },
      { type: 'User', login: 'newbie', avatar_url: 'https://example.com/avatar' },
    ]
  })
  const [repo] = (await loadUser('crew', signal)).repos
  assert.deepEqual(await contributorCrew('crew', repo), [
    { login: 'Crew', contributions: 12 },
    { login: 'spark', avatarUrl: 'https://avatars.githubusercontent.com/u/34?v=4&s=128', contributions: 8 },
    { login: 'newbie' },
  ])
  assert.deepEqual(await contributors('crew', repo), ['Crew', 'spark', 'newbie'])
  assert.equal(calls.length, 3)
})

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

test('personal token verifies via /user, switches loadUser & loadPlanet to direct GitHub GraphQL, and cleans up on logout', async (t) => {
  t.after(() => clearPersonalToken())
  const calls: { url: string; method: string; auth: string | null }[] = []
  t.mock.method(globalThis, 'fetch', async (target: string, options: RequestInit = {}) => {
    const url = new URL(target)
    assert.equal(url.origin, 'https://api.github.com')
    assert.equal(options.credentials, 'omit')
    const headers = new Headers(options.headers)
    calls.push({ url: url.pathname, method: options.method || 'GET', auth: headers.get('Authorization') })
    if (url.pathname === '/user') {
      if (headers.get('Authorization') === 'Bearer bad_tok') {
        return new Response(null, { status: 401 })
      }
      return Response.json(
        { login: 'alice', avatar_url: 'https://avatars.githubusercontent.com/u/1' },
        {
          headers: {
            'x-ratelimit-remaining': '4998',
            'x-ratelimit-limit': '5000',
            'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800),
          },
        },
      )
    }
    if (url.pathname === '/graphql') {
      assert.equal(options.method, 'POST')
      const payload = JSON.parse(String(options.body || '{}'))
      // The same query must work for individual accounts and organizations.
      assert.match(payload.query, /user:\s*repositoryOwner\(login: \$login\)/)
      if (payload.variables?.repo) {
        return Response.json({
          data: {
            user: {
              login: 'octo',
              avatarUrl: 'https://avatars.githubusercontent.com/u/2',
              repository: {
                name: 'nebula',
                url: 'https://github.com/octo/nebula',
                description: 'GraphQL single history',
                createdAt: date,
                isArchived: false,
                isFork: false,
                isEmpty: false,
                visibility: 'PUBLIC',
                owner: { login: 'octo' },
                primaryLanguage: { name: 'TypeScript' },
                languages: { totalSize: 4200, edges: [{ size: 4200, node: { name: 'TypeScript' } }] },
                releases: {
                  nodes: [
                    {
                      tagName: 'v1.0.0',
                      publishedAt: date,
                      url: 'https://github.com/octo/nebula/releases/tag/v1.0.0',
                      isPrerelease: false,
                    },
                  ],
                },
                issues: { nodes: [] },
                pullRequests: { nodes: [] },
                milestones: { nodes: [] },
                defaultBranchRef: {
                  name: 'main',
                  target: {
                    history: {
                      totalCount: 1,
                      nodes: [
                        {
                          oid: '0123456789abcdef0123456789abcdef01234567',
                          messageHeadline: 'feat: direct graphql',
                          committedDate: date,
                          url: 'https://github.com/octo/nebula/commit/0123456789abcdef0123456789abcdef01234567',
                        },
                      ],
                    },
                  },
                },
              },
            },
            rateLimit: {
              remaining: 4990,
              limit: 5000,
              resetAt: new Date(Date.now() + 1800000).toISOString(),
            },
          },
        })
      }
      return Response.json({
        data: {
          user: {
            login: 'octo',
            avatarUrl: 'https://avatars.githubusercontent.com/u/2',
            repositories: {
              totalCount: 1,
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes: [
                {
                  name: 'nebula',
                  url: 'https://github.com/octo/nebula',
                  description: 'GraphQL direct',
                  createdAt: date,
                  isArchived: false,
                  isFork: false,
                  isEmpty: false,
                  visibility: 'PUBLIC',
                  owner: { login: 'octo' },
                  primaryLanguage: { name: 'TypeScript' },
                  languages: { totalSize: 4200, edges: [{ size: 4200, node: { name: 'TypeScript' } }] },
                },
              ],
            },
          },
          rateLimit: {
            remaining: 4995,
            limit: 5000,
            resetAt: new Date(Date.now() + 1800000).toISOString(),
          },
        },
      })
    }
    throw new Error('Unexpected fetch: ' + target)
  })

  await assert.rejects(connectPersonalToken('   ', false, signal), /请先粘贴/)
  await assert.rejects(connectPersonalToken('bad_tok', false, signal), /Token 无效/)
  assert.equal(authMode(), 'guest')
  assert.equal(loggedIn(), false)

  const me = await connectPersonalToken('ghp_valid_readonly_token', false, signal)
  assert.equal(me.login, 'alice')
  assert.equal(authMode(), 'pat')
  assert.equal(loggedIn(), true)
  assert.equal(rateLimitInfo()?.remaining, 4998)

  const uni = await loadUser('octo', signal)
  assert.equal(uni.login, 'octo')
  assert.equal(uni.repos[0].bytes, 4200)
  assert.equal(rateLimitInfo()?.remaining, 4995)

  const full = await loadPlanet('octo', uni.repos[0], true, signal)
  assert.equal(full.history, true)
  assert.ok(full.events.some((e) => e.kind === 'release' && e.title === 'v1.0.0'))
  assert.equal(rateLimitInfo()?.remaining, 4990)
  assert.ok(calls.some((c) => c.url === '/graphql' && c.auth === 'Bearer ghp_valid_readonly_token'))

  clearPersonalToken()
  assert.equal(authMode(), 'guest')
  assert.equal(loggedIn(), false)
  assert.equal(rateLimitInfo(), null)
})

test('profile and contributor requests use GitHub directly and drop credentials on logout', async (t) => {
  tokenStorage(t)
  const calls: [string, string | null][] = []
  t.mock.method(globalThis, 'fetch', async (target: string, options: RequestInit) => {
    assert.equal(options.credentials, 'omit')
    calls.push([target, new Headers(options.headers).get('Authorization')])
    return target.endsWith('/user') ? profile() : Response.json([])
  })
  await assert.rejects(userInfo(), /请先配置/)
  assert.equal(calls.length, 0)
  const [repo] = graphUser({
    login: 'alice',
    repositories: { nodes: [{ name: 'sample', url: 'https://github.com/alice/sample', createdAt: date }] },
  }).repos
  await connectPersonalToken('example', false)
  assert.equal((await userInfo(signal)).login, 'alice')
  await contributors('alice', repo)
  logout()
  await contributors('alice', repo)
  assert.deepEqual(calls, [
    ['https://api.github.com/user', 'Bearer example'],
    ['https://api.github.com/user', 'Bearer example'],
    ['https://api.github.com/repos/alice/sample/contributors?per_page=100&page=1', 'Bearer example'],
    ['https://api.github.com/repos/alice/sample/contributors?per_page=100&page=1', null],
  ])
})

function tokenStorage(t: TestContext) {
  function install(key: 'localStorage' | 'sessionStorage') {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    const items = new Map<string, string>()
    const storage = {
      getItem: (name: string) => items.get(name) ?? null,
      setItem: (name: string, value: string) => items.set(name, value),
      removeItem: (name: string) => items.delete(name),
    }
    Object.defineProperty(globalThis, key, { configurable: true, value: storage })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else Reflect.deleteProperty(globalThis, key)
    })
    return { items, storage }
  }
  t.after(logout)
  return { local: install('localStorage'), session: install('sessionStorage') }
}

function profile(login = 'alice', remaining = 42) {
  return Response.json(
    { login, avatar_url: 'https://avatars.githubusercontent.com/u/1' },
    { headers: { 'x-ratelimit-remaining': String(remaining), 'x-ratelimit-limit': '5000' } },
  )
}

// Simulate a body that completes even after the browser was asked to cancel it.
function slowProfile() {
  const started = Promise.withResolvers<void>()
  const finish = Promise.withResolvers<void>()
  const response = profile('old', 1)
  const read = response.json.bind(response)
  response.json = async () => {
    started.resolve()
    await finish.promise
    return read()
  }
  return { response, started: started.promise, finish: finish.resolve }
}

test('cancelling verification during JSON parsing leaves both storage areas untouched', async (t) => {
  const { local, session } = tokenStorage(t)
  const slow = slowProfile()
  t.mock.method(globalThis, 'fetch', async () => slow.response)
  const ctrl = new AbortController()
  const pending = connectPersonalToken('cancelled', true, ctrl.signal)
  await slow.started
  ctrl.abort()
  slow.finish()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(authMode(), 'guest')
  assert.equal(rateLimitInfo(), null)
  assert.equal(local.items.size + session.items.size, 0)
})

test('a newer verification or logout supersedes an older verification', async (t) => {
  const { local, session } = tokenStorage(t)
  let slow = slowProfile()
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) =>
    new Headers(init.headers).get('Authorization') === 'Bearer first' ? slow.response : profile(),
  )
  const first = connectPersonalToken('first', true)
  await slow.started
  await connectPersonalToken('second', false)
  slow.finish()
  await assert.rejects(first, { name: 'AbortError' })
  assert.equal(local.items.size, 0)
  assert.deepEqual([...session.items.values()], ['second'])
  assert.equal(rateLimitInfo()?.remaining, 42)

  slow = slowProfile()
  const pending = connectPersonalToken('first', true)
  await slow.started
  logout()
  slow.finish()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(authMode(), 'guest')
  assert.equal(local.items.size + session.items.size, 0)
})

test('stale /user JSON and 401 cannot replace a new session or its quota', async (t) => {
  const { local } = tokenStorage(t)
  const slow = slowProfile()
  const late = Promise.withResolvers<Response>()
  const replies = [profile(), slow.response, late.promise, profile('bob', 99)]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  await connectPersonalToken('first', false)
  const body = userInfo()
  await slow.started
  const headers = userInfo()
  await connectPersonalToken('second', true)
  slow.finish()
  late.resolve(new Response(null, { status: 401, headers: profile('old', 0).headers }))
  await assert.rejects(body, { name: 'AbortError' })
  await assert.rejects(headers, { name: 'AbortError' })
  assert.equal(authMode(), 'pat')
  assert.equal(tokenRemembered(), true)
  assert.equal(rateLimitInfo()?.remaining, 99)
  assert.deepEqual([...local.items.values()], ['second'])
})

test('temporary profile errors preserve the token and a current 401 clears it', async (t) => {
  const { local } = tokenStorage(t)
  let status = 200
  t.mock.method(globalThis, 'fetch', async () => {
    if (!status) throw new TypeError('offline')
    return status === 200 ? profile() : new Response(null, { status })
  })
  await connectPersonalToken('remembered', true)
  for (status of [0, 403, 429, 503]) {
    await assert.rejects(userInfo())
    assert.equal(tokenRemembered(), true)
    assert.deepEqual([...local.items.values()], ['remembered'])
  }
  status = 401
  await assert.rejects(userInfo(), /已失效/)
  assert.equal(authMode(), 'guest')
  assert.equal(tokenRemembered(), false)
  assert.equal(local.items.size, 0)
})

test('an expired session cannot cancel verification of a replacement token', async (t) => {
  const { local, session } = tokenStorage(t)
  const slow = slowProfile()
  const replies = [profile(), slow.response, new Response(null, { status: 401 })]
  t.mock.method(globalThis, 'fetch', async () => replies.shift())
  await connectPersonalToken('expired', true)
  const next = connectPersonalToken('replacement', false)
  await slow.started
  await assert.rejects(loadUser('alice', signal), /已失效/)
  assert.equal(local.items.size, 0)
  slow.finish()
  await next
  assert.equal(authMode(), 'pat')
  assert.deepEqual([...session.items.values()], ['replacement'])
})

test('blocked storage operations degrade independently to session storage or memory', async (t) => {
  const { local, session } = tokenStorage(t)
  const blocked = () => {
    throw new Error('Storage blocked')
  }
  t.mock.method(globalThis, 'fetch', async () => profile())
  t.mock.method(local.storage, 'getItem', blocked)
  t.mock.method(local.storage, 'setItem', blocked)
  t.mock.method(local.storage, 'removeItem', blocked)
  await connectPersonalToken('temporary', true)
  assert.equal(tokenRemembered(), false)
  assert.deepEqual([...session.items.values()], ['temporary'])
  const restored = await import(new URL('../src/api.ts?blocked-local', import.meta.url).href)
  assert.equal(restored.authMode(), 'pat')
  assert.equal(restored.tokenRemembered(), false)
  logout()
  assert.equal(session.items.size, 0)
  t.mock.method(session.storage, 'setItem', blocked)
  await connectPersonalToken('in-memory', true)
  assert.equal(tokenRemembered(), false)
  assert.equal(authMode(), 'pat')
  assert.equal(local.items.size + session.items.size, 0)
})
