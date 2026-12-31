import {
  commitWindow,
  graphUser,
  historyOf,
  lang,
  link,
  marks,
  sortRepos,
  repositoryTarget,
  starCount,
  validName,
  type Universe,
  type Repo,
  type EventKind,
  type Entry,
} from './model.ts'

const GITHUB_API = 'https://api.github.com'

export const TOKEN_CREATE_URL =
  'https://github.com/settings/personal-access-tokens/new?name=CodeOrbit&starring=write'

export type RateLimitInfo = {
  remaining: number
  limit: number
  resetAt: number
}

const tokenKeys = {
  localStorage: 'galaxy_github_token_local',
  sessionStorage: 'galaxy_github_token_session',
}
type TokenStorage = keyof typeof tokenKeys

function readToken(kind: TokenStorage) {
  try {
    return globalThis[kind]?.getItem(tokenKeys[kind])?.trim() || ''
  } catch {
    return ''
  }
}

function writeToken(kind: TokenStorage, value: string) {
  try {
    const storage = globalThis[kind]
    if (!storage) return false
    if (!value) storage.removeItem(tokenKeys[kind])
    else storage.setItem(tokenKeys[kind], value)
    return !value || readToken(kind) === value
  } catch {
    return false
  }
}

let personalToken = readToken('localStorage')
let personalPersistent = !!personalToken
personalToken ||= readToken('sessionStorage')
let lastRateLimit: RateLimitInfo | null = null
let verification: AbortController | undefined
let sessionController = new AbortController()

// Viewer state belongs to the current credential only. Never put it in public
// snapshots, IndexedDB, or a world recipe that might outlive the session.
type StarState = { starred?: boolean; count?: number; pending?: boolean; litAt?: number }
type StarAccess = 'unknown' | 'read' | 'write'
const listeners = new Set<() => void>()
const starStates = new Map<string, StarState>()
let starAccess: StarAccess = 'unknown'
let revision = 0
let starWrites = 0
export function subscribeStars(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export const starRevision = () => revision
export const authSession = () => sessionController.signal
export const starPermission = () => starAccess
export function starState(repo: Repo): StarState {
  return starStates.get(repo.url.toLowerCase()) ?? {}
}
function publishStars() {
  revision++
  listeners.forEach((listener) => listener())
}
function readScopes(headers: Headers) {
  const scope = headers.get('x-oauth-scopes')
  if (scope == null || personalToken.startsWith('github_pat_')) return
  starAccess = /(?:^|,\s*)(?:repo|public_repo)(?:,|$)/.test(scope) ? 'write' : 'read'
}

export const authMode = (): 'pat' | 'guest' => (personalToken ? 'pat' : 'guest')
export const loggedIn = () => authMode() === 'pat'
export const tokenRemembered = () => personalPersistent
export const rateLimitInfo = (): RateLimitInfo | null => lastRateLimit

// Bind the entire operation (including cache reads and pagination) to one session.
function sessionSignal(signal?: AbortSignal) {
  return signal ? AbortSignal.any([signal, sessionController.signal]) : sessionController.signal
}

function resetAuthSession() {
  sessionController.abort()
  sessionController = new AbortController()
  starStates.clear()
  starAccess = 'unknown'
  publishStars()
  lastRateLimit = null
  for (const key of memory.keys()) if (key.startsWith('auth/')) memory.delete(key)
  for (const key of generations.keys()) if (key.startsWith('auth/')) generations.delete(key)
}

function persistPersonalToken(token: string, remember: boolean) {
  personalToken = token
  personalPersistent = remember && writeToken('localStorage', token)
  if (!personalPersistent) writeToken('localStorage', '')
  writeToken('sessionStorage', personalPersistent ? '' : token)
  resetAuthSession()
}

export function clearPersonalToken() {
  verification?.abort()
  persistPersonalToken('', false)
}

export const logout = clearPersonalToken

function expiredToken() {
  // An old token expiring must not cancel validation of its replacement.
  persistPersonalToken('', false)
  return Error('GitHub Token 已失效，已切换回游客模式，请重新配置。')
}

function recordHeadersRateLimit(headers: Headers) {
  const remaining = Number(headers.get('x-ratelimit-remaining'))
  const limit = Number(headers.get('x-ratelimit-limit'))
  const reset = Number(headers.get('x-ratelimit-reset')) * 1000
  if (Number.isFinite(remaining) && Number.isFinite(limit) && limit > 0) {
    lastRateLimit = {
      remaining,
      limit,
      resetAt: Number.isFinite(reset) && reset > 0 ? reset : Date.now() + 3600000,
    }
  }
}

function recordGraphRateLimit(info?: { remaining?: number; limit?: number; resetAt?: string }) {
  if (!info || typeof info.remaining !== 'number' || typeof info.limit !== 'number') return
  const reset = info.resetAt ? Date.parse(info.resetAt) : NaN
  lastRateLimit = {
    remaining: info.remaining,
    limit: info.limit,
    resetAt: Number.isFinite(reset) ? reset : Date.now() + 3600000,
  }
}

function rateLimitMessage(headers?: Headers, resetAt?: number) {
  const reset = resetAt ?? (headers ? Number(headers.get('x-ratelimit-reset')) * 1000 : NaN)
  const remaining = headers?.get('x-ratelimit-remaining')
  if ((remaining === '0' || resetAt != null) && Number.isFinite(reset) && reset > Date.now()) {
    const minutes = Math.ceil((reset - Date.now()) / 60000)
    return `GitHub 暂时限制了访问，请在约 ${minutes} 分钟后重试。`
  }
  return 'GitHub 暂时限制了访问，请稍后再试。'
}

/**
 * Verifies a user-supplied GitHub PAT directly against https://api.github.com/user,
 * then saves it locally (sessionStorage by default, or localStorage if remembered).
 */
export async function connectPersonalToken(
  raw: string,
  remember: boolean,
  signal?: AbortSignal,
): Promise<{ login: string; avatar_url: string; rateLimit: RateLimitInfo | null }> {
  const token = raw.trim()
  if (!token) throw Error('请先粘贴 GitHub Token。')
  if (/[\s\r\n]/.test(token)) throw Error('Token 格式不正确，请检查是否包含多余空格或换行。')
  signal?.throwIfAborted()
  verification?.abort()
  const controller = new AbortController()
  verification = controller
  const check = AbortSignal.any([
    controller.signal,
    AbortSignal.timeout(15000),
    ...(signal ? [signal] : []),
  ])
  try {
    const res = await fetch(GITHUB_API + '/user', {
      signal: check,
      cache: 'no-store',
      credentials: 'omit',
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
      },
    })
    check.throwIfAborted()
    if (res.status === 401) throw Error('Token 无效或已过期，请检查是否复制完整。')
    if (res.status === 403 || res.status === 429) throw Error(rateLimitMessage(res.headers))
    if (!res.ok) throw Error('暂时无法验证 Token，请检查网络后重试。')
    const data = (await res.json()) as { login?: string; avatar_url?: string }
    check.throwIfAborted()
    if (!data?.login || !data?.avatar_url) {
      throw Error('无法识别该 Token 对应的 GitHub 账号，请重试。')
    }
    persistPersonalToken(token, remember)
    readScopes(res.headers)
    recordHeadersRateLimit(res.headers)
    return { login: data.login, avatar_url: data.avatar_url, rateLimit: lastRateLimit }
  } finally {
    if (verification === controller) verification = undefined
  }
}

