const historyFields = `
  releases(first: 5, orderBy: {field: CREATED_AT, direction: DESC}) {
    nodes { tagName publishedAt url isPrerelease }
  }
  issues(first: 5, orderBy: {field: CREATED_AT, direction: DESC}) {
    nodes { title createdAt closedAt state url }
  }
  pullRequests(first: 5, orderBy: {field: CREATED_AT, direction: DESC}) {
    nodes { title createdAt mergedAt closedAt state url headRefName baseRefName }
  }
  milestones(first: 5, orderBy: {field: CREATED_AT, direction: DESC}) {
    nodes { title createdAt closedAt state url }
  }
  defaultBranchRef {
    name
    target { ... on Commit { history(first: 10) { nodes { oid messageHeadline committedDate url } } } }
  }
`

// All user-supplied values go through GraphQL variables, never query text.
function universeQuery(single: boolean, history: boolean) {
  const fragment = history ? 'PlanetHistory' : 'Planet'
  const repositories = single ? `
    repository(name: $repo, followRenames: false) { ...${fragment} }
  ` : `
    repositories(
      first: $count, after: $cursor, privacy: PUBLIC, ownerAffiliations: [OWNER],
      orderBy: {field: CREATED_AT, direction: DESC}
    ) {
      totalCount pageInfo { hasNextPage endCursor } nodes { ...${fragment} }
    }
  `
  return `
    query Universe($login: String!, ${single ? '$repo: String!' : '$count: Int!, $cursor: String'}) {
      user(login: $login) { login name avatarUrl ${repositories} }
      rateLimit { cost remaining limit resetAt }
    }
    fragment ${fragment} on Repository {
      id name url description homepageUrl createdAt isArchived isFork isEmpty
      visibility owner { login } parent { nameWithOwner url visibility }
      primaryLanguage { name }
      languages(first: 25, orderBy: {field: SIZE, direction: DESC}) {
        totalSize edges { size node { name color } }
      }
      ${history ? historyFields : ''}
    }
  `
}

type RepoNode = {
  visibility: string
  owner: { login: string }
  parent?: { visibility: string } | null
}
type GitHubResult = {
  data?: {
    user?: {
      login: string
      name: string | null
      avatarUrl: string
      repository?: RepoNode | null
      repositories?: {
        totalCount: number
        pageInfo: { hasNextPage: boolean; endCursor: string | null }
        nodes: (RepoNode | null)[]
      }
    } | null
    rateLimit?: unknown
  }
  errors?: { type?: string }[]
}

export function failure(status: number, error: string, message: string) {
  return Response.json({ error, message }, { status })
}

export function unauthorized() {
  return failure(401, 'unauthorized', '会话无效或已过期，请重新登录 GitHub。')
}

function upstreamError() {
  return failure(502, 'github_error', '暂时无法读取 GitHub 数据，请稍后再试。')
}

function rateLimited() {
  return failure(429, 'rate_limited', 'GitHub 请求额度不足，请稍后再试。')
}

function notFound() {
  return failure(404, 'not_found', '没有找到这个用户或公开仓库。')
}

function safeNode(node: RepoNode | null, login: string) {
  if (node?.visibility !== 'PUBLIC' || node.owner?.login !== login) return null
  const { owner, visibility, parent, ...planet } = node
  return { ...planet, parent: parent?.visibility === 'PUBLIC' ? parent : null }
}

async function request(token: string, body?: string) {
  const response = await fetch(body ? 'https://api.github.com/graphql' : 'https://api.github.com/user', {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'github-galaxy',
      'Content-Type': 'application/json',
    },
    body,
    signal: AbortSignal.timeout(15000),
    redirect: 'manual',
  })
  if (response.ok) return response
  if (response.status === 401) return unauthorized()
  if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0' ||
      response.headers.has('retry-after')) return rateLimited()
  if (response.status === 403) return failure(403, 'forbidden', 'GitHub 暂时拒绝了这次请求。')
  return upstreamError()
}

export async function github(url: URL, token: string) {
  if (url.pathname === '/me') {
    const response = await request(token)
    if (!response.ok) return response
    const { login, avatar_url } = await response.json<{ login: string; avatar_url: string }>()
    if (!login || !avatar_url) return upstreamError()
    return Response.json({ login, avatar_url })
  }
  const params = url.searchParams
  const login = params.get('login') ?? ''
  const repo = params.get('repo')
  const cursor = params.get('cursor')
  const history = params.get('history') === '1'
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(login) ||
      (repo !== null && (!/^[\w.-]{1,100}$/.test(repo) || cursor !== null)) ||
      (cursor !== null && cursor.length > 1024)) {
    return failure(400, 'bad_query', '请检查用户名、仓库名或分页参数。')
  }

  const variables = repo ? { login, repo } : { login, count: history ? 30 : 100, cursor }
  const response = await request(token, JSON.stringify({ query: universeQuery(!!repo, history), variables }))
  if (!response.ok) return response
  const { data, errors } = await response.json<GitHubResult>()
  if (errors?.length) {
    if (errors.some(e => e.type === 'RATE_LIMITED')) return rateLimited()
    if (errors.some(e => e.type === 'NOT_FOUND')) return notFound()
    return upstreamError()
  }
  const user = data?.user
  if (!user) return notFound()
  const nodes = repo ? [user.repository ?? null] : user.repositories?.nodes
  if (!nodes) return upstreamError()
  const planets = nodes.map(node => safeNode(node, user.login)).filter(Boolean)
  if (repo && !planets.length) return notFound()
  if (planets.length !== nodes.length) return upstreamError()
  const { login: handle, name, avatarUrl } = user
  const repositories = {
    totalCount: user.repositories?.totalCount ?? 1,
    pageInfo: user.repositories?.pageInfo ?? { hasNextPage: false, endCursor: null },
    nodes: planets,
  }
  return Response.json({ data: {
    user: { login: handle, name, avatarUrl, repositories },
    rateLimit: data?.rateLimit,
  } })
}
