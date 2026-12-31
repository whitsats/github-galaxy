import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Orbit,
  RefreshCw,
  Shuffle,
  Telescope,
  UsersRound,
  Star,
} from 'lucide-react'
import { authSession, loadStarred, type StarSource, type RouteStop, type StarRoute } from './api'
import { routeName, starStops, nextStation, type Journey } from './itinerary'
import { miniature } from './portrait'
import { ownsGalaxy } from './roster'
import { RouteList } from './Routes'
import './constellations.css'

type Props = {
  source: StarSource
  viewer?: string
  current?: string
  seen: string[]
  loading: boolean
  initial?: StarRoute
  change: (source: StarSource) => void
  onChoose: (journey: Journey) => void
  onSettings: () => void
  onStarMap?: () => void
}

const heights = [51, 21, 56, 32, 66, 25, 49]
function Constellation({
  stops,
  choose,
  here,
  loading,
}: {
  stops: RouteStop[]
  choose: (i: number) => void
  here: number
  loading: boolean
}) {
  const [page, setPage] = useState(Math.max(0, Math.floor(here / heights.length)))
  const pages = Math.ceil(stops.length / heights.length)
  const active = Math.min(page, pages - 1)
  const start = active * heights.length
  const group = stops.slice(start, start + heights.length)
  const xy = group.map((_, i) => {
    if (group.length === 1) return [50, 40]
    return [50 + (i - (group.length - 1) / 2) * Math.min(82 / (group.length - 1), 24), heights[i]]
  })
  const [hover, highlight] = useState<number>()
  const index =
    hover != null && hover < group.length
      ? hover
      : here >= start && here < start + group.length
        ? here - start
        : 0
  const focus = group[index]
  return (
    <div className="star-field" aria-label="星座预览" role="group">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <polyline
          fill="none"
          stroke="#ffe5a5"
          strokeOpacity=".55"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
          strokeDasharray="4 4"
          points={xy.map((p) => p.join(',')).join(' ')}
        />
      </svg>
      {group.map(({ repo, login }, i) => (
        <button
          key={repo.url}
          aria-label={'星座上的 ' + login + '/' + repo.name}
          style={{ left: xy[i][0] + '%', top: xy[i][1] + '%' }}
          data-active={index === i}
          disabled={loading || here === start + i}
          onClick={() => choose(start + i)}
          onFocus={() => highlight(i)}
          onBlur={() => highlight(undefined)}
          onMouseEnter={() => highlight(i)}
          onMouseLeave={() => highlight(undefined)}
        >
          <img alt="" src={miniature(repo)} />
        </button>
      ))}
      <div>
        <span>
          {focus.login} / <b>{focus.repo.name}</b>
        </span>
        {pages > 1 && (
          <>
            <button disabled={!active} aria-label="上一组星球" onClick={() => setPage(active - 1)}>
              <ChevronLeft size={16} />
            </button>
            {active + 1} / {pages}
            <button
              disabled={active + 1 >= pages}
              aria-label="下一组星球"
              onClick={() => setPage(active + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

type Batch = { mine: RouteStop[]; theirs: RouteStop[]; myNext: number; theirNext: number }
const startBatch: Batch = { mine: [], theirs: [], myNext: 1, theirNext: 1 }

export default function StarRoutes(props: Props) {
  const { source, viewer, change, onSettings, onStarMap } = props
  const mine = source.kind === 'mine'
  const same = ownsGalaxy(viewer, source.login)
  const needToken = source.kind !== 'theirs' && !viewer
  return (
    <>
      {!same && (
        <div className="star-tabs">
          {(['mine', 'theirs', 'shared'] as const).map((kind, i) => {
            const Icon = [Telescope, Star, UsersRound][i]
            return (
              <button
                key={kind}
                disabled={props.loading}
                aria-pressed={source.kind === kind}
                onClick={() => change({ ...source, kind })}
              >
                <Icon size={15} />
                {['我的星座', 'TA 的 Star', '共同 Star'][i]}
              </button>
            )
          })}
        </div>
      )}
      {onStarMap && (
        <button className="route-owner" disabled={props.loading} onClick={onStarMap}>
          <Orbit size={16} />
          探索当前星系的其他仓库
          <ChevronRight size={15} />
        </button>
      )}
      {needToken ? (
        <div className="route-note">
          <p>连接 GitHub Token 后，就可以查看{mine ? '自己' : '你们共同'} Star 的公开仓库。</p>
          <button className="gold" onClick={onSettings}>
            打开旅行设置
          </button>
        </div>
      ) : (
        <Catalog key={source.login + '/' + source.kind} {...props} />
      )}
    </>
  )
}

function Catalog({ source, seen, current, loading, onChoose, initial }: Props) {
  const session = authSession()
  const [batch, setBatch] = useState(startBatch)
  const [request, setRequest] = useState({ batch: startBatch, refresh: false })
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [language, filter] = useState(initial?.source === source ? initial.language : '')
  const mine = source.kind === 'mine'
  const shared = source.kind === 'shared'
  useEffect(() => {
    const ctrl = new AbortController()
    const b = request.batch
    setError('')
    setBusy(true)
    const page = (login: string | undefined, n: number) =>
      n ? loadStarred(login, n, ctrl.signal, request.refresh) : undefined
    Promise.all([
      page(undefined, source.kind === 'theirs' ? 0 : b.myNext),
      page(source.login, mine ? 0 : b.theirNext),
    ])
      .then(([me, them]) => {
        if (ctrl.signal.aborted || session.aborted) return
        setBatch({
          mine: b.mine.concat(me?.stops ?? []),
          theirs: b.theirs.concat(them?.stops ?? []),
          myNext: me?.next ?? 0,
          theirNext: them?.next ?? 0,
        })
      })
      .catch((e) => {
        if (!ctrl.signal.aborted && !session.aborted)
          setError(
            e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '暂时无法连接 GitHub。',
          )
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false)
      })
    return () => ctrl.abort()
  }, [request, session, source, mine])
  const all = useMemo(() => starStops(source, batch.mine, batch.theirs, ''), [source, batch])
  const languages = useMemo(
    () => [...new Set(all.flatMap((s) => s.repo.languages.map((l) => l.name)))].sort(),
    [all],
  )
  const stops = useMemo(
    () => (language ? starStops(source, batch.mine, batch.theirs, language) : all),
    [language, all, source, batch],
  )
  const more = batch !== startBatch && !!(batch.myNext || batch.theirNext)
  const route: StarRoute = { source, language, stops, partial: more, fetched: Date.now() }
  const here = stops.findIndex((s) => s.repo.url === current)
  function choose(index: number) {
    if (loading || index < 0 || index === here) return
    onChoose({ index, route })
  }
  return (
    <>
      <div className="route-key">
        <span>
          {mine
            ? '我 Star 的公开仓库'
            : shared
              ? '我和 @' + source.login + ' 共同 Star 的公开仓库'
              : '@' + source.login + ' Star 的公开仓库'}
        </span>
        {batch !== startBatch && (
          <strong>
            {more ? '已加载 ' : ''}
            {stops.length} 颗
          </strong>
        )}
      </div>
      <div className="route-tools">
        <label>
          <select
            aria-label="星座语言"
            value={language}
            disabled={loading}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">全部语言</option>
            {languages.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <button
          className="circle"
          disabled={busy || loading}
          aria-label={'刷新' + routeName(source)}
          onClick={() => {
            filter('')
            setRequest({ batch: startBatch, refresh: true })
          }}
        >
          <RefreshCw size={16} />
        </button>
        <button
          className="gold"
          disabled={loading || stops.length <= (here < 0 ? 0 : 1)}
          onClick={() => choose(nextStation(route, here, seen, true))}
        >
          <Shuffle size={16} />
          随机出发
        </button>
      </div>
      {stops.length > 0 && (
        <>
          <Constellation key={language} {...{ stops, choose, here, loading }} />
          <RouteList {...{ route, seen, choose, here, loading }} />
        </>
      )}
      {busy && (
        <div className="star-more" role="status">
          正在读取 Star…
        </div>
      )}
      {error && (
        <div className="star-more" role="alert">
          {error}
          <button onClick={() => setRequest({ ...request })}>重试</button>
        </div>
      )}
      {!busy && !error && !stops.length && (
        <div className="route-note" role="status">
          {more
            ? '已加载的仓库中暂未找到匹配项。'
            : shared
              ? '暂时没有共同 Star 的公开仓库。'
              : mine
                ? '这里会显示你在 GitHub 上 Star 的公开仓库。'
                : '暂无可见的公开 Star，或对方的个人资料已设为私密。'}
        </div>
      )}
      {more && !busy && !error && (
        <button
          className="star-more"
          disabled={loading}
          onClick={() => setRequest({ batch, refresh: false })}
        >
          加载更多 Star
        </button>
      )}
    </>
  )
}