// Only guest data is persisted. Keep the same keys across refreshes, but require
// every detail entry to match the generation of its owning universe.
type CacheEntry = { at: number; generation: number; data: unknown }
const memory = new Map<string, CacheEntry>()
const generations = new Map<string, number>()
const ownerKey = (login: string) => (loggedIn() ? 'auth/' : 'public-v3/') + login.toLowerCase()
const ttl = 3600000

async function cache<T>(key: string, generation: number, update?: T): Promise<T | undefined> {
  const fresh = (entry?: CacheEntry) =>
    entry && entry.generation === generation && Date.now() - entry.at < ttl
  const entry = memory.get(key)
  if (update === undefined && entry && fresh(entry)) return entry.data as T
  const stamp = update !== undefined ? { at: Date.now(), generation, data: update } : undefined
  if (stamp) memory.set(key, stamp)
  if (key.startsWith('auth/')) return
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('repoverse-public', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('cache')
      open.onsuccess = () => resolve(open.result)
      open.onblocked = () => reject(new Error('Cache unavailable'))
      open.onerror = () => reject(open.error)
    })
    const result = await new Promise<CacheEntry | undefined>((resolve, reject) => {
      const tx = db.transaction('cache', stamp ? 'readwrite' : 'readonly')
      const store = tx.objectStore('cache')
      const req = stamp ? store.put(stamp, key) : store.get(key)
      tx.oncomplete = () => resolve(stamp ? undefined : req.result)
      tx.onabort = () => reject(tx.error)
      req.onerror = () => reject(req.error)
    }).finally(() => db.close())
    if (result && fresh(result)) {
      memory.set(key, result)
      return result.data as T
    }
  } catch {
    /* Memory cache remains available in private browsing. */
  }
}

const HISTORY_FIELDS = `
  releases(first: 10, orderBy: {field: CREATED_AT, direction: DESC}) {
    nodes { tagName publishedAt url isPrerelease }
  }
  issues(first: 10, orderBy: {field: CREATED_AT, direction: DESC}) {
    nodes { title createdAt closedAt state url }
  }
  pullRequests(first: 10, orderBy: {field: CREATED_AT, direction: DESC}) {
    nodes { title createdAt mergedAt closedAt state url headRefName baseRefName }
  }
  milestones(first: 10, orderBy: {field: CREATED_AT, direction: DESC}) {
    nodes { title createdAt closedAt state url }
  }
  defaultBranchRef {
    name
    target { ... on Commit { history(first: 10) { totalCount nodes { oid messageHeadline committedDate url } } } }
  }
`

