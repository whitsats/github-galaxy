import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { validate } from '@octokit/graphql-schema'
import worker from '../src/index.ts'

const prod = 'https://example.github.io'
const host = 'https://example.workers.dev'
const local = 'http://localhost:5173'
const token = 'fake-example-token'
const grant = { token_type: 'bearer', access_token: token, scope: '' }
const limiter = { limit: async () => ({ success: true }) }
const env = {
  GITHUB_CLIENT_ID: 'client',
  GITHUB_CLIENT_SECRET: 'dummy-secret',
  PUBLIC_APP_URL: prod + '/game/',
  SESSION_KEY: randomBytes(32).toString('base64'),
  AUTH_LIMIT: limiter, API_LIMIT: limiter,
}

function get(path, headers = {}, config = env, method = 'GET') {
  return worker.fetch(new Request(host + path, { method, headers }), config)
}

async function begin(path = '/login', config = env) {
  const res = await get(path, {}, config)
  const auth = new URL(res.headers.get('location'))
  const cookie = res.headers.get('set-cookie')
  assert.equal(auth.origin, 'https://github.com')
  assert.equal(auth.searchParams.get('scope'), '')
  assert.equal(auth.searchParams.get('redirect_uri'), host + '/callback')
  assert.equal(auth.searchParams.get('code_challenge_method'), 'S256')
  assert.match(cookie, /^__Host-.+Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=600/)
  const state = auth.searchParams.get('state')
  return {
    callback: '/callback?code=sample&state=' + state,
    headers: { Cookie: cookie.split(';')[0] },
    challenge: auth.searchParams.get('code_challenge'),
  }
}

async function authorize(t, config = env, app = env.PUBLIC_APP_URL) {
  const { callback, headers, challenge } = await begin('/login?app=' + encodeURIComponent(app), config)
  const exchange = t.mock.method(globalThis, 'fetch', async () => Response.json(grant))
  const res = await get(callback, headers, config)
  const [url, init] = exchange.mock.calls[0].arguments
  assert.equal(url, 'https://github.com/login/oauth/access_token')
  assert.equal(init.body.get('client_secret'), env.GITHUB_CLIENT_SECRET)
  assert.equal(createHash('sha256').update(init.body.get('code_verifier')).digest('base64url'), challenge)
  assert.match(res.headers.get('set-cookie'), /Max-Age=0/)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const redirect = new URL(res.headers.get('location'))
  const session = new URLSearchParams(redirect.hash.slice(1)).get('session')
  assert.ok(session && !session.includes(token))
  assert.equal(redirect.href, app + '#session=' + session)
  exchange.mock.restore()
  return { Authorization: 'Bearer ' + session, Origin: new URL(app).origin }
}

test('reject open redirects, untrusted CORS origins and local redirects on production', async () => {
  for (const app of [local + '/', prod + '/other/', prod + '.evil.test/game/']) {
    assert.equal((await get('/login?app=' + encodeURIComponent(app))).status, 400)
  }
  const res = await get('/me', { Origin: 'https://example.org' }, env, 'OPTIONS')
  assert.equal(res.status, 403)
  assert.equal(res.headers.has('Access-Control-Allow-Origin'), false)
  const preflight = await get('/me', { Origin: prod }, env, 'OPTIONS')
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), prod)
  assert.equal(preflight.headers.get('Access-Control-Allow-Headers'), 'Authorization')
})

test('reject invalid state, missing cookie and old grants with extra permissions', async t => {
  const { callback, headers } = await begin()
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ ...grant, scope: 'repo' }))
  for (const res of [await get(callback), await get(callback + 'x', headers)]) {
    assert.equal(res.headers.get('location'), env.PUBLIC_APP_URL + '#auth_error=invalid_state')
  }
  assert.equal(mock.mock.callCount(), 0)
  assert.equal((await get(callback, headers)).headers.get('location'),
    env.PUBLIC_APP_URL + '#auth_error=unexpected_scope')
})

test('PKCE, session origin, expiry, tampering, and public-only /me', async t => {
  const config = { ...env, ALLOW_LOCALHOST: '1' }
  const headers = await authorize(t, config, local + '/')
  const mock = t.mock.method(globalThis, 'fetch',
    async () => Response.json({ login: 'Mochi', avatar_url: 'url', email: 'private' }))
  const res = await get('/me', headers, config)
  assert.deepEqual(await res.json(), { login: 'Mochi', avatar_url: 'url' })
  assert.equal(mock.mock.calls[0].arguments[1].headers.Authorization, 'Bearer ' + token)
  assert.equal((await get('/me', { ...headers, Origin: prod }, config)).status, 401)
  assert.equal((await get('/me', { ...headers, Authorization: headers.Authorization + 'x' }, config)).status, 401)
  const later = Date.now() + 1801000
  t.mock.method(Date, 'now', () => later)
  assert.equal((await get('/me', headers, config)).status, 401)
  assert.equal(mock.mock.callCount(), 1)
})

test('all four query variants validate against the GitHub schema, with bounded pagination', async t => {
  const headers = await authorize(t)
  const node = { name: 'cat', visibility: 'PUBLIC', owner: { login: 'Mochi' }, parent: { visibility: 'PRIVATE' } }
  const mock = t.mock.method(globalThis, 'fetch', async (_, init) => {
    const { variables } = JSON.parse(init.body)
    const listing = variables.repo ? { repository: node } : {
      repositories: { totalCount: 50, pageInfo: { hasNextPage: true, endCursor: 'next' }, nodes: [node] },
    }
    return Response.json({ data: { user: { login: 'Mochi', ...listing }, rateLimit: { cost: 1 } } })
  })
  for (const single of [true, false]) for (const history of [false, true]) {
    const response = await get('/universe?login=Mochi' + (history ? '&history=1' : '') +
      (single ? '&repo=cat' : '&cursor=abc%2B%3D'), headers)
    const { query, variables } = JSON.parse(mock.mock.calls.at(-1).arguments[1].body)
    assert.deepEqual(validate(query), [])
    assert.equal(query.includes('history(first: 10)'), history)
    if (single) assert.equal(variables.repo, 'cat')
    else {
      assert.match(query, /privacy: PUBLIC, ownerAffiliations: \[OWNER\]/)
      assert.equal(variables.cursor, 'abc+=')
      assert.equal(variables.count, history ? 30 : 100)
    }
    const { data } = await response.json()
    assert.equal(data.rateLimit.cost, 1)
    assert.equal(data.user.repositories.nodes[0].parent, null)
    assert.equal(data.user.repositories.pageInfo.hasNextPage, !single)
  }
  node.visibility = 'PRIVATE'
  assert.equal((await get('/universe?login=Mochi&repo=cat', headers)).status, 404)
  assert.equal((await get('/universe?login=Mochi&repo=cat&cursor=bad', headers)).status, 400)
})

test('rate limits and upstream failure details stay private', async t => {
  const headers = await authorize(t)
  const deny = { limit: async () => ({ success: false }) }
  assert.equal((await get('/me', headers, { ...env, API_LIMIT: deny })).status, 429)
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ errors: [{ type: 'RATE_LIMITED', message: token }] }))
  const response = await get('/universe?login=Mochi', headers)
  assert.equal(response.status, 429)
  assert.ok(!(await response.text()).includes(token))
})
