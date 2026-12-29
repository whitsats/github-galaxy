export interface Config {
  PUBLIC_APP_URL: string
  ALLOW_LOCALHOST?: string
  GITHUB_CLIENT_ID: string
  GITHUB_CLIENT_SECRET: string
  SESSION_KEY: string
}

const LOCAL = 'http://localhost:5173/'
const COOKIE = '__Host-galaxy-oauth'
const LOGIN_TTL = 600
const SESSION_TTL = 1800
const encoder = new TextEncoder()

export function appUrls(env: Config, worker: URL) {
  const app = new URL(env.PUBLIC_APP_URL)
  if ((app.protocol !== 'https:' && app.href !== LOCAL) || app.search || app.hash ||
      app.username || app.password) throw new Error('Invalid PUBLIC_APP_URL')
  const allowLocal = worker.hostname === 'localhost' || worker.hostname === '127.0.0.1' ||
    env.ALLOW_LOCALHOST === '1'
  return allowLocal ? [app.href, LOCAL] : [app.href]
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decode(value: string) {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
}

function nonce() {
  return encode(crypto.getRandomValues(new Uint8Array(32)))
}

type Login = { app: string; state: string; verifier: string }
type Session = { app: string; token: string }
type Payloads = { login: Login; session: Session }

// Bind each envelope to this Worker, OAuth app and purpose so session and
// state credentials cannot be substituted for one another.
export async function credentials(env: Config, url: URL) {
  const raw = decode(env.SESSION_KEY)
  if (raw.length !== 32) throw new Error('Invalid SESSION_KEY')
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
  const aad = (kind: keyof Payloads) =>
    encoder.encode(['galaxy-v1', url.origin, env.GITHUB_CLIENT_ID, kind].join('|'))

  async function seal<K extends keyof Payloads>(kind: K, data: Payloads[K], ttl: number) {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const body = encoder.encode(JSON.stringify({ ...data, expires: Date.now() + ttl * 1000 }))
    const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(kind) }, key, body)
    return encode(iv) + '.' + encode(new Uint8Array(sealed))
  }

  async function open<K extends keyof Payloads>(kind: K, value = ''): Promise<Payloads[K] | null> {
    if (!/^[\w-]{16}\.[\w-]{22,3072}$/.test(value)) return null
    try {
      const [iv, sealed] = value.split('.')
      const bytes = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: decode(iv), additionalData: aad(kind) }, key, decode(sealed))
      const data = JSON.parse(new TextDecoder().decode(bytes))
      return data.expires > Date.now() && appUrls(env, url).includes(data.app) ? data : null
    } catch {
      return null
    }
  }
  return { seal, open }
}

type Credentials = Awaited<ReturnType<typeof credentials>>

function redirect(location: string, cookie = '') {
  return new Response(null, { status: 302, headers: {
    Location: location,
    'Set-Cookie': COOKIE + '=' + cookie + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' +
      (cookie ? LOGIN_TTL : 0),
  } })
}

export async function login(env: Config, url: URL, app: string, keys: Credentials) {
  const state = nonce()
  const verifier = nonce()
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(verifier))
  const params = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: url.origin + '/callback',
    state,
    scope: '',
    code_challenge_method: 'S256',
    code_challenge: encode(new Uint8Array(hash)),
  })
  return redirect('https://github.com/login/oauth/authorize?' + params,
    await keys.seal('login', { app, state, verifier }, LOGIN_TTL))
}

export async function callback(req: Request, env: Config, url: URL, keys: Credentials) {
  const cookie = req.headers.get('Cookie')?.split(/;\s*/)
    .find(item => item.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1)
  const saved = await keys.open('login', cookie)
  const app = saved?.app ?? appUrls(env, url)[0]
  const fail = (code: string) => redirect(app + '#auth_error=' + code)
  if (!saved || saved.state !== url.searchParams.get('state')) return fail('invalid_state')
  const code = url.searchParams.get('code')
  if (!code || url.searchParams.has('error')) return fail('access_denied')
  try {
    const response = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'User-Agent': 'github-galaxy' },
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        code_verifier: saved.verifier,
        redirect_uri: url.origin + '/callback',
      }),
    })
    const grant = await response.json<{ access_token?: string; scope?: string; token_type?: string }>()
    if (!response.ok || !grant.access_token || grant.token_type?.toLowerCase() !== 'bearer')
      return fail('exchange_failed')
    // An existing OAuth grant may silently include previously approved scopes.
    if (grant.scope !== '') return fail('unexpected_scope')
    const session = await keys.seal('session', { app, token: grant.access_token }, SESSION_TTL)
    return redirect(app + '#session=' + session)
  } catch {
    return fail('exchange_failed')
  }
}