function universeQuery(single: boolean, history: boolean, includeViewer: boolean) {
  const fragment = history ? 'PlanetHistory' : 'Planet'
  const repositories = single
    ? `repository(name: $repo, followRenames: false) { ...${fragment} }`
    : `repositories(
        first: $count, after: $cursor, privacy: PUBLIC, ownerAffiliations: [OWNER],
        orderBy: {field: CREATED_AT, direction: DESC}
      ) {
        totalCount pageInfo { hasNextPage endCursor } nodes { ...${fragment} }
      }`
  return `
    query Universe($login: String!, ${single ? '$repo: String!' : '$count: Int!, $cursor: String'}) {
      user: repositoryOwner(login: $login) { login avatarUrl ${repositories} }
      rateLimit { cost remaining limit resetAt }
    }
    fragment ${fragment} on Repository {
      id name url description homepageUrl createdAt isArchived isFork isEmpty stargazerCount
      ${includeViewer ? 'viewerHasStarred' : ''}
      visibility owner { login } parent { nameWithOwner url visibility }
      primaryLanguage { name }
      languages(first: 25, orderBy: {field: SIZE, direction: DESC}) {
        totalSize edges { size node { name color } }
      }
      ${history ? HISTORY_FIELDS : ''}
    }
  `
}

async function directGraphQL(
  variables: Record<string, unknown>,
  single: boolean,
  history: boolean,
  signal: AbortSignal,
  includeViewer = true,
): Promise<any> {
  signal.throwIfAborted()
  const beforeWrites = starWrites
  const token = personalToken
  if (!token) throw Error('请先配置 GitHub Token。')
  const pending = AbortSignal.any([signal, AbortSignal.timeout(20000)])
  const res = await fetch(GITHUB_API + '/graphql', {
    method: 'POST',
    signal: pending,
    cache: 'no-store',
    credentials: 'omit',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: universeQuery(single, history, includeViewer), variables }),
  })
  pending.throwIfAborted()
  recordHeadersRateLimit(res.headers)
  if (res.status === 401) throw expiredToken()
  if (res.status === 403 || res.status === 429) {
    throw Error(rateLimitMessage(res.headers))
  }
  if (!res.ok) throw Error('暂时无法连接 GitHub，请稍后重试。')
  const json = await res.json()
  pending.throwIfAborted()
  recordGraphRateLimit(json?.data?.rateLimit)
  if (json?.errors?.length) {
    if (json.errors.some((e: { type?: string }) => e.type === 'RATE_LIMITED')) {
      throw Error(rateLimitMessage(res.headers, lastRateLimit?.resetAt))
    }
    if (
      includeViewer &&
      json.errors.some((e: { path?: unknown[] }) => e.path?.includes('viewerHasStarred'))
    ) {
      return directGraphQL(variables, single, history, signal, false)
    }
    if (json.errors.some((e: { type?: string }) => e.type === 'NOT_FOUND')) {
      throw Error('没有找到这个 GitHub 用户或公开仓库。')
    }
    throw Error('部分公开记录暂时不可用。')
  }
  const owner = json?.data?.user
  if (owner && includeViewer && beforeWrites === starWrites) {
    for (const node of single ? [owner.repository] : (owner.repositories?.nodes ?? [])) {
      if (
        typeof node?.viewerHasStarred !== 'boolean' ||
        node.visibility !== 'PUBLIC' ||
        node.url !== 'https://github.com/' + owner.login + '/' + node.name ||
        starState(node).pending ||
        (history && starState(node).starred != null)
      )
        continue
      starStates.set(node.url.toLowerCase(), {
        starred: node.viewerHasStarred,
        count: starCount(node.stargazerCount),
      })
    }
    publishStars()
  }
  return json
}

