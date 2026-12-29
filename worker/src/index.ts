import { appUrls, callback, credentials, login, type Config } from './auth.ts'
import { failure, github, unauthorized } from './github.ts'

interface Env extends Config {
  AUTH_LIMIT: RateLimit
  API_LIMIT: RateLimit
}

async function route(req: Request, env: Env, url: URL, apps: string[], api: boolean, origin: string | null) {
  if (api && !origin) return failure(403, 'origin', '请从已配置的站点发起请求。')
  if (api && req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: {
      'Access-Control-Allow-Methods': 'GET',
      'Access-Control-Allow-Headers': 'Authorization',
      'Access-Control-Max-Age': '600',
    } })
  }
  if (!api && url.pathname !== '/login' && url.pathname !== '/callback')
    return failure(404, 'not_found', '没有这个接口。')
  if (req.method !== 'GET') return failure(405, 'method', '接口只支持 GET。')

  const limit = api ? env.API_LIMIT : env.AUTH_LIMIT
  const key = req.headers.get('CF-Connecting-IP') || 'local'
  if (!(await limit.limit({ key })).success) {
    return failure(429, 'rate_limited', '请求太频繁，请稍后再试。')
  }
  const app = url.searchParams.get('app') ?? apps[0]
  if (url.pathname === '/login' && !apps.includes(app))
    return failure(400, 'invalid_app', '登录返回地址未获许可。')
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET || !env.SESSION_KEY)
    return failure(503, 'not_configured', '请先配置 GitHub OAuth 和会话密钥。')

  const keys = await credentials(env, url)
  if (url.pathname === '/login') return login(env, url, app, keys)
  if (url.pathname === '/callback') return callback(req, env, url, keys)

  const bearer = req.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
  const session = await keys.open('session', bearer)
  if (!session || new URL(session.app).origin !== origin) return unauthorized()
  try {
    return await github(url, session.token)
  } catch {
    return failure(502, 'github_error', '暂时无法连接 GitHub，请稍后再试。')
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    const api = url.pathname === '/me' || url.pathname === '/universe'
    const origin = req.headers.get('Origin')
    let allowed: string | null = null
    let response: Response
    try {
      const apps = appUrls(env, url)
      if (api && apps.some(app => new URL(app).origin === origin)) allowed = origin
      response = await route(req, env, url, apps, api, allowed)
    } catch {
      response = failure(503, 'unavailable', '登录服务暂不可用，请检查服务配置。')
    }
    if (allowed) response.headers.set('Access-Control-Allow-Origin', allowed)
    response.headers.set('Vary', 'Origin')
    response.headers.set('Cache-Control', 'no-store')
    response.headers.set('Referrer-Policy', 'no-referrer')
    response.headers.set('X-Content-Type-Options', 'nosniff')
    response.headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    return response
  },
} satisfies ExportedHandler<Env>
