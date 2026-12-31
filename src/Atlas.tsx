import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type PointerEvent,
} from 'react'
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
  Pause,
  Play,
  Plus,
  Star,
  Telescope,
  X,
} from 'lucide-react'
import {
  percent,
  seedOf,
  themeOf,
  planetScale,
  starLight,
  type Repo,
  type Theme,
  type Universe,
} from './model'
import { starState } from './api'
import { miniature } from './portrait'
import { sound } from './sound'
import { GalaxyRenderer, type TrailNode } from './Nebula'
import {
  CRUISE_SPIN_RATE,
  DEFAULT_DIST,
  DEFAULT_ELEV,
  DEFAULT_ROLL,
  HOME_ORBIT,
  MAX_ELEV,
  MIN_ELEV,
  clamp,
  fitGalaxyMetrics,
  placeHome,
  projectGalaxy,
  type GalaxyCamera,
  type GalaxyPoint,
} from './galaxy3d'
import './atlas.css'

type Props = {
  forming: boolean
  closing?: boolean
  origin?: { x: number; y: number }
  universe: Universe
  current: Repo
  onChoose: (repo: Repo, origin?: { x: number; y: number }) => void
  onClose: () => void
  onHome?: () => void
  onList: () => void
  onStars: () => void
  seen: string[]
  stars: string[]
  reduce: boolean
}
type Point = { x: number; y: number }
type View = Point & { zoom: number }
const home: View = { x: 0, y: 0, zoom: 1 }
const portId = 'home'
const day = 86400000
const iso = (t: number) => new Date(t * day).toISOString().slice(0, 10)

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
  const positions = sorted.map((repo, i) => {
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
  const xs = positions.map((p) => p.x)
  const ys = positions.map((p) => p.y)
  const cx = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0
  const cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 0
  const maxR = Math.max(0.8, ...positions.map((p) => Math.hypot(p.x - cx, p.y - cy)))
  const points = positions.map(({ x, y, seed, ...p }) => ({
    ...p,
    seed,
    gx: (x - cx) / maxR,
    gz: (y - cy) / maxR,
    gy: (((seed % 31) - 15) / 15) * 0.052,
  }))
  return { points, maxR }
}

export default function Atlas({
  forming,
  closing = false,
  origin,
  universe,
  current,
  onChoose,
  onClose,
  onHome,
  onList,
  onStars,
  seen,
  stars,
  reduce,
}: Props) {
  const { points, maxR } = useMemo(() => spiral(universe.repos), [universe.repos])
  const hasPort = !!onHome
  const port = useMemo(() => (hasPort ? placeHome(points) : null), [points, hasPort])
  const dates = useMemo(() => [...new Set(points.map((p) => p.date))], [points])
  const years = useMemo(() => [...new Set(dates.map((d) => iso(d).slice(0, 4)))], [dates])
  const now = Math.max(Math.floor(Date.now() / day), dates.at(-1) ?? 0)
  const start = dates[0] ?? now
  const [date, setDate] = useState(now)
  const [playing, setPlaying] = useState(false)
  const [view, setView] = useState(home)
  const [size, setSize] = useState({ w: 1, h: 1, fullW: 1, fullH: 1, offX: 0, offY: 0 })
  const sectionRef = useRef<HTMLElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<GalaxyRenderer | null>(null)
  const close = useRef<HTMLButtonElement>(null)
  const firstButton = useRef<HTMLButtonElement>(null)
  const nowButton = useRef<HTMLButtonElement>(null)
  const selectedYear = useRef<HTMLButtonElement>(null)
  const worldEls = useRef(new Map<string, HTMLButtonElement>()).current
  const hoveredUrl = useRef<string | null>(null)
  const pointers = useRef(new Map<number, Point>()).current
  const drag = useRef({
    moved: false,
    mode: 'orbit' as 'orbit' | 'pan',
    origin: { x: 0, y: 0 },
  })
  const camState = useRef({
    spin: 0,
    spinVel: 0,
    elev: DEFAULT_ELEV,
    targetElev: DEFAULT_ELEV,
    hoverSlow: 1,
    activeDrag: false,
  })

  useEffect(() => {
    if (forming) return
    const prior = document.activeElement
    close.current?.focus({ preventScroll: true })
    return () => {
      if (document.activeElement === document.body && prior instanceof HTMLElement && prior.isConnected) {
        prior.focus({ preventScroll: true })
      }
    }
  }, [forming])

  useLayoutEffect(() => {
    const measure = () => {
      const f = box.current
      const s = sectionRef.current
      if (!f || !s) return
      // Use layout metrics (offsetWidth/Height/Left/Top), NOT getBoundingClientRect(),
      // so CSS enter/exit scale() animations never skew canvas-vs-DOM planet alignment.
      const next = {
        w: f.offsetWidth,
        h: f.offsetHeight,
        fullW: s.offsetWidth,
        fullH: s.offsetHeight,
        offX: f.offsetLeft,
        offY: f.offsetTop,
      }
      setSize((prev) =>
        prev.w === next.w &&
        prev.h === next.h &&
        prev.fullW === next.fullW &&
        prev.fullH === next.fullH &&
        prev.offX === next.offX &&
        prev.offY === next.offY
          ? prev
          : next,
      )
      setView(home)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(box.current!)
    observer.observe(sectionRef.current!)
    measure()
    return () => observer.disconnect()
  }, [])

  const { w, h, fullW, fullH, offX, offY } = size
  const loginSeed = useMemo(() => seedOf(universe.login), [universe.login])
  // Freeze displayed highlight URL while closing so clicking a planet never hops its elevation/size mid-fade.
  const stableUrlRef = useRef(current.url)
  if (!closing) stableUrlRef.current = current.url
  const displayUrl = stableUrlRef.current

  const { planets, trailNodes } = useMemo(() => {
    const planets = points
      .filter((p) => p.date <= date)
      .map((p) => {
        const gy = p.gy + (p.repo.url === displayUrl ? 0.026 : 0)
        const scale = Math.pow(planetScale(p.repo), 0.72) * (p.repo.url === displayUrl ? 1.1 : 1)
        return { ...p, gy, scale }
      })
    const trailNodes: TrailNode[] = planets.map((p) => [p.gx, p.gy, p.gz] as const)
    return { planets, trailNodes }
  }, [points, date, displayUrl])

  const extent = hasPort ? HOME_ORBIT : 1
  const metrics = useMemo(() => fitGalaxyMetrics(w, h, DEFAULT_ELEV, extent), [w, h, extent])
  const unit = (metrics.radius * view.zoom) / (maxR + 0.25)
  const diameter = clamp(unit * 0.48, 12, 62)
  const portWidth = clamp(diameter * 1.8, 46, Math.min(94, w / 5, h * 0.32))
  const labelWidth = clamp(unit * 0.98, 58, 162)
  const compact = labelWidth < 94 && unit > 64
  const hideNames = unit < 50
  // The first layout pass only measures the field. Don't build every button at 1 × 1.
  const visiblePlanets = w > 1 && h > 1 ? planets : []

  // Keep latest render parameters in a ref so the 60fps loop never tears down on zoom/pan.
  const liveRef = useRef({
    diameter,
    port,
    portWidth,
    extent,
    w,
    h,
    fullW,
    fullH,
    offX,
    offY,
    metrics,
    view,
    planets,
    trailNodes,
    loginSeed,
    currentUrl: displayUrl,
    reduce,
    forming,
  })
  liveRef.current = {
    diameter,
    port,
    portWidth,
    extent,
    w,
    h,
    fullW,
    fullH,
    offX,
    offY,
    metrics,
    view,
    planets,
    trailNodes,
    loginSeed,
    currentUrl: displayUrl,
    reduce,
    forming,
  }

  const buildCam = useCallback((): GalaxyCamera => {
    const { w: cw, h: ch, metrics: m, view: v, extent } = liveRef.current
    const cs = camState.current
    // Keep base scale stable near default/edge-on tilt, and gently fit inside viewport when tilted toward top-down.
    const elevFit = cs.elev > DEFAULT_ELEV ? fitGalaxyMetrics(cw, ch, cs.elev, extent) : m
    const radius = Math.min(m.radius, elevFit.radius) * v.zoom
    const cyBase = cs.elev > DEFAULT_ELEV ? elevFit.cy : m.cy
    return {
      spin: cs.spin,
      elev: cs.elev,
      roll: DEFAULT_ROLL,
      dist: DEFAULT_DIST,
      cx: m.cx + v.x,
      cy: cyBase + v.y,
      radius,
    }
  }, [])

  const paintFrame = useCallback(
    (nowMs: number, dt: number) => {
      const {
        w: cw,
        h: ch,
        fullW: fw,
        fullH: fh,
        offX: ox,
        offY: oy,
        planets: list,
        port,
        portWidth,
        trailNodes: trail,
        loginSeed: seed,
        currentUrl,
        reduce: still,
      } = liveRef.current
      if (cw < 4 || ch < 4 || fw < 4 || fh < 4) return
      const cs = camState.current

      if (dt > 0) {
        const paused = hoveredUrl.current !== null || cs.activeDrag
        const targetSlow = paused ? 0 : 1
        cs.hoverSlow += (targetSlow - cs.hoverSlow) * Math.min(1, dt * 8)

        if (!cs.activeDrag) {
          if (!still) {
            const rate = liveRef.current.forming ? CRUISE_SPIN_RATE * 2.4 : CRUISE_SPIN_RATE
            cs.spin += (rate * cs.hoverSlow + cs.spinVel) * dt
          } else if (Math.abs(cs.spinVel) > 0.0005) {
            cs.spin += cs.spinVel * dt
          }
          cs.spinVel *= Math.exp(-dt * 4.2)
          if (Math.abs(cs.spinVel) < 0.0002) cs.spinVel = 0
        }
        cs.elev += (cs.targetElev - cs.elev) * Math.min(1, dt * 10)
      }

      const cam = buildCam()
      const canvas = canvasRef.current
      if (canvas) {
        if (!rendererRef.current) rendererRef.current = new GalaxyRenderer(canvas)
        rendererRef.current.resize(fw, fh, seed)
        // Offset full-bleed canvas origin by field offset so nebula, 3D trail, and planets align to 0px.
        const canvasCam: GalaxyCamera = { ...cam, cx: cam.cx + ox, cy: cam.cy + oy }
        rendererRef.current.draw(canvasCam, seed, trail, still ? 0 : nowMs * 0.001)
      }

      const drawNode = (p: GalaxyPoint, id: string, size: number, halo: 'home' | Theme) => {
        const el = worldEls.get(id)
        if (!el) return
        const pr = projectGalaxy(p.gx, p.gy, p.gz, cam, 1)
        const pScale = clamp(pr.persp, 0.68, 1.38)
        const isHovered = hoveredUrl.current === id
        const isChosen = id === currentUrl
        rendererRef.current?.drawHalo(pr.x + ox, pr.y + oy, size * pScale, isChosen ? 'current' : halo)

        el.style.transform =
          'translate3d(' +
          pr.x.toFixed(2) +
          'px,' +
          pr.y.toFixed(2) +
          'px,0) translate(-50%,-50%) scale(' +
          pScale.toFixed(4) +
          ')'
        // Depth occupies 200–800. Keep the selected label readable below the hovered tooltip.
        el.style.zIndex = isHovered ? '900' : isChosen ? '850' : String(Math.round(500 + pr.depth * 300))
        el.style.opacity =
          isHovered || isChosen ? '1' : clamp(0.74 + (pr.depth + 1) * 0.15, 0.72, 1).toFixed(3)

        // Keep the port label outside the spiral, unless the edge would clip it.
        const margin = (portWidth * 0.3 + 23) * pScale
        const above =
          id === portId
            ? pr.y >= margin && (pr.y < cam.cy || pr.y > ch - margin)
            : pr.y > Math.max(ch / 2, ch - 132)
        const flipUp = above ? '1' : '0'
        if (el.dataset.flip !== flipUp) el.dataset.flip = flipUp
        const edge = pr.x < 112 ? 'l' : pr.x > cw - 112 ? 'r' : ''
        if (el.dataset.edge !== edge) el.dataset.edge = edge
      }
      for (const p of list) drawNode(p, p.repo.url, liveRef.current.diameter * p.scale, p.theme)
      if (port) drawNode(port, portId, portWidth, 'home')
    },
    [buildCam, worldEls],
  )

  // Synchronously position all planets on layout/data changes so frame 0 never flashes at (0,0).
  useLayoutEffect(() => {
    if (closing) return
    if (hoveredUrl.current && !worldEls.has(hoveredUrl.current)) hoveredUrl.current = null
    paintFrame(performance.now(), 0)
  }, [
    paintFrame,
    closing,
    w,
    h,
    fullW,
    fullH,
    offX,
    offY,
    view,
    planets,
    port,
    loginSeed,
    displayUrl,
    reduce,
    forming,
    worldEls,
  ])

  // Layout has already drawn the first frame. Let it reach the screen before rotating.
  useEffect(() => {
    if (closing || reduce) return
    let raf = 0
    let last: number | undefined
    const step = (nowMs: number) => {
      if (last !== undefined) paintFrame(nowMs, clamp((nowMs - last) * 0.001, 0, 0.05))
      last = nowMs
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [closing, reduce, paintFrame])

  const previous = dates.filter((d) => d < date).at(-1),
    next = dates.find((d) => d > date)
  const resetCamera = () => {
    setView(home)
    camState.current.spin = 0
    camState.current.targetElev = DEFAULT_ELEV
    camState.current.spinVel = 0
    if (reduce) {
      camState.current.elev = DEFAULT_ELEV
      paintFrame(performance.now(), 0)
    }
  }
  const jump = (d: number) => {
    setPlaying(false)
    setDate(d)
    setView(home)
  }
  const togglePlay = () => {
    if (dates.length < 2) return
    if (playing) {
      setPlaying(false)
      return
    }
    if (date >= dates[dates.length - 1]) setDate(dates[0])
    setPlaying(true)
  }
  useEffect(() => {
    if (!playing || forming) return
    const stepMs = clamp(Math.round(7200 / Math.max(4, dates.length)), 180, 620)
    const id = window.setInterval(() => {
      setDate((cur) => {
        const nextDate = dates.find((d) => d > cur)
        if (nextDate == null) {
          setPlaying(false)
          return now
        }
        sound.playStarBorn()
        return nextDate
      })
    }, stepMs)
    return () => window.clearInterval(id)
  }, [playing, forming, dates, now])
  const bounded = (v: View) => ({
    zoom: v.zoom,
    x: clamp(v.x, (-w * v.zoom) / 2, (w * v.zoom) / 2),
    y: clamp(v.y, (-h * v.zoom) / 2, (h * v.zoom) / 2),
  })
  const zoomAt = (factor: number, x = w / 2, y = h / 2) =>
    setView((old) => {
      const zoom = clamp(old.zoom * factor, 0.65, 7),
        ratio = zoom / old.zoom
      return bounded({
        zoom,
        x: old.x * ratio + (x - metrics.cx) * (1 - ratio),
        y: old.y * ratio + (y - metrics.cy) * (1 - ratio),
      })
    })

  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return
    const p = { x: e.clientX, y: e.clientY }
    if (!pointers.size) {
      const panMode = e.button !== 0 || e.shiftKey
      drag.current = { origin: p, moved: false, mode: panMode ? 'pan' : 'orbit' }
    } else {
      drag.current.moved = true
    }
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
      const dx = x - old.x
      const dy = y - old.y
      if (drag.current.mode === 'pan') {
        setView((v) => bounded({ ...v, x: v.x + dx, y: v.y + dy }))
      } else {
        const cs = camState.current
        cs.activeDrag = true
        const dSpin = dx * 0.0046
        cs.spin += dSpin
        cs.spinVel = reduce ? 0 : clamp(dSpin * 28, -2.2, 2.2)
        cs.targetElev = clamp(cs.targetElev + dy * 0.0042, MIN_ELEV, MAX_ELEV)
        cs.elev = cs.targetElev
        if (reduce) paintFrame(performance.now(), 0)
      }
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

  function up(e: PointerEvent<HTMLDivElement>) {
    pointers.delete(e.pointerId)
    if (!pointers.size) {
      camState.current.activeDrag = false
    }
  }

  function nodeControls(id: string, { gx, gy, gz }: GalaxyPoint) {
    const leave = () => {
      if (hoveredUrl.current === id) hoveredUrl.current = null
    }
    return {
      ref(el: HTMLButtonElement | null) {
        if (el) worldEls.set(id, el)
        else worldEls.delete(id)
      },
      onPointerEnter() {
        hoveredUrl.current = id
      },
      onPointerLeave: leave,
      onBlur: leave,
      onFocus(e: FocusEvent<HTMLButtonElement>) {
        hoveredUrl.current = id
        if (!e.currentTarget.matches(':focus-visible')) return
        const pr = projectGalaxy(gx, gy, gz, buildCam(), 1)
        if (pr.x < 32 || pr.y < 32 || pr.x > w - 32 || pr.y > h - 50) {
          setView((v) => bounded({ ...v, x: v.x + (w / 2 - pr.x), y: v.y + (h / 2 - pr.y) }))
        }
      },
    }
  }

  const visibleYear = iso(date).slice(0, 4)
  const dateText = iso(date).replaceAll('-', '.')
  useLayoutEffect(() => {
    if (forming || closing) return
    selectedYear.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [visibleYear, fullW, fullH, forming, closing])

  void origin

  return (
    <section
      ref={sectionRef}
      className={'atlas' + (reduce ? ' atlas-still' : '') + (closing ? ' atlas-closing' : '')}
      inert={forming || closing}
      aria-hidden={forming || closing}
      role="dialog"
      aria-modal="true"
      aria-label="时间星图"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (e.key === 'Tab') {
          const first = firstButton.current
          const last = nowButton.current
          if (e.target === (e.shiftKey ? first : last)) {
            e.preventDefault()
            ;(e.shiftKey ? last : first)?.focus({ preventScroll: true })
          }
          return
        }
        if (e.key === 'Escape') onClose()
        if (e.key === '+' || e.key === '=') zoomAt(1.25)
        if (e.key === '-') zoomAt(0.8)
        if (e.key === '0') resetCamera()
        if (!(e.target instanceof HTMLInputElement) && e.key.startsWith('Arrow')) {
          e.preventDefault()
          const x = Number(e.key === 'ArrowLeft') - Number(e.key === 'ArrowRight')
          const y = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown')
          setView((v) => bounded({ ...v, x: v.x + x * w * 0.13, y: v.y + y * h * 0.13 }))
        }
      }}
    >
      <canvas ref={canvasRef} className="atlas-galaxy" aria-hidden="true" />
      <div className="atlas-top">
        <Orbit size={34} />
        <div className="atlas-title">
          <h2>时间星图</h2>
          <div className="atlas-meta">
            <span className="atlas-owner" title={'@' + universe.login}>
              @{universe.login}
            </span>
            <span>
              · {planets.length} / {points.length} 颗星球
            </span>
            <span className="atlas-guide">· 拖拽旋转 3D 星系</span>
          </div>
        </div>
        <button
          className="atlas-social"
          ref={firstButton}
          onClick={onStars}
          aria-label={onHome ? '我的星座' : '同好航线'}
        >
          <Telescope size={18} />
          <span>{onHome ? '我的星座' : '同好航线'}</span>
        </button>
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
        style={{ transformOrigin: `${fullW / 2 - offX}px ${fullH / 2 - offY}px` }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
        onWheel={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          zoomAt(Math.exp(-clamp(e.deltaY, -100, 100) * 0.002), e.clientX - rect.left, e.clientY - rect.top)
        }}
      >
        <div className="atlas-clip">
          {onHome && port && w > 1 && h > 1 && (
            <button
              {...nodeControls(portId, port)}
              className="atlas-home"
              aria-label="我的基地"
              title="回到我的基地"
              style={{ '--d': portWidth + 'px' } as CSSProperties}
              onClick={(e) => {
                if (!e.detail || !drag.current.moved) onHome()
              }}
            >
              <span className="atlas-body">
                <img draggable={false} alt="" src="./portraits/base.webp" />
              </span>
              <span className="atlas-name">我的基地</span>
            </button>
          )}
          {visiblePlanets.map((point) => {
            const { repo, seed, scale } = point
            const src = miniature(repo, universe.snapshot)
            const info = repo.languages
              .slice(0, 3)
              .map((l) => l.name + (repo.bytes ? ' ' + percent(l.size / repo.bytes) : ''))
              .join(' · ')
            const chosen = displayUrl === repo.url
            const isSaved = stars.includes(repo.url),
              visited = seen.includes(repo.url)
            const { starred, count = repo.stargazerCount } = starState(repo)
            const name =
              repo.name +
              ' · ' +
              repo.createdAt.slice(0, 10) +
              (info ? ' · ' + info : '') +
              (repo.isFork ? ' · Fork' : '') +
              (count == null ? '' : ' · ' + count + ' Star') +
              (starred ? ' · 已 Star' : '') +
              (isSaved ? ' · 已收藏' : '') +
              (visited ? ' · 已到访' : '')
            const d = diameter * scale
            return (
              <button
                key={repo.url}
                {...nodeControls(repo.url, point)}
                className={
                  'atlas-world' +
                  (compact ? ' atlas-wrap' : '') +
                  (hideNames ? ' atlas-dot' : '') +
                  (playing ? ' atlas-born' : '')
                }
                aria-label={name}
                aria-current={chosen ? 'true' : undefined}
                style={
                  {
                    width: hideNames ? Math.max(24, d) : labelWidth,
                    '--d': d + 'px',
                    '--angle': (seed % 23) - 11 + 'deg',
                    '--stagger': -(seed % 3500) + 'ms',
                  } as CSSProperties
                }
                onClick={(e) => {
                  if (!e.detail || !drag.current.moved) {
                    const rect = e.currentTarget.getBoundingClientRect()
                    onChoose(repo, {
                      x: rect.left + rect.width * 0.5,
                      y: rect.top + rect.height * 0.5,
                    })
                  }
                }}
              >
                <span className="atlas-body">
                  <img
                    className="atlas-orb"
                    draggable={false}
                    alt=""
                    src={src}
                    style={
                      count
                        ? { filter: 'drop-shadow(0 0 ' + starLight(count) * 12 + 'px #ffda83bd)' }
                        : undefined
                    }
                  />
                  {starred && <Star className="atlas-star" fill="currentColor" />}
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
                <span className="atlas-caption" aria-hidden>
                  {repo.name}
                  <small>{repo.createdAt.slice(0, 10)}</small>
                  {info && <small>{info}</small>}
                  {count != null && (
                    <small>
                      ★ {count.toLocaleString('zh-CN')}
                      {starred ? ' · 已 Star' : ''}
                    </small>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="atlas-bottom">
        <div className="atlas-tools">
          <div className="atlas-years" role="group" aria-label="按年份查看">
            {years.map((year) => (
              <button
                key={year}
                ref={year === visibleYear ? selectedYear : undefined}
                aria-pressed={year === visibleYear}
                onClick={() => jump(Math.min(now, Date.parse(year + '-12-31') / day))}
              >
                {year}
              </button>
            ))}
          </div>
          <div className="atlas-zoom">
            <button aria-label="缩小星图" onClick={() => zoomAt(0.8)} disabled={view.zoom <= 0.65}>
              <Minus size={17} />
            </button>
            <button aria-label="重置星图" title="重置星图与视角" onClick={resetCamera}>
              <LocateFixed size={17} />
              {Math.round(view.zoom * 100)}%
            </button>
            <button aria-label="放大星图" onClick={() => zoomAt(1.25)} disabled={view.zoom >= 7}>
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
            className={'atlas-play' + (playing ? ' playing' : '')}
            aria-label={playing ? '暂停时间轴回放' : '播放宇宙演化'}
            title={playing ? '暂停演化回放' : '按创建时间自动点亮星球'}
            disabled={dates.length < 2}
            onClick={togglePlay}
          >
            {playing ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}
          </button>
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
          <button className="atlas-now" ref={nowButton} onClick={() => jump(now)}>
            回到现在
          </button>
        </div>
      </div>
    </section>
  )
}