async function request(
  path: string,
  signal: AbortSignal,
  options: {
    method?: 'PUT' | 'DELETE'
    missing?: boolean
    star?: boolean
  } = {},
) {
  signal.throwIfAborted()
  const pat = personalToken
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json' }
  if (pat) {
    headers.Authorization = 'Bearer ' + pat
  }
  const pending = AbortSignal.any([signal, AbortSignal.timeout(20000)])
  const res = await fetch(GITHUB_API + path, {
    method: options.method,
    redirect: options.method ? 'error' : 'follow',
    signal: pending,
    cache: 'no-store',
    credentials: 'omit',
    headers,
  })
  pending.throwIfAborted()
  // Search has a separate allowance. Do not replace the normal API quota in settings.
  if (!path.startsWith('/search/')) recordHeadersRateLimit(res.headers)
  if (res.status === 404 && options.missing) return null
  if (res.status === 404) throw Error('没有找到这个 GitHub 用户或公开仓库。')
  if (res.status === 401 && pat) throw expiredToken()
  if (
    options.star &&
    res.status === 403 &&
    res.headers.get('x-ratelimit-remaining') !== '0' &&
    !res.headers.has('retry-after')
  ) {
    const body = await res.json().catch(() => null)
    pending.throwIfAborted()
    if (/rate limit|abuse detection/i.test(body?.message)) throw Error(rateLimitMessage(res.headers))
    if (/personal access token|insufficient.*permission/i.test(body?.message)) {
      starAccess = 'read'
      publishStars()
    }
    throw Error('GitHub 未允许此操作。请检查 Token 的 Starring 权限。')
  }
  if (res.status === 403 || res.status === 429) {
    throw Error(rateLimitMessage(res.headers))
  }
  if (options.method || (options.star && path.startsWith('/user/starred/'))) {
    if (res.status !== 204) throw Error('GitHub 尚未确认 Star，请稍后重试。')
    return true
  }
  if (res.status === 204) return []
  // GitHub reports an uninitialized repository as a conflict on /commits.
  if (res.status === 409 && path.includes('/commits?')) {
    const data = await res.json()
    pending.throwIfAborted()
    if (/repository is empty/i.test(data.message)) return null
  }
  if (!res.ok) throw Error('暂时无法连接 GitHub，请稍后重试。')
  const data = await res.json()
  pending.throwIfAborted()
  if (data.errors?.length) throw Error('部分公开记录暂时不可用。')
  if (path === '/user' && pat) readScopes(res.headers)
  return data
}

export async function userInfo(signal?: AbortSignal): Promise<{ login: string; avatar_url: string }> {
  if (!personalToken) throw Error('请先配置 GitHub Token。')
  return request('/user', sessionSignal(signal))
}

function repoPath(repo: Repo) {
  const target = repositoryTarget(repo.url)
  if (!target || target.name !== repo.name) throw Error('仓库地址无效，请刷新星图。')
  return target.login + '/' + target.name
}

// A route or an already-open guest galaxy may not have the GraphQL viewer field.
export async function checkStar(repo: Repo, cancel: AbortSignal) {
  if (!loggedIn() || starState(repo).starred != null || starPermission() === 'read') return
  const signal = sessionSignal(cancel)
  const result = await request('/user/starred/' + repoPath(repo), signal, { star: true, missing: true })
  signal.throwIfAborted()
  if (starState(repo).starred != null || starState(repo).pending) return
  starStates.set(repo.url.toLowerCase(), { ...starState(repo), starred: result === true })
  publishStars()
}

export async function loadStarCount(repo: Repo, cancel: AbortSignal) {
  if (repo.stargazerCount != null || starState(repo).count != null) return
  const signal = sessionSignal(cancel)
  const data = await request('/repos/' + repoPath(repo), signal)
  signal.throwIfAborted()
  const count = starCount(data?.stargazers_count)
  if (count != null && !data.private && data.html_url === repo.url && starState(repo).count == null) {
    starStates.set(repo.url.toLowerCase(), { ...starState(repo), count })
    publishStars()
  }
}

export async function setRepositoryStar(repo: Repo, starred: boolean) {
  if (!loggedIn() || starAccess === 'read') throw Error('请在旅行设置中连接有 Starring 读写权限的 Token。')
  const path = '/user/starred/' + repoPath(repo)
  const key = repo.url.toLowerCase()
  const signal = authSession()
  const previous = starState(repo)
  if (previous.pending || previous.starred == null || previous.starred === starred) return
  starStates.set(key, { ...previous, pending: true })
  publishStars()
  try {
    await request(path, signal, { method: starred ? 'PUT' : 'DELETE', star: true })
    signal.throwIfAborted()
    const count = starState(repo).count ?? repo.stargazerCount
    starStates.set(key, {
      starred,
      count: count == null ? undefined : Math.max(0, count + (starred ? 1 : -1)),
      litAt: starred ? performance.now() : undefined,
    })
    starAccess = 'write'
    starWrites++
    for (const key of memory.keys()) if (key.startsWith('auth/starred/')) memory.delete(key)
  } finally {
    if (!signal.aborted) {
      if (starState(repo).pending) starStates.set(key, { ...starState(repo), pending: false })
      publishStars()
    }
  }
}

async function graphDirect(login: string, signal: AbortSignal): Promise<Universe> {
  const first = await directGraphQL({ login, count: 100, cursor: null }, false, false, signal)
  const value = first?.data?.user
  if (!value) throw Error('没有找到这个 GitHub 用户或公开仓库。')
  let page = value.repositories.pageInfo
  while (page?.hasNextPage && page.endCursor) {
    try {
      const more = await directGraphQL({ login, count: 100, cursor: page.endCursor }, false, false, signal)
      const next = more?.data?.user?.repositories
      if (!next?.nodes?.length || next.pageInfo?.endCursor === page.endCursor) {
        throw Error('无法继续翻页')
      }
      value.repositories.nodes.push(...next.nodes)
      page = next.pageInfo
    } catch (e) {
      if (signal.aborted || !personalToken || !value.repositories.nodes.length) throw e
      return { ...graphUser(value), partial: true }
    }
  }
  return graphUser(value)
}

