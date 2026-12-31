export type Theme = 'forest' | 'peach' | 'ice'
export type EventKind = 'created' | 'commit' | 'issue' | 'pr' | 'release' | 'milestone'
export type Entry = {
  kind: EventKind
  title: string
  date: string
  url: string
  state?: string
  head?: string
  base?: string
}
export type Language = { name: string; size: number; color: string }
export type Repo = {
  name: string
  url: string
  stargazerCount?: number
  description: string
  createdAt: string
  homepageUrl?: string
  isArchived: boolean
  isFork: boolean
  parent?: string
  defaultBranch?: string
  isEmpty?: boolean
  languages: Language[]
  bytes?: number
  events: Entry[]
  history: boolean
  commits?: { head: string; next?: number; total?: number }
  contributors?: string[]
}
export type Universe = {
  login: string
  avatarUrl: string
  repos: Repo[]
  snapshot?: boolean
  partial?: boolean
  fetched: number
}
export const kinds: Record<EventKind, string> = {
  created: '仓库创建',
  commit: '提交地层',
  issue: '问题信箱',
  pr: '合流闸门',
  release: '发布城镇',
  milestone: '里程碑',
}
export const marks: Record<string, [string, Theme, string]> = {
  Python: ['#5ba8fc', 'forest', '小蟒蛇'],
  JavaScript: ['#ffde58', 'peach', '闪电方块'],
  TypeScript: ['#539af8', 'ice', '蓝水晶'],
  Java: ['#ff8969', 'peach', '咖啡泉'],
  PHP: ['#b89de9', 'forest', '小象'],
  Ruby: ['#ff5373', 'peach', '红宝石'],
  Go: ['#46dce2', 'forest', '地鼠'],
  'C++': ['#76c3f4', 'ice', '双生晶石'],
  C: ['#abb7c9', 'ice', '芯片'],
  'C#': ['#ad82f0', 'ice', '魔法方块'],
  HTML: ['#ff835c', 'peach', '积木屋'],
  CSS: ['#d397ff', 'forest', '彩虹花'],
  Astro: ['#fb8f4b', 'ice', '望远镜'],
  Swift: ['#ff7843', 'peach', '雨燕'],
  Rust: ['#ef8458', 'peach', '小螃蟹'],
  Shell: ['#8fd049', 'forest', '贝壳'],
  PowerShell: ['#74bfe9', 'ice', '海螺'],
  GDScript: ['#6dccea', 'ice', '齿轮'],
  Kotlin: ['#d698ff', 'peach', '棱镜'],
  Lua: ['#7886f5', 'ice', '小月亮'],
}
export function seedOf(str: string) {
  let s = 17
  for (const char of str) s = (Math.imul(s, 31) + char.charCodeAt(0)) >>> 0
  return s
}
export function themeOf(r: Repo): Theme {
  const scores = { forest: 0, ice: 0, peach: 0 }
  for (const l of r.languages) {
    const theme = marks[l.name]?.[1] || (['forest', 'peach', 'ice'] as const)[seedOf(l.name) % 3]
    scores[theme] += l.size || 1
  }
  // A substantial forest zone supplies a shared river through mixed habitats.
  // Other worlds use a continuous icing rim or frozen coast underneath their regions.
  const total = scores.ice + scores.peach + scores.forest
  if (total && scores.forest / total >= 0.3 && scores.ice / total < 0.5) return 'forest'
  return r.languages.length
    ? (Object.keys(scores) as Theme[]).sort((a, b) => scores[b] - scores[a])[0]
    : 'ice'
}
export const planetScale = (r: Repo) =>
  r.isFork ? 0.71 : r.bytes == null ? 0.92 : Math.min(1.13, 0.56 + 0.074 * Math.log10(1 + r.bytes))
export const starLight = (count = 0) => Math.min(1, Math.log10(1 + Math.max(0, count)) / 4)
export const starCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
export function repositoryTarget(url: string) {
  const match = /^https:\/\/github\.com\/([\w-]+)\/([\w.-]{1,100})\/?$/i.exec(url)
  if (!match || !validName(match[1]) || match[2] === '.' || match[2] === '..') return
  return { login: match[1], name: match[2] }
}
export const validName = (login: string) =>
  !login.includes('--') && /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(login)
export function link(value?: string) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href
  } catch {
    /** no external link */
  }
}
export function lang(name: string, size: number, color?: string): Language {
  return { name, size, color: marks[name]?.[0] || color || '#b6c5ff' }
}
export const ratio = (r: Repo, l: Language) =>
  r.bytes ? l.size / r.bytes : 1 / Math.max(1, r.languages.length)
