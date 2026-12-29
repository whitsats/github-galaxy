import {
  commitWindow,
  graphUser,
  historyOf,
  lang,
  link,
  sortRepos,
  validName,
  type Universe,
  type Repo,
  type EventKind,
  type Entry,
} from './model.ts'
export const worker = (import.meta.env?.VITE_WORKER_URL || '').replace(/\/+$/, '')
let session = ''
const auth = new URLSearchParams(globalThis.location?.hash.slice(1))
if (auth.has('session') || auth.has('auth_error')) {
  session = (worker && auth.get('session')) || ''
  auth.delete('session')
  history.replaceState(null, '', location.pathname + location.search)
}
export const loginError = !!worker && auth.has('auth_error')
export const loggedIn = () => !!session
export function logout() {
  session = ''
  for (const key of memory.keys()) if (key.startsWith('auth/')) memory.delete(key)
  for (const key of generations.keys()) if (key.startsWith('auth/')) generations.delete(key)
}
export function signIn() {
  const base = new URL('./', location.href).href
  location.assign(worker + '/login?app=' + encodeURIComponent(base))
}

// Only guest data is persisted. Keep the same keys across refreshes, but require
// every detail entry to match the generation of its owning universe.
type CacheEntry = { at: number; generation: number; data: unknown }
const memory = new Map<string, CacheEntry>()
const generations = new Map<string, number>()
const ownerKey = (login: string) => (session ? 'auth/' : 'public-v3/') + login.toLowerCase()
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
async function request(path: string, signal?: AbortSignal) {
  const api = path.startsWith('/universe') || path === '/me'
  const token = session
  if (api && (!worker || !token)) throw Error('请先登录 GitHub。')
  const res = await fetch((api ? worker : 'https://api.github.com') + path, {
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000),
    cache: 'no-store',
    credentials: 'omit',
    headers: api ? { Authorization: 'Bearer ' + token } : {},
  })
  if (api && session !== token) throw new DOMException('Session ended', 'AbortError')
  if (res.status === 404) throw Error('没有找到这个 GitHub 用户或公开仓库。')
  if (api && res.status === 401) {
    logout()
    throw Error('登录已过期，请重新登录或用游客模式继续。')
  }
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000
    if (res.headers.get('x-ratelimit-remaining') === '0' && reset > Date.now() && Number.isFinite(reset)) {
      const minutes = Math.ceil((reset - Date.now()) / 60000)
      throw Error(`GitHub 暂时限制了访问，请在约 ${minutes} 分钟后重试。`)
    }
    throw Error('GitHub 暂时限制了访问，请稍后再试。')
  }
  if (res.status === 204) return []
  // GitHub reports an uninitialized repository as a conflict on /commits.
  if (res.status === 409 && path.includes('/commits?')) {
    const data = await res.json()
    if (/repository is empty/i.test(data.message)) return null
  }
  if (!res.ok) throw Error('暂时无法连接 GitHub，请稍后重试。')
  const data = await res.json()
  if (api && session !== token) throw new DOMException('Session ended', 'AbortError')
  if (data.errors?.length) throw Error('部分公开记录暂时不可用。')
  return data
}
export const userInfo = () => request('/me')
async function graph(login: string, signal: AbortSignal) {
  const u = await request('/universe?login=' + login, signal)
  const value = u.data.user
  if (!value) throw Error('未找到该用户。')
  let page = value.repositories.pageInfo
  while (page.hasNextPage) {
    try {
      const more = await request(
        '/universe?login=' + login + '&cursor=' + encodeURIComponent(page.endCursor),
        signal,
      )
      const next = more.data.user.repositories
      if (!next.nodes.length || next.pageInfo.endCursor === page.endCursor) throw Error('无法继续翻页')
      value.repositories.nodes.push(...next.nodes)
      page = next.pageInfo
    } catch (e) {
      if (signal.aborted || !session || !value.repositories.nodes.length) throw e
      return { ...graphUser(value), partial: true }
    }
  }
  return graphUser(value)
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
      repos.push({
        name: n.name,
        url: n.html_url,
        description: n.description || '',
        createdAt: n.created_at,
        homepageUrl: link(n.homepage),
        isFork: n.fork,
        isArchived: n.archived,
        defaultBranch: n.default_branch,
        languages: n.language ? [lang(n.language, 0)] : [],
        history: false,
        events: historyOf(n),
      })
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
export async function loadUser(login: string, signal: AbortSignal, refresh = false): Promise<Universe> {
  if (!validName(login)) throw Error('请输入正确的 GitHub 用户名。')
  const key = ownerKey(login)
  if (!refresh) {
    const saved = await cache<Universe>(key, 0)
    signal.throwIfAborted()
    if (saved) {
      generations.set(key, saved.fetched)
      return saved
    }
    if (login.toLowerCase() === 'whitsats' && !session) {
      const snap = await fetch('./whitsats.json', { signal }).then((r) => r.json())
      generations.set(key, 0)
      return { ...graphUser(snap), avatarUrl: './whitsats-avatar.jpg', snapshot: true }
    }
  }
  const data = await (session ? graph : guest)(login, signal)
  signal.throwIfAborted()
  if (!data.repos.length) throw Error('这里还没有可探索的公开仓库。')
  data.fetched = Math.max(data.fetched, (generations.get(key) ?? 0) + 1)
  generations.set(key, data.fetched)
  if (!data.partial) await cache(key, 0, data)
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
  signal.throwIfAborted()
  const cursor = repo.commits
  if (!cursor?.next || !repo.history || repo.isEmpty) return repo
  const { head, next: page, total } = cursor
  if (!validName(login) || !/^[\w.-]{1,100}$/.test(repo.name) || !/^[0-9a-f]{40}$/i.test(head))
    throw Error('仓库信息已更新，请刷新星图。')
  const cache = detailsFor(login, repo)
  const key = 'commits/' + head + '/' + page
  type Page = { rows: Entry[]; more: boolean }
  let result = await cache.get<Page>(key)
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
    await cache.put(key, result)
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
  signal.throwIfAborted()
  if (r.bytes != null && (r.history || !detail)) return r
  const scope = detailsFor(login, r)
  const route = '/repos/' + login + '/' + encodeURIComponent(r.name)
  let base = r
  if (r.bytes == null) {
    try {
      let patch = await scope.get<LanguagePatch>('languages')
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
  if (!patch) {
    if (session) {
      const full = await request(
        '/universe?login=' + login + '&history=1&repo=' + encodeURIComponent(r.name),
        signal,
      )
      const fresh = graphUser(full.data.user).repos[0]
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

export async function contributors(login: string, r: Repo) {
  if (r.isEmpty) return []
  const scope = detailsFor(login, r)
  const saved = await scope.get<string[]>('people')
  if (saved) return saved
  const response = await request(
    '/repos/' + login + '/' + encodeURIComponent(r.name) + '/contributors?per_page=12',
  )
  const list: string[] = response
    .filter((c: any) => c.type === 'User' && c.login !== login)
    .map((c: any) => c.login)
  await scope.put('people', list)
  return list
}