function restRepo(n: any): Repo {
  return {
    name: n.name,
    url: n.html_url,
    stargazerCount: starCount(n.stargazers_count),
    description: n.description || '',
    createdAt: n.created_at,
    homepageUrl: link(n.homepage),
    isFork: n.fork,
    isArchived: n.archived,
    defaultBranch: n.default_branch,
    languages: n.language ? [lang(n.language, 0)] : [],
    history: false,
    events: historyOf(n),
  }
}

async function guest(login: string, signal: AbortSignal): Promise<Universe> {
  const u = await request('/users/' + login, signal),
    repos: Repo[] = []
  let partial = false
  for (let i = 1; ; i++) {
    let page
    try {
      page = await request(
        '/users/' + login + '/repos?type=owner&sort=created&per_page=100&page=' + i,
        signal,
      )
    } catch (e) {
      if (signal.aborted || !repos.length) throw e
      partial = true
      break
    }
    for (const n of page) {
      if (
        n.private ||
        (n.visibility && n.visibility !== 'public') ||
        (n.owner && n.owner.login !== u.login)
      )
        continue
      repos.push(restRepo(n))
    }
    if (page.length < 100) break
  }
  return {
    login: u.login,
    avatarUrl: u.avatar_url,
    repos: sortRepos(repos, u.login),
    fetched: Date.now(),
    partial,
  }
}

export type RouteStop = { login: string; avatarUrl: string; repo: Repo; stars: number }
export type StarSource = { kind: 'mine' | 'theirs' | 'shared'; login: string }
export type StarRoute = {
  language: string
  stops: RouteStop[]
  partial: boolean
  fetched: number
  source?: StarSource
}

type StarPage = { stops: RouteStop[]; next: number }
// A missing login requests the authenticated viewer's own, potentially private profile.
// Filter every page before caching so private repositories never become travel stops.
export async function loadStarred(
  login: string | undefined,
  page: number,
  cancel: AbortSignal,
  refresh = false,
): Promise<StarPage> {
  if (login === undefined && !loggedIn()) throw Error('请先在旅行设置中连接 GitHub Token。')
  if (login !== undefined && !validName(login)) throw Error('请输入正确的 GitHub 用户名。')
  if (!Number.isSafeInteger(page) || page < 1) throw Error('无效的页码。')
  const signal = sessionSignal(cancel)
  const prefix = (loggedIn() ? 'auth/' : 'public-v3/') + 'starred/' + (login?.toLowerCase() ?? '@me') + '/'
  const beforeWrites = starWrites
  signal.throwIfAborted()
  // On return from a flight restore all previously loaded pages, including the
  // current stop. Only an explicit request for more can fetch another page.
  if (!refresh) {
    const stops: RouteStop[] = []
    let next = page
    while (next) {
      const entry = memory.get(prefix + next)
      if (!entry || Date.now() - entry.at >= 300000) break
      const saved = entry.data as StarPage
      stops.push(...saved.stops)
      next = saved.next
    }
    if (next !== page) return { stops, next }
  }
  const path = login ? '/users/' + login : '/user'
  const items = await request(
    path + '/starred?sort=created&direction=desc&per_page=100&page=' + page,
    signal,
    { star: !login },
  )
  signal.throwIfAborted()
  if (!Array.isArray(items)) throw Error('暂时无法读取 Star 列表。')
  const stops: RouteStop[] = []
  for (const item of items) {
    const owner = item?.owner?.login
    const stars = starCount(item?.stargazers_count)
    if (
      !owner ||
      (item.private !== false && item.visibility !== 'public') ||
      item.private ||
      (item.visibility && item.visibility !== 'public') ||
      stars == null ||
      item.html_url !== 'https://github.com/' + owner + '/' + item.name ||
      !repositoryTarget(item.html_url) ||
      !Number.isFinite(Date.parse(item.created_at))
    )
      continue
    const avatar = link(item.owner.avatar_url)
    const avatarUrl =
      avatar && new URL(avatar).origin === 'https://avatars.githubusercontent.com' ? avatar : './bird.png'
    const repo = restRepo(item)
    stops.push({ login: owner, avatarUrl, repo, stars })
    if (!login && beforeWrites === starWrites && !starState(repo).pending)
      starStates.set(repo.url.toLowerCase(), { ...starState(repo), starred: true, count: stars })
  }
  const value = { stops, next: items.length === 100 ? page + 1 : 0 }
  if (beforeWrites === starWrites) {
    // New Stars shift every subsequent page.
    if (page === 1) for (const key of memory.keys()) if (key.startsWith(prefix)) memory.delete(key)
    memory.set(prefix + page, { at: Date.now(), generation: 0, data: value })
  }
  if (!login) publishStars()
  return value
}