export function sortRepos(repos: Repo[], login: string) {
  const pick = [
    'dsh-composer-pet',
    'margin',
    'langgraph-agent-course',
    'Project-models',
    'eye-care-assistant',
    'skill-draft-brawl',
  ]
  const weight = (r: Repo) =>
    login.toLowerCase() === 'whitsats'
      ? r.name === 'neon-rift'
        ? 999
        : pick.includes(r.name)
          ? pick.indexOf(r.name)
          : 10
      : 10
  return [...repos].sort(
    (a, b) =>
      weight(a) - weight(b) ||
      Number(a.isFork) - Number(b.isFork) ||
      b.createdAt.localeCompare(a.createdAt),
  )
}
export function percent(f: number) {
  return f < 0.001 && f > 0 ? '<0.1%' : +(100 * f).toFixed(1) + '%'
}
export function historyOf(n: any): Entry[] {
  const list: Entry[] = []
  function add(
    kind: EventKind,
    title: string,
    date: string,
    url: string,
    state?: string,
    refs?: Pick<Entry, 'head' | 'base'>,
  ) {
    if (date && url) list.push({ kind, title, date, url, state, ...refs })
  }
  add(
    'created',
    '在 GitHub 创建仓库',
    n.createdAt ?? n.created_at,
    n.url?.startsWith('https://github.com/') ? n.url : n.html_url,
  )
  for (const e of n.defaultBranchRef?.target?.history?.nodes || [])
    add('commit', e.messageHeadline, e.committedDate, e.url)
  for (const e of n.releases?.nodes || [])
    add('release', e.tagName, e.publishedAt, e.url, e.isPrerelease ? '预发布' : '正式版')
  for (const [group, kind] of [
    ['milestones', 'milestone'],
    ['issues', 'issue'],
    ['pullRequests', 'pr'],
  ] as const) {
    for (const e of n[group]?.nodes || []) {
      const refs =
        kind === 'pr' && (e.headRefName || e.baseRefName)
          ? { head: e.headRefName, base: e.baseRefName }
          : undefined
      add(kind, e.title, e.createdAt, e.url, '已创建', refs)
      if (e.mergedAt || e.closedAt)
        add(kind, e.title, e.mergedAt || e.closedAt, e.url, e.mergedAt ? '已合并' : '已关闭', refs)
    }
  }
  return list.sort((a, b) => a.date.localeCompare(b.date))
}
// Pin pagination to the tip returned by GitHub, before ordering by date.
// Timestamps can be out of order after imports and merges.
export function commitWindow(head: string | undefined, count: number, limit: number, total?: number) {
  if (!head || !/^[0-9a-f]{40}$/i.test(head) || !count) return
  const more = total == null ? count >= limit : count < total
  return { head, total, next: more ? Math.floor(count / 100) + 1 : undefined }
}
export function graphUser(u: any): Universe {
  const repos: Repo[] = u.repositories.nodes
    .filter(
      (n: any) =>
        n &&
        !n.isPrivate &&
        (!n.visibility || n.visibility === 'PUBLIC') &&
        (!n.owner || n.owner.login === u.login),
    )
    .map((n: any) => ({
      name: n.name,
      url: n.url,
      stargazerCount: starCount(n.stargazerCount),
      description: n.description || '',
      createdAt: n.createdAt,
      homepageUrl: link(n.homepageUrl),
      isFork: n.isFork,
      isArchived: n.isArchived,
      isEmpty: n.isEmpty,
      defaultBranch: n.defaultBranchRef?.name,
      parent:
        n.parent?.isPrivate || (n.parent?.visibility && n.parent.visibility !== 'PUBLIC')
          ? undefined
          : n.parent?.nameWithOwner,
      languages:
        n.languages?.edges
          ?.filter((e: any) => e?.node?.name)
          .map((e: any) => lang(e.node.name, e.size, e.node.color)) ??
        (n.primaryLanguage ? [lang(n.primaryLanguage.name, 0)] : []),
      bytes: n.languages?.totalSize,
      events: historyOf(n),
      commits: graphWindow(n.defaultBranchRef?.target?.history),
      history: !!n.releases?.nodes,
    }))
  return { login: u.login, avatarUrl: u.avatarUrl, repos: sortRepos(repos, u.login), fetched: Date.now() }
}

function graphWindow(history?: { nodes: { oid: string }[]; totalCount?: number }) {
  const nodes = history?.nodes
  return nodes?.length ? commitWindow(nodes[0].oid, nodes.length, 10, history?.totalCount) : undefined
}
