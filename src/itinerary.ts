import type { StarRoute, RouteStop, StarSource } from './api'
import type { Universe } from './model'

export type Journey = { route: StarRoute; index: number }

export function routeName(source?: StarSource) {
  return !source
    ? '热门航线'
    : source.kind === 'mine'
      ? '我的星座'
      : source.kind === 'shared'
        ? '共同 Star'
        : '同好航线'
}

export function starStops(source: StarSource, mine: RouteStop[], theirs: RouteStop[], language: string) {
  const matching =
    source.kind === 'shared' ? new Set(mine.map((stop) => stop.repo.url.toLowerCase())) : undefined
  const seen = new Set<string>()
  return (source.kind === 'mine' ? mine : theirs).filter(({ repo }) => {
    const key = repo.url.toLowerCase()
    if (
      seen.has(key) ||
      (matching && !matching.has(key)) ||
      (language && repo.languages[0]?.name !== language)
    )
      return false
    seen.add(key)
    return true
  })
}

// A route stop already contains enough public metadata to land. Only load
// the owner's complete catalog when explicitly opening their star map.
export function destination({ route, index }: Journey): Universe {
  const { login, avatarUrl, repo } = route.stops[index]
  return { login, avatarUrl, repos: [repo], fetched: route.fetched }
}

export function nextStation(route: StarRoute, current: number, seen: string[], random = false) {
  const left: number[] = []
  const visited = new Set(seen)
  const { stops } = route
  for (let offset = 1; offset <= stops.length; offset++) {
    const index = (current + offset) % stops.length
    if (index !== current && !visited.has(stops[index].repo.url)) left.push(index)
  }
  if (!left.length && random) {
    // A completed route can be revisited by explicitly choosing random travel.
    stops.forEach((_, i) => {
      if (i !== current) left.push(i)
    })
  }
  return left[random ? Math.floor(Math.random() * left.length) : 0] ?? -1
}

export function visitedByOwner(urls: Iterable<string>, owner: string) {
  const prefix = 'https://github.com/' + owner.toLowerCase() + '/'
  let count = 0
  for (const url of urls) if (url.toLowerCase().startsWith(prefix)) count++
  return count
}