export async function popularRoute(
  language: string,
  cancel: AbortSignal,
  refresh = false,
): Promise<StarRoute> {
  if (language && !Object.hasOwn(marks, language)) throw Error('请选择可用的语言。')
  const signal = sessionSignal(cancel)
  // One search for the whole itinerary. Keep it out of the user's universe cache.
  const key = (loggedIn() ? 'auth/' : 'public-v3/') + 'routes-v1/' + (language || 'all')
  const now = Date.now()
  if (!refresh) {
    const saved = await cache<StarRoute>(key, 0)
    signal.throwIfAborted()
    if (saved && now - saved.fetched < 15 * 60_000) return saved
  }
  const since = new Date(now - 30 * 86400_000).toISOString().slice(0, 19) + 'Z'
  const params = new URLSearchParams({
    q:
      'created:>=' +
      since +
      ' is:public archived:false fork:false stars:>0' +
      (language ? ' language:' + language : ''),
    sort: 'stars',
    order: 'desc',
    per_page: '30',
  })
  const response = await request('/search/repositories?' + params, signal)
  if (!Array.isArray(response.items)) throw Error('暂时无法读取热门仓库。')
  const stops: RouteStop[] = []
  const unique = new Set<string>()
  for (const item of response.items) {
    const login = item?.owner?.login
    if (
      typeof login !== 'string' ||
      !validName(login) ||
      item.private ||
      item.fork ||
      item.archived ||
      (item.visibility && item.visibility !== 'public') ||
      typeof item.name !== 'string' ||
      !/^[\w.-]{1,100}$/.test(item.name) ||
      item.name === '.' ||
      item.name === '..' ||
      item.html_url !== 'https://github.com/' + login + '/' + item.name ||
      !Number.isSafeInteger(item.stargazers_count) ||
      item.stargazers_count <= 0 ||
      !Number.isFinite(Date.parse(item.created_at)) ||
      unique.has(item.html_url)
    )
      continue
    unique.add(item.html_url)
    const avatar = link(item.owner.avatar_url)
    const avatarUrl =
      avatar && new URL(avatar).origin === 'https://avatars.githubusercontent.com' ? avatar : './bird.png'
    stops.push({ login, avatarUrl, repo: restRepo(item), stars: item.stargazers_count })
  }
  stops.sort((a, b) => b.stars - a.stars)
  const result = { language, stops, partial: !!response.incomplete_results, fetched: now }
  signal.throwIfAborted()
  if (!result.partial) await cache(key, 0, result)
  signal.throwIfAborted()
  return result
}

export async function loadUser(login: string, signal: AbortSignal, refresh = false): Promise<Universe> {
  if (!validName(login)) throw Error('请输入正确的 GitHub 用户名。')
  signal = sessionSignal(signal)
  signal.throwIfAborted()
  const key = ownerKey(login)
  if (!refresh) {
    const saved = await cache<Universe>(key, 0)
    signal.throwIfAborted()
    if (saved) {
      generations.set(key, saved.fetched)
      return saved
    }
    if (login.toLowerCase() === 'whitsats' && !loggedIn()) {
      const snap = await fetch('./whitsats.json', { signal }).then((r) => r.json())
      signal.throwIfAborted()
      generations.set(key, 0)
      return { ...graphUser(snap), avatarUrl: './whitsats-avatar.jpg', snapshot: true }
    }
  }
  const data = await (loggedIn() ? graphDirect : guest)(login, signal)
  signal.throwIfAborted()
  if (!data.repos.length) throw Error('这里还没有可探索的公开仓库。')
  data.fetched = Math.max(data.fetched, (generations.get(key) ?? 0) + 1)
  generations.set(key, data.fetched)
  if (!data.partial) await cache(key, 0, data)
  signal.throwIfAborted()
  return data
}

type HistoryPatch = Pick<Repo, 'events' | 'history' | 'parent' | 'isEmpty' | 'commits' | 'defaultBranch'>
type LanguagePatch = Pick<Repo, 'languages' | 'bytes'>

function detailsFor(login: string, r: Repo) {
  const owner = ownerKey(login)
  const key = owner + '/' + r.name.toLowerCase() + '/'
  const generation = generations.get(owner) ?? 0
  // A slow response from a prior generation must never replace refreshed details.
  return {
    get: <T>(kind: string) => cache<T>(key + kind, generation),
    put: <T>(kind: string, data: T) => {
      if ((generations.get(owner) ?? 0) === generation && owner === ownerKey(login))
        return cache(key + kind, generation, data)
    },
  }
}

