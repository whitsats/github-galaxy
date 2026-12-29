import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  GitFork,
  Heart,
  ListFilter,
  LocateFixed,
  Minus,
  Orbit,
  Plus,
  X,
} from 'lucide-react'
import { percent, seedOf, themeOf, planetScale, type Repo, type Universe } from './model'
import { miniature } from './portrait'
import Nebula from './Nebula'
import './atlas.css'

type Props = {
  forming: boolean
  universe: Universe
  current: Repo
  onChoose: (repo: Repo) => void
  onClose: () => void
  onList: () => void
  seen: string[]
  stars: string[]
  reduce: boolean
}
type Point = { x: number; y: number }
type View = Point & { zoom: number }
const home: View = { x: 0, y: 0, zoom: 1 }
const day = 86400000
const iso = (t: number) => new Date(t * day).toISOString().slice(0, 10)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

// Add planets along a spiral in creation order. Advance farther across quiet
// periods. Each new position depends only on the older stars, never the filter.
function spiral(repos: Repo[]) {
  const sorted = [...repos].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name),
  )
  let angle = 0,
    previous = 0
  const cells = new Map<string, Point[]>()
  const occupied = ({ x, y }: Point) => {
    for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
      for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
        if (cells.get(i + ',' + j)?.some((p) => Math.abs(x - p.x) < 1 && Math.abs(y - p.y) < 1)) return true
      }
    }
    return false
  }
  return sorted.map((repo, i) => {
    const date = Math.floor(Date.parse(repo.createdAt) / day)
    const gap = i ? Math.min(1.1, (date - previous) / 300) : 0
    previous = date
    let p: Point
    if (i) angle += (1 + gap) / (0.45 + 0.235 * angle)
    do {
      const radius = 0.45 + 0.235 * angle
      p = { x: radius * Math.cos(angle - 1.8), y: radius * Math.sin(angle - 1.8) }
      angle += 0.06 / radius
    } while (occupied(p))
    const cell = Math.floor(p.x) + ',' + Math.floor(p.y)
    cells.set(cell, [...(cells.get(cell) || []), p])
    return { ...p, date, repo, seed: seedOf(repo.url), theme: themeOf(repo) }
  })
}

function trail(points: Point[]) {
  if (!points.length) return ''
  let path = 'M' + points[0].x + ' ' + points[0].y
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      before = points[i - 2] || a,
      after = points[i + 1] || b
    path +=
      ' C' +
      [
        a.x + (b.x - before.x) / 6,
        a.y + (b.y - before.y) / 6,
        b.x - (after.x - a.x) / 6,
        b.y - (after.y - a.y) / 6,
        b.x,
        b.y,
      ].join(' ')
  }
  return path
}

