import { useEffect, useState } from 'react'
import { ChevronRight, ChevronDown, Check, MapPin, RefreshCw, Shuffle, Star, Orbit } from 'lucide-react'
import { popularRoute, starState, type StarRoute } from './api'
import { nextStation, type Journey } from './itinerary'
import { marks } from './model'
import { miniature } from './portrait'
import './routes.css'

type Props = {
  initial: string
  seen: string[]
  current?: string
  onChoose: (value: Journey) => void
  onFilter: (language: string) => void
  onStarMap?: () => void
  loading: boolean
}

export default function Routes({ initial, seen, current, onChoose, onFilter, onStarMap, loading }: Props) {
  const [route, setRoute] = useState<StarRoute>()
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setRoute(undefined)
    setError('')
    popularRoute(initial, controller.signal, refresh > 0)
      .then((result) => {
        if (!controller.signal.aborted) setRoute(result)
      })
      .catch((reason) => {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof Error && /[\u4e00-\u9fff]/.test(reason.message)
              ? reason.message
              : '暂时连不上 GitHub，请稍后重试。',
          )
        }
      })
    return () => controller.abort()
  }, [initial, refresh])
  const here = route?.stops.findIndex((stop) => stop.repo.url === current) ?? -1
  const busy = !error && !route
  const count = route?.stops.length ?? 0
  function choose(index: number) {
    if (route && index >= 0 && !loading) onChoose({ route, index })
  }
  return (
    <>
      <div className="route-key">
        <span>近 30 天新建的公开仓库，按 Star 总数排序</span>
        {route && (
          <time>
            {new Date(route.fetched).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}{' '}
            更新
          </time>
        )}
      </div>
      <div className="route-tools">
        <label>
          <select
            aria-label="航线语言"
            value={initial}
            disabled={loading}
            onChange={(e) => {
              setRefresh(0)
              onFilter(e.target.value)
            }}
          >
            <option value="">全部语言</option>
            {Object.keys(marks).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <ChevronDown size={15} />
        </label>
        <button
          className="circle"
          aria-label="刷新热门航线"
          title="刷新热门航线"
          onClick={() => setRefresh((v) => v + 1)}
          disabled={busy || loading}
        >
          <RefreshCw size={16} />
        </button>
        <button
          className="gold"
          disabled={!route || loading || count <= (here >= 0 ? 1 : 0)}
          onClick={() => route && choose(nextStation(route, here, seen, true))}
        >
          <Shuffle size={16} />
          随机出发
        </button>
      </div>
      {onStarMap && (
        <button className="route-owner" onClick={onStarMap} disabled={loading}>
          <Orbit size={16} />
          {loading ? '正在打开星图…' : '探索当前星系的其他仓库'}
          <ChevronRight size={15} />
        </button>
      )}
      {busy && (
        <div className="route-note" role="status">
          正在读取 GitHub 公开仓库…
        </div>
      )}
      {error && (
        <div className="route-note" role="alert">
          {error}
          <button className="pill glass" onClick={() => setRefresh((v) => v + 1)}>
            重试
          </button>
        </div>
      )}
      {route?.partial && (
        <div role="status" className="route-key">
          本次搜索只返回部分结果，可稍后刷新。
        </div>
      )}
      {route && !count && (
        <div className="route-note" role="status">
          暂无匹配仓库，换一种语言试试。
        </div>
      )}
      {route && count > 0 && (
        <RouteList route={route} loading={loading} choose={choose} here={here} seen={seen} />
      )}
    </>
  )
}

export function RouteList({
  route,
  loading,
  choose,
  here,
  seen,
}: {
  route: StarRoute
  loading: boolean
  choose: (index: number) => void
  here: number
  seen: string[]
}) {
  const visited = new Set(seen)
  return (
    <ol className="route-list" aria-label={route.source ? 'Star 航线仓库' : 'GitHub 新仓库人气榜'}>
      {route.stops.map(({ login, repo, stars }, index) => (
        <li key={repo.url}>
          <button
            onClick={() => choose(index)}
            disabled={loading || here === index}
            aria-current={here === index ? 'location' : undefined}
            aria-label={`前往 ${login}/${repo.name}`}
          >
            <span className="route-rank">{String(index + 1).padStart(2, '0')}</span>
            <img loading="lazy" src={miniature(repo)} alt="" />
            <span className="route-copy">
              <strong title={login + '/' + repo.name}>
                <span>{login} / </span>
                {repo.name}
              </strong>
              <span title={repo.description}>{repo.description || 'GitHub 公开仓库'}</span>
              <small>
                {repo.languages[0] && (
                  <span>
                    <i style={{ background: repo.languages[0].color }} />
                    {repo.languages[0].name}
                  </span>
                )}
                {here === index ? (
                  <em>
                    <MapPin size={12} />
                    当前星球
                  </em>
                ) : (
                  visited.has(repo.url) && (
                    <em>
                      <Check size={12} />
                      已踏足
                    </em>
                  )
                )}
              </small>
            </span>
            <span className="route-score">
              <Star size={14} fill="currentColor" />
              {(starState(repo).count ?? stars).toLocaleString('zh-CN')}
            </span>
            <ChevronRight className="route-chevron" size={16} />
          </button>
        </li>
      ))}
    </ol>
  )
}