export type ReadmeFile = { text: string; path: string; htmlUrl: string; branch: string }
export async function loadReadme(
  login: string,
  repo: Repo,
  cancel: AbortSignal,
): Promise<ReadmeFile | null> {
  const signal = sessionSignal(cancel)
  const path = repoPath(repo)
  if (path !== login + '/' + repo.name) throw Error('请刷新星球后重试。')
  const scope = detailsFor(login, repo)
  const saved = await scope.get<ReadmeFile>('readme')
  signal.throwIfAborted()
  if (saved) return saved
  const data = await request('/repos/' + path + '/readme', signal, { missing: true })
  signal.throwIfAborted()
  if (data === null) return null
  if (
    data.encoding !== 'base64' ||
    typeof data.content !== 'string' ||
    data.size > 1024 * 1024 ||
    typeof data.path !== 'string' ||
    data.content.length > 1500000
  )
    throw Error('这份 README 不适合在小屋里预览，请在 GitHub 查看。')
  const bytes = Uint8Array.from(atob(data.content), (c) => c.charCodeAt(0))
  const text = new TextDecoder().decode(bytes)
  const htmlUrl = link(data.html_url)
  const prefix = repo.url + '/blob/'
  const original = htmlUrl?.startsWith(prefix) ? htmlUrl : undefined
  const branch = original?.slice(prefix.length).split('/').slice(0, -data.path.split('/').length).join('/')
  const file = {
    text,
    path: data.path,
    branch: branch || repo.defaultBranch || 'HEAD',
    htmlUrl: original ?? repo.url + '#readme',
  }
  await scope.put('readme', file)
  signal.throwIfAborted()
  return file
}

type RestCommit = {
  sha: string
  html_url: string
  commit: { message: string; committer?: { date: string } }
}

function commitNodes(commits: RestCommit[]) {
  return commits.map((c) => ({
    messageHeadline: c.commit.message.split('\n')[0],
    committedDate: c.commit.committer?.date,
    url: c.html_url,
  }))
}

export async function loadOlderCommits(login: string, repo: Repo, signal: AbortSignal): Promise<Repo> {
  signal = sessionSignal(signal)
  signal.throwIfAborted()
  const cursor = repo.commits
  if (!cursor?.next || !repo.history || repo.isEmpty) return repo
  const { head, next: page, total } = cursor
  if (!validName(login) || !/^[\w.-]{1,100}$/.test(repo.name) || !/^[0-9a-f]{40}$/i.test(head))
    throw Error('仓库信息已更新，请刷新星图。')
  const scope = detailsFor(login, repo)
  const key = 'commits/' + head + '/' + page
  type Page = { rows: Entry[]; more: boolean }
  let result = await scope.get<Page>(key)
  signal.throwIfAborted()
  if (!result) {
    const data: RestCommit[] | null = await request(
      '/repos/' +
        login +
        '/' +
        encodeURIComponent(repo.name) +
        '/commits?sha=' +
        head +
        '&per_page=100&page=' +
        page,
      signal,
    )
    signal.throwIfAborted()
    if (!data) throw Error('仓库历史已变化，请刷新星图。')
    const rows = historyOf({ defaultBranchRef: { target: { history: { nodes: commitNodes(data) } } } })
    result = { rows, more: data.length === 100 && (total == null || page * 100 < total) }
    await scope.put(key, result)
  }
  signal.throwIfAborted()
  // The initial GraphQL history may cover only part of the first REST page.
  // Keep the original entry objects, including distinct states sharing an issue URL.
  const events = [...repo.events]
  const id = (event: Entry) => event.url.split('/').pop()?.toLowerCase()
  const seen = new Set(events.filter((e) => e.kind === 'commit').map(id))
  for (const entry of result.rows) {
    const sha = id(entry)
    if (!sha || seen.has(sha)) continue
    seen.add(sha)
    events.push(entry)
  }
  events.sort((a, b) => a.date.localeCompare(b.date))
  return { ...repo, events, commits: { ...cursor, next: result.more ? page + 1 : undefined } }
}

async function restHistory(route: string, r: Repo, signal: AbortSignal): Promise<HistoryPatch> {
  const list = (path: string) =>
    request(route + '/' + path + (path.includes('?') ? '&' : '?') + 'per_page=100', signal)
  const results = await Promise.allSettled([
    list('commits'),
    list('releases'),
    list('issues?state=all'),
    list('pulls?state=all'),
    list('milestones?state=all'),
    r.isFork ? request(route, signal) : undefined,
  ])
  signal.throwIfAborted()
  const fields = results.map((result) => (result.status === 'fulfilled' ? result.value : undefined))
  const [commits, releases, issues, prs, milestones, details] = fields
  const nodes = (a: any[] = []) => ({
    nodes: a.map((e) => ({
      title: e.title,
      url: e.html_url,
      createdAt: e.created_at,
      closedAt: e.closed_at,
      mergedAt: e.merged_at,
      headRefName: e.head?.ref,
      baseRefName: e.base?.ref,
    })),
  })
  const events = historyOf({
    createdAt: r.createdAt,
    url: r.url,
    defaultBranchRef: {
      target: {
        history: {
          nodes: commitNodes(commits ?? []),
        },
      },
    },
    releases: {
      nodes: (releases ?? [])
        .filter((e: any) => !e.draft)
        .map((e: any) => ({
          tagName: e.tag_name,
          publishedAt: e.published_at,
          url: e.html_url,
          isPrerelease: e.prerelease,
        })),
    },
    issues: nodes(issues?.filter((e: any) => !e.pull_request)),
    pullRequests: nodes(prs),
    milestones: nodes(milestones),
  })
  const kinds: EventKind[] = ['commit', 'release', 'issue', 'pr', 'milestone']
  const missing = kinds.filter((_, i) => results[i].status === 'rejected')
  if (missing.length) {
    events.push(...r.events.filter((e) => missing.includes(e.kind)))
    events.sort((a, b) => a.date.localeCompare(b.date))
  }
  const parent = details?.parent
  const publicParent = parent && !parent.private && (!parent.visibility || parent.visibility === 'public')
  return {
    events,
    commits: commitWindow(commits?.[0]?.sha, commits?.length ?? 0, 100),
    history: results.every((e) => e.status === 'fulfilled'),
    parent: details ? (publicParent ? parent.full_name : undefined) : r.parent,
    isEmpty: commits === null ? true : commits?.length ? false : r.isEmpty,
  }
}