export default function Atlas({
  forming,
  universe,
  current,
  onChoose,
  onClose,
  onList,
  seen,
  stars,
  reduce,
}: Props) {
  const points = useMemo(() => spiral(universe.repos), [universe.repos])
  const dates = useMemo(() => [...new Set(points.map((p) => p.date))], [points])
  const years = useMemo(() => [...new Set(dates.map((d) => iso(d).slice(0, 4)))], [dates])
  const now = Math.max(Math.floor(Date.now() / day), dates.at(-1) ?? 0)
  const start = dates[0] ?? now
  const [date, setDate] = useState(now)
  const [view, setView] = useState(home)
  const [size, setSize] = useState({ w: 1, h: 1 })
  const box = useRef<HTMLDivElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const pointers = useRef(new Map<number, Point>()).current
  const drag = useRef({ moved: false, origin: { x: 0, y: 0 } })
  useEffect(() => {
    if (forming) return
    const prior = document.activeElement
    close.current?.focus({ preventScroll: true })
    return () => {
      if (prior instanceof HTMLElement && prior.isConnected) prior.focus({ preventScroll: true })
    }
  }, [forming])
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect
      setSize({ w, h })
      setView(home)
    })
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const { w, h } = size
  const { planets, dx, dy, path } = useMemo(() => {
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y)
    const left = Math.min(...xs),
      top = Math.min(...ys)
    const cols = Math.max(...xs) - left,
      rows = Math.max(...ys) - top
    const dx = w / (cols + 1.25),
      dy = h / (rows + 1.72)
    const planets = points
      .filter((p) => p.date <= date)
      .map((p) => ({
        ...p,
        x: w / 2 + (p.x - left - cols / 2) * dx * view.zoom,
        y: h / 2 + (p.y - top - rows / 2) * dy * view.zoom,
      }))
    return { planets, dx: dx * view.zoom, dy: dy * view.zoom, path: trail(planets) }
  }, [points, w, h, date, view.zoom])
  const diameter = Math.max(8, Math.min(118, dy * 0.9, dx * 0.95))
  const labelWidth = Math.min(dx * 0.97, 170)
  const compact = labelWidth < 95 && dy > 72
  const hideNames = labelWidth < 48 || dy < 51
  const previous = dates.filter((d) => d < date).at(-1),
    next = dates.find((d) => d > date)
  const jump = (d: number) => {
    setDate(d)
    setView(home)
  }
  const bounded = (v: View) => ({
    zoom: v.zoom,
    x: clamp(v.x, (-w * v.zoom) / 2, (w * v.zoom) / 2),
    y: clamp(v.y, (-h * v.zoom) / 2, (h * v.zoom) / 2),
  })
  const zoomAt = (factor: number, x = w / 2, y = h / 2) =>
    setView((old) => {
      const zoom = clamp(old.zoom * factor, 0.7, 8),
        ratio = zoom / old.zoom
      return bounded({
        zoom,
        x: old.x * ratio + (x - w / 2) * (1 - ratio),
        y: old.y * ratio + (y - h / 2) * (1 - ratio),
      })
    })
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    const p = { x: e.clientX, y: e.clientY }
    if (!pointers.size) drag.current = { origin: p, moved: false }
    else drag.current.moved = true
    pointers.set(e.pointerId, p)
    const capture = (e.target as Element).closest('button') || e.currentTarget
    capture.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const old = pointers.get(e.pointerId)
    if (!old) return
    const x = e.clientX,
      y = e.clientY
    const origin = drag.current.origin
    if (!drag.current.moved && Math.hypot(x - origin.x, y - origin.y) < 5) return
    drag.current.moved = true
    pointers.set(e.pointerId, { x, y })
    if (pointers.size === 1) {
      setView((v) => bounded({ ...v, x: v.x + x - old.x, y: v.y + y - old.y }))
    } else if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1]
      const distance = Math.max(1, Math.hypot(other.x - old.x, other.y - old.y))
      const rect = e.currentTarget.getBoundingClientRect()
      zoomAt(
        Math.hypot(other.x - x, other.y - y) / distance,
        (x + other.x) / 2 - rect.left,
        (y + other.y) / 2 - rect.top,
      )
    }
  }
  const visibleYear = iso(date).slice(0, 4)
  const dateText = iso(date).replaceAll('-', '.')
  return (
    <section
      className={'atlas' + (reduce ? ' atlas-still' : '')}
      inert={forming}
      aria-hidden={forming}
      role="dialog"
      aria-label="时间星图"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') onClose()
        if (e.key === '+' || e.key === '=') zoomAt(1.25)
        if (e.key === '-') zoomAt(0.8)
        if (e.key === '0') setView(home)
        if (!(e.target instanceof HTMLInputElement) && e.key.startsWith('Arrow')) {
          e.preventDefault()
          const x = Number(e.key === 'ArrowLeft') - Number(e.key === 'ArrowRight')
          const y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')
          setView((v) => bounded({ ...v, x: v.x + x * w * 0.13, y: v.y + y * h * 0.13 }))
        }
      }}
    >
      <div className="atlas-top">
        <Orbit size={34} />
        <div className="atlas-title">
          <h2>时间星图</h2>
          <span>
            @{universe.login} · {planets.length} / {points.length} 颗星球
          </span>
        </div>
        <button className="atlas-list" onClick={onList}>
          <ListFilter size={18} />
          仓库列表
        </button>
        <button className="atlas-x" aria-label="关闭时间星图" ref={close} onClick={onClose}>
          <X size={22} />
        </button>
      </div>

      <div
        ref={box}
        className="atlas-field"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => pointers.delete(e.pointerId)}
        onPointerCancel={(e) => pointers.delete(e.pointerId)}
        onLostPointerCapture={(e) => pointers.delete(e.pointerId)}
        onWheel={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          zoomAt(Math.exp(-clamp(e.deltaY, -100, 100) * 0.002), e.clientX - rect.left, e.clientY - rect.top)
        }}
      >
        <div className="atlas-plane" style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px)' }}>
          <Nebula width={w} height={h} seed={seedOf(universe.login)} zoom={view.zoom} />
        </div>
        <div className="atlas-clip">
          <div
            className="atlas-plane"
            style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px)' }}
          >
            <svg className="atlas-path" aria-hidden="true">
              <path
                d={path}
                stroke="#a89dff"
                strokeWidth="8"
                opacity=".33"
                style={{ filter: 'blur(7px)' }}
              />
              <path d={path} stroke="#cbbefe" strokeWidth="1" opacity=".23" />
              <path
                d={path}
                stroke="#dedaff"
                strokeWidth="2"
                opacity=".65"
                strokeDasharray="1 9"
                strokeLinecap="round"
              />
            </svg>
            {planets.map(({ repo, x, y, seed, theme }) => {
              const src = miniature(repo, universe.snapshot)
              const info = repo.languages
                .slice(0, 3)
                .map((l) => l.name + (repo.bytes ? ' ' + percent(l.size / repo.bytes) : ''))
                .join(' · ')
              const chosen = current.url === repo.url
              const isSaved = stars.includes(repo.url),
                visited = seen.includes(repo.url)
              const name =
                repo.name +
                ' · ' +
                repo.createdAt.slice(0, 10) +
                (info ? ' · ' + info : '') +
                (repo.isFork ? ' · Fork' : '') +
                (isSaved ? ' · 已收藏' : '') +
                (visited ? ' · 已到访' : '')
              const d = diameter * Math.pow(planetScale(repo), 0.75) * (chosen ? 1.08 : 1)
              return (
                <button
                  key={repo.url}
                  className={
                    'atlas-world atlas-' +
                    theme +
                    (compact ? ' atlas-wrap' : '') +
                    (hideNames ? ' atlas-dot' : '')
                  }
                  aria-label={name}
                  aria-current={chosen ? 'true' : undefined}
                  style={
                    {
                      left: x,
                      top: y,
                      width: labelWidth,
                      '--d': d + 'px',
                      '--angle': (seed % 23) - 11 + 'deg',
                      '--hue': (seed % 21) - 10 + 'deg',
                      '--stagger': -(seed % 3500) + 'ms',
                    } as CSSProperties
                  }
                  onFocus={(e) => {
                    if (
                      e.currentTarget.matches(':focus-visible') &&
                      (x + view.x < dx * 0.2 ||
                        y + view.y < dy * 0.3 ||
                        x + view.x > w - 32 ||
                        y + view.y > h - 50)
                    )
                      setView((v) => ({ ...v, x: w / 2 - x, y: h / 2 - y }))
                  }}
                  onClick={(e) => {
                    if (!e.detail || !drag.current.moved) onChoose(repo)
                  }}
                >
                  <span className="atlas-body">
                    <img className="atlas-orb" draggable={false} alt="" src={src} />
                    {repo.isFork && !universe.snapshot && !src.startsWith('data:') && (
                      <i className="atlas-ring" />
                    )}
                    {isSaved ? (
                      <Heart fill="currentColor" />
                    ) : repo.isFork ? (
                      <GitFork />
                    ) : visited ? (
                      <Check />
                    ) : null}
                  </span>
                  <span className="atlas-name">{repo.name}</span>
                  <span
                    className="atlas-caption"
                    aria-hidden
                    style={{
                      top: y + view.y > h - 136 ? 'auto' : undefined,
                      bottom: y + view.y > h - 136 ? 'calc(100% + 10px)' : undefined,
                      translate: clamp(x + view.x, 105, w - 105) - (x + view.x) + 'px',
                    }}
                  >
                    {repo.name}
                    <small>{repo.createdAt.slice(0, 10)}</small>
                    {info && <small>{info}</small>}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="atlas-bottom">
        <div className="atlas-tools">
          <div className="atlas-years" aria-label="按年份查看">
            {years.map((year) => (
              <button
                key={year}
                aria-pressed={year === visibleYear}
                onClick={() => jump(Math.min(now, Date.parse(year + '-12-31') / day))}
              >
                {year}
              </button>
            ))}
          </div>
          <div className="atlas-zoom">
            <button aria-label="缩小星图" onClick={() => zoomAt(0.8)} disabled={view.zoom <= 0.7}>
              <Minus size={17} />
            </button>
            <button aria-label="重置星图" title="重置星图" onClick={() => setView(home)}>
              <LocateFixed size={17} />
              {Math.round(view.zoom * 100)}%
            </button>
            <button aria-label="放大星图" onClick={() => zoomAt(1.25)} disabled={view.zoom >= 8}>
              <Plus size={17} />
            </button>
          </div>
        </div>
        <div className="atlas-clock">
          <div>
            <small>仓库创建时间</small>
            <strong>{dateText}</strong>
          </div>
          <button
            aria-label="上一个创建日期"
            disabled={previous == null}
            onClick={() => previous != null && jump(previous)}
          >
            <ChevronLeft size={19} />
          </button>
          <input
            aria-label="星图日期"
            aria-valuetext={dateText}
            type="range"
            min={start}
            max={now}
            value={date}
            disabled={start === now}
            onChange={(e) => jump(Number(e.target.value))}
          />
          <button
            aria-label="下一个创建日期"
            disabled={next == null}
            onClick={() => next != null && jump(next)}
          >
            <ChevronRight size={19} />
          </button>
          <button className="atlas-now" onClick={() => jump(now)}>
            回到现在
          </button>
        </div>
      </div>
    </section>
  )
}