export async function loadPlanet(
  login: string,
  r: Repo,
  detail: boolean,
  signal: AbortSignal,
): Promise<Repo> {
  signal = sessionSignal(signal)
  signal.throwIfAborted()
  if (r.bytes != null && (r.history || !detail)) return r
  const scope = detailsFor(login, r)
  const route = '/repos/' + login + '/' + encodeURIComponent(r.name)
  let base = r
  if (r.bytes == null) {
    try {
      let patch = await scope.get<LanguagePatch>('languages')
      signal.throwIfAborted()
      if (!patch) {
        const stats: Record<string, number> = await request(route + '/languages', signal)
        const languages = Object.entries(stats)
          .map(([name, size]) => lang(name, size))
          .sort((a, b) => b.size - a.size)
        patch = { languages, bytes: languages.reduce((total, l) => total + l.size, 0) }
        await scope.put('languages', patch)
      }
      base = { ...r, ...patch }
    } catch (e) {
      // An unavailable language breakdown should not also hide the timeline.
      if (!detail || signal.aborted) throw e
    }
  }
  signal.throwIfAborted()
  if (!detail || base.history) return base
  let patch = await scope.get<HistoryPatch>('history-v3')
  signal.throwIfAborted()
  if (!patch) {
    if (loggedIn()) {
      const full = await directGraphQL({ login, repo: r.name }, true, true, signal)
      const user = full?.data?.user
      const node = user?.repository
      const fresh = node
        ? graphUser({ login: user.login, avatarUrl: user.avatarUrl, repositories: { nodes: [node] } })
            .repos[0]
        : undefined
      if (!fresh || fresh.url !== r.url) throw Error('这个仓库的档案暂时不可用。')
      patch = {
        events: fresh.events,
        history: fresh.history,
        defaultBranch: fresh.defaultBranch,
        parent: fresh.parent,
        isEmpty: fresh.isEmpty,
        commits: fresh.commits,
      }
      if (fresh.bytes != null) base = { ...base, languages: fresh.languages, bytes: fresh.bytes }
    } else {
      patch = await restHistory(route, r, signal)
    }
    if (patch.history) await scope.put('history-v3', patch)
  }
  signal.throwIfAborted()
  return { ...base, ...patch }
}

export type Contributor = { login: string; avatarUrl?: string; contributions?: number }

export type CrewPage = { members: Contributor[]; more: boolean }

export async function contributorPage(
  login: string,
  r: Repo,
  page: number,
  cancel?: AbortSignal,
): Promise<CrewPage> {
  if (r.isEmpty) return { members: [], more: false }
  if (!Number.isSafeInteger(page) || page < 1) throw Error('无效的贡献者页码。')
  const signal = sessionSignal(cancel)
  const scope = detailsFor(login, r)
  const key = 'crew-v3-' + page
  const saved = await scope.get<CrewPage>(key)
  signal.throwIfAborted()
  if (saved) return saved
  const response = await request(
    '/repos/' + login + '/' + encodeURIComponent(r.name) + '/contributors?per_page=100&page=' + page,
    signal,
  )
  const list: Contributor[] = []
  const seen = new Set<string>()
  for (const c of response) {
    if (c.type !== 'User' || typeof c.login !== 'string' || !validName(c.login)) continue
    const key = c.login.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const member: Contributor = { login: c.login }
    const avatar = link(c.avatar_url)
    if (avatar && new URL(avatar).origin === 'https://avatars.githubusercontent.com') {
      const url = new URL(avatar)
      url.searchParams.set('s', '128')
      member.avatarUrl = url.href
    }
    if (Number.isSafeInteger(c.contributions) && c.contributions >= 0)
      member.contributions = c.contributions
    list.push(member)
  }
  const result = { members: list, more: response.length === 100 }
  await scope.put(key, result)
  signal.throwIfAborted()
  return result
}

export async function contributorCrew(login: string, r: Repo, cancel?: AbortSignal) {
  return (await contributorPage(login, r, 1, cancel)).members
}

export async function contributors(login: string, r: Repo) {
  return (await contributorCrew(login, r)).map((member) => member.login)
}
