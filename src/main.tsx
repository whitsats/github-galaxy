import { useState, useEffect, useRef, useMemo, lazy, Suspense, type PointerEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Settings2,
  Map,
  VolumeX,
  Volume2,
  LocateFixed,
  Plus,
  Minus,
  Rocket,
  Mouse,
  Move,
  ArrowLeft,
  BookOpenText,
  Share2,
  X,
  Heart,
  Orbit,
  Check,
  Maximize,
  Minimize,
  RefreshCw,
  Keyboard,
  DoorOpen,
  Compass,
  House,
  GitFork,
  Globe2,
  LogOut,
  SkipForward,
  ArrowUp,
} from 'lucide-react'
import { FLIGHT_MS, layout, clamp, type Phase } from './layout'
import { portrait, miniature, useLiveMiniatures } from './portrait'
import { percent, marks, planetScale, type Universe, type Repo, type Entry } from './model'
import { loadUser, loadPlanet, loggedIn, loginError, logout, signIn, userInfo, worker } from './api'
import Sky, { OuterOrbit } from './Sky'
import type { Motion } from './Stage'
import './style.css'
const Stage = lazy(() => import('./Stage'))

const Atlas = lazy(() => import('./Atlas'))
const Archive = lazy(() => import('./Archive'))
type Dialog = 'atlas' | 'search' | 'chart' | 'settings' | 'login' | 'collection' | 'share' | 'help' | null
const url = new URL(location.href)
const initial = url.searchParams.get('user') || 'whitsats'
const initialPlanet = url.searchParams.get('repo')
const webgl = !!document.createElement('canvas').getContext('webgl2')
function useStored<T>(key: string, fallback: T) {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
    } catch {
      return fallback
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* Keep session only. */
    }
  }, [value])
  return [value, set] as const
}
function github() {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden>
      <path d="M12 .5A11.7 11.7 0 0 0 8.3 23.3c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.7-1.3-1.7-1.1-.7 0-.7 0-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.7.4-1.3.8-1.6-2.6-.3-5.4-1.3-5.4-5.8 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2a11.3 11.3 0 0 1 6 0C17.3 4.9 18.3 5 18.3 5c.7 1.7.2 2.9.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.5-2.8 5.5-5.5 5.8.5.4.9 1.1.9 2.2v3.3c0 .3.2.7.8.6A11.7 11.7 0 0 0 12 .5Z" />
    </svg>
  )
}
function Logo() {
  return (
    <svg aria-hidden viewBox="0 0 62 55" className="logo">
      <defs>
        <radialGradient id="planet" cx=".31" cy=".16" r=".83">
          <stop stopColor="#fff9b1" />
          <stop offset=".56" stopColor="#ffcf57" />
          <stop offset="1" stopColor="#ff8341" />
        </radialGradient>
      </defs>
      <g transform="rotate(-25 30 30)">
        <ellipse cx="29" cy="29" rx="28" ry="8.8" stroke="#ffae35" strokeWidth="4.5" fill="none" />
        <circle cx="29" cy="28" r="18.1" fill="url(#planet)" />
        <path
          d="M2 28 A27 8.8 0 0 0 56 28"
          fill="none"
          stroke="#fff2ac"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <circle cx="23" cy="17" r="2.9" fill="#fffdc3" />
        <circle cx="39" cy="27" r="3" fill="#f98530" opacity=".53" />
      </g>
      <path
        d="M47 1 Q48 8 55 9 Q48 10 47 17 Q46 10 39 9 Q46 8 47 1M58 13l1.3 3.7L63 18l-3.7 1.3L58 23l-1.3-3.7L53 18l3.7-1.3Z"
        fill="#fff2a1"
      />
    </svg>
  )
}
let audio: AudioContext | undefined
function tick(launch = false) {
  try {
    const a = (audio ??= new AudioContext()),
      o = a.createOscillator(),
      gain = a.createGain(),
      now = a.currentTime
    o.type = 'sine'
    o.frequency.setValueAtTime(launch ? 130 : 720, now)
    o.frequency.exponentialRampToValueAtTime(launch ? 870 : 1050, now + (launch ? 0.42 : 0.056))
    gain.gain.setValueAtTime(0.04, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (launch ? 0.55 : 0.145))
    o.connect(gain)
    gain.connect(a.destination)
    o.start(now)
    o.stop(now + 0.62)
  } catch {}
}
function App() {
  useLiveMiniatures()
  const [viewport, resize] = useState([innerWidth, innerHeight])
  const [index, setIndex] = useState(0),
    [zoom, setZoom] = useState(1)
  const [phase, phaseSet] = useState<Phase>('map'),
    [dialog, setDialog] = useState<Dialog>(null)
  const [uni, setUni] = useState<Universe>()
  const [message, tell] = useState(''),
    [fail, setFail] = useState(''),
    [loading, setLoading] = useState(false)
  const [time, setTime] = useState(-1),
    [waiting, setWaiting] = useState(false),
    [planetErr, setPlanetErr] = useState('')
  const [riverEvent, setRiverEvent] = useState<Entry>()
  const [greeting, setGreeting] = useState(0)
  const [ready, setReady] = useState(!webgl)
  const [visitor, setVisitor] = useState<{ login: string; avatar_url: string }>()
  const [lookup, query] = useState(''),
    [filter, filterBy] = useState(''),
    [year, byYear] = useState(''),
    [onlySaved, setOnly] = useState(false)
  const [reduce, setReduce] = useStored(
    'gg-reduced',
    matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [low, setLow] = useStored('gg-low', false)
  const [mute, setMute] = useStored('gg-mute', true)
  const [seen, saveSeen] = useStored<string[]>('gg-seen', [])
  const [stars, saveStars] = useStored<string[]>('gg-star', [])
  const [recent, setRecent] = useStored<string[]>('gg-recent', [])
  const [species, discover] = useStored<string[]>('gg-species', [])
  const [fullscreen, setFull] = useState(!!document.fullscreenElement)
  const input = useRef<Motion>({
    yaw: 0,
    pitch: 0,
    jump: -1000,
    dx: 0,
    dy: 0,
    walk: -500,
    dir: 1,
    keys: new Set(),
    start: 0,
    reset: 0,
  }).current
  const action = useRef<AbortController | null>(null)
  const stage = useMemo(() => layout(viewport[0], viewport[1], zoom), [viewport, zoom])
  const { w, h, bird, mobile } = stage
  const login = uni?.login || initial,
    repos = uni?.repos || [],
    n = repos.length
  const current = repos[index] as Repo | undefined
  const riverTime = riverEvent && current ? current.events.indexOf(riverEvent) : -1
  const repo = current!,
    archived = time >= 0
  const slots = [
    n > 2 ? repos[(index + n - 1) % n] : undefined,
    current,
    n > 1 ? repos[(index + 1) % n] : undefined,
  ]
  const selectedUrl = current?.url
  const marked = stars.includes(selectedUrl || '')
  const open = (name: Dialog) => {
    input.keys.clear()
    if (name) tell('')
    setDialog(name)
    setFail('')
    query('')
    filterBy('')
    byYear('')
    setOnly(false)
  }
  const audioOn = () => {
    setMute(!mute)
    if (mute) tick()
  }
  function phaseTo(value: Phase) {
    phaseSet(value)
    input.start = performance.now()
    input.keys.clear()
    input.dx = input.dy = 0
    input.go = undefined
    input.walk = -1000
    input.jump = -1000
  }
  function reset() {
    setRiverEvent(undefined)
    input.yaw = input.pitch = 0
    input.reset++
    input.go = undefined
    setZoom(1)
  }
  function chart() {
    open('atlas')
  }
  function home() {
    phaseTo('map')
    setTime(-1)
    open(null)
    reset()
  }
  function choose(i: number) {
    if (!n) return
    setIndex((i + n) % n)
    home()
  }
  function launch() {
    if (!current) return
    open(null)
    setTime(-1)
    phaseTo(reduce || !webgl ? 'walk' : 'flight')
    if (!mute) tick(true)
  }
  function visit() {
    if (!current) return
    open(null)
    input.keys.clear()
    setTime(riverTime >= 0 ? riverTime : current.events.length - 1)
  }
  function favorite() {
    if (!selectedUrl) return
    saveStars(marked ? stars.filter((s) => s !== selectedUrl) : [...stars, selectedUrl])
    tell(marked ? '已取消收藏' : '已收藏到星图')
  }
  function close() {
    if (dialog) {
      if (!uni) return
      action.current?.abort()
      setLoading(false)
      open(null)
    } else if (archived) setTime(-1)
    else if (phase !== 'map') home()
  }
  function recenter(u: Universe, i: number) {
    const here = new URL(location.href)
    here.search = ''
    here.hash = ''
    here.searchParams.set('user', u.login)
    if (u.repos[i]) here.searchParams.set('repo', u.repos[i].name)
    return here.href
  }
  async function travel(user: string, planet?: string | null, refresh = false) {
    const ctrl = new AbortController()
    action.current?.abort()
    action.current = ctrl
    setLoading(true)
    setFail('')
    try {
      const result = await loadUser(user.trim().replace(/^@/, ''), ctrl.signal, refresh)
      if (!result.repos.length) throw Error('这个用户还没有公开仓库。')
      if (ctrl.signal.aborted) return
      const next = Math.max(
        0,
        result.repos.findIndex((r) => r.name === planet),
      )
      setUni(result)
      setIndex(next)
      home()
      setRecent((prev) => [result.login, ...prev.filter((it) => it !== result.login)].slice(0, 6))
      if (!refresh) setGreeting((v) => v + 1)
      if (result.partial) tell('只加载了部分公开仓库，请稍后刷新')
      else if (refresh) tell('星图已更新')
      else if (planet && next === 0 && result.repos[0].name !== planet) tell('未找到指定仓库，已回到星图')
    } catch (e) {
      if (ctrl.signal.aborted) return
      const msg =
        e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
          ? e.message
          : '连接 GitHub 失败，请检查网络后重试。'
      setFail(msg)
      setDialog('search')
    } finally {
      if (!loggedIn()) setVisitor(undefined)
      if (!ctrl.signal.aborted) setLoading(false)
    }
  }
  useEffect(() => {
    if (loginError) tell('GitHub 登录未完成，可以继续以游客身份探索。')
    if (loggedIn() && worker) {
      userInfo()
        .then((me) => {
          setVisitor(me)
          travel(url.searchParams.get('user') || me.login, initialPlanet)
        })
        .catch(() => {
          logout()
          tell('登录未完成，已进入游客模式')
          travel(initial, initialPlanet)
        })
    } else travel(initial, initialPlanet)
    const size = () => resize([innerWidth, innerHeight]),
      full = () => setFull(!!document.fullscreenElement),
      blur = () => input.keys.clear()
    addEventListener('resize', size)
    document.addEventListener('fullscreenchange', full)
    addEventListener('blur', blur)
    return () => {
      removeEventListener('resize', size)
      document.removeEventListener('fullscreenchange', full)
      removeEventListener('blur', blur)
    }
  }, [])
  useEffect(() => {
    if (uni && current && ready) history.replaceState(null, '', recenter(uni, index))
  }, [selectedUrl, ready])
  useEffect(() => {
    if (!current) return
    const ctrl = new AbortController(),
      detail = archived
    setPlanetErr('')
    setWaiting(detail && !current.history)
    const timer = setTimeout(
      () => {
        loadPlanet(login, current, detail, ctrl.signal)
          .then((next) => {
            if (ctrl.signal.aborted || next === current) return
            setUni((u) => (u ? { ...u, repos: u.repos.map((r) => (r.url === next.url ? next : r)) } : u))
            if (archived) setTime(next.events.length - 1)
            if (detail && !next.history) setPlanetErr('只获取到部分公开事件')
          })
          .catch(() => {
            if (!loggedIn()) setVisitor(undefined)
            if (!ctrl.signal.aborted) setPlanetErr('部分数据暂时无法获取')
          })
          .finally(() => {
            if (!ctrl.signal.aborted) setWaiting(false)
          })
      },
      detail || phase !== 'map' ? 0 : 480,
    )
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [selectedUrl, archived, uni?.fetched])
  useEffect(() => {
    if (phase === 'flight') {
      const remaining = Math.max(0, input.start + FLIGHT_MS - performance.now())
      const id = setTimeout(() => phaseTo('walk'), reduce ? 0 : remaining)
      return () => clearTimeout(id)
    }
  }, [phase, input, reduce])
  useEffect(() => {
    if (current && phase === 'walk') {
      saveSeen((prev) => [...new Set([...prev, current.url])])
      discover((prev) => [...new Set([...prev, ...current.languages.map((l) => l.name)])])
    }
  }, [phase, selectedUrl, current?.languages])
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => tell(''), 3300)
      return () => clearTimeout(id)
    }
  }, [message])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        return
      }
      if (dialog || archived || e.target instanceof HTMLInputElement) return
      const k = e.key.toLowerCase()
      if (phase === 'walk') {
        if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 's', 'w', 'd', ' '].includes(k)) {
          e.preventDefault()
          input.keys.add(k)
          if (k === ' ' && !e.repeat) input.jump = performance.now()
        }
        if (k === 'e') visit()
        return
      }
      if (phase !== 'map') return
      if (k === 'arrowleft') choose(index - 1)
      if (k === 'arrowright') choose(index + 1)
      if (k === 'enter' && e.target === document.body) launch()
      if (k === '/') {
        e.preventDefault()
        open('search')
      }
    }
    const up = (e: KeyboardEvent) => input.keys.delete(e.key.toLowerCase())
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
    }
  })
  const drag = useRef({ id: -1, x: 0, y: 0, dist: 0, init: 0, space: false })
  function handleDown(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || dialog || archived || phase === 'flight') return
    if ((e.target as Element).closest('button:not(.hit),input,a')) return
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      dist: 0,
      init: e.clientX,
      space: !(e.target as Element).closest('.hit'),
    }
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }
  function handleMove(e: PointerEvent<HTMLElement>) {
    const d = drag.current
    if (d.id !== e.pointerId) return
    const x = e.clientX - d.x,
      y = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    d.dist += Math.abs(x) + Math.abs(y)
    if (phase === 'walk') {
      input.dx += x
      input.dy += y
    } else if (phase === 'map' && !d.space) {
      input.yaw += x * 0.007
      input.pitch += y * 0.007
    }
  }
  function handleEnd(e: PointerEvent<HTMLElement>) {
    const d = drag.current
    if (e.pointerId === d.id && d.space && phase === 'map' && Math.abs(d.x - d.init) > 70)
      choose(index + (d.x < d.init ? 1 : -1))
    d.id = -1
  }
  const adjust = (d: number) => {
    if (zoom <= 0.75 && d < 0) {
      setZoom(1)
      chart()
    } else setZoom((z) => clamp(z + d, 0.72, 1.22))
  }
  const btn = (label: string, icon: React.ReactNode, onClick: () => void, cls = '') => (
    <button type="button" className={'circle ' + cls} title={label} aria-label={label} onClick={onClick}>
      {icon}
    </button>
  )
  const speech = phase === 'map' && !archived
  // Show the real universe as it is being built. The orbit is usable the
  // instant its first world arrives, without an extra intro timer.
  const forming = !!uni && !ready && !dialog && !reduce && !low && n <= 120 && speech
  const shown = repos.filter(
    (r) =>
      (!year || r.createdAt.startsWith(year)) &&
      (!onlySaved || stars.includes(r.url)) &&
      [r.name, r.description, ...r.languages.map((l) => l.name)]
        .join(' ')
        .toLowerCase()
        .includes(filter.toLowerCase()),
  )
  const titles = {
    atlas: '时间星图',
    search: '探索其他宇宙',
    chart: '仓库星图',
    settings: '旅行设置',
    login: 'GitHub 登录',
    collection: '语言图鉴',
    share: '分享这颗星球',
    help: '旅行手册',
  }
  return (
    <main
      className={
        (webgl ? '' : 'flatMode ') +
        (dialog === 'atlas' ? 'atlasShown ' : '') +
        (forming ? 'forming ' : '') +
        (reduce ? 'reduced ' : '') +
        phase +
        (archived ? ' archived' : '') +
        (ready ? ' ready' : '')
      }
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleEnd}
      onPointerCancel={() => (drag.current.id = -1)}
      onWheel={(e) => {
        if (speech && !dialog) adjust(e.deltaY < 0 ? 0.06 : -0.06)
      }}
      onClickCapture={(e) => {
        if (!mute && (e.target as Element).closest('button')) tick()
      }}
    >
      <Sky ui={stage} show={speech && n > 1 && dialog !== 'atlas'} />
      {speech && uni && zoom < 1 && n > 3 && !mobile && w >= 900 && h >= 620 && (
        <OuterOrbit universe={uni} choose={choose} index={index} zoom={zoom} />
      )}
      {uni && webgl && (
        <Suspense fallback={null}>
          <Stage
            ui={stage}
            snapshot={uni.snapshot}
            greeting={ready ? greeting : 0}
            paused={dialog === 'atlas'}
            repos={slots}
            phase={phase}
            avatar={uni.avatarUrl}
            visitor={visitor?.avatar_url}
            input={input}
            reduce={reduce}
            low={low}
            time={time}
            riverTime={riverTime}
            onReady={() => setReady(true)}
          />
        </Suspense>
      )}
      {(!uni || !ready) && !dialog && (
        <div className="loader">
          <img src="./bird.png" />
          <strong>正在寻找 {login} 的星系…</strong>
        </div>
      )}
      {current && (
        <>
          {!archived && phase !== 'flight' && (
            <header>
              <div className="header-group">
                <button className="brand" aria-label="回到星图首页" onClick={() => choose(0)}>
                  <Logo />
                  <span>小小代码宇宙</span>
                </button>
                <button
                  className="owner glass"
                  onClick={() => open('search')}
                  title="输入任意 GitHub 用户名"
                  aria-label="切换 GitHub 宇宙"
                >
                  <img
                    src={uni?.avatarUrl}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.src = './bird.png'
                    }}
                  />
                  <strong>{login}</strong>
                  <ChevronDown size={16} />
                </button>
              </div>
              <nav>
                {btn(mute ? '开启声音' : '关闭声音', mute ? <VolumeX /> : <Volume2 />, audioOn, 'sound')}
                {btn('旅行设置', <Settings2 />, () => open('settings'))}
              </nav>
            </header>
          )}
          {speech && (
            <>
              {!reduce && (
                <div
                  className="intro-gate"
                  key={greeting}
                  style={{ left: bird.x, top: bird.y - (mobile ? 59 : 0), width: bird.r * 2.5 }}
                />
              )}
              {slots.map((r, i) => {
                if (!r) return null
                const { x, y, r: sz } = stage.slots[i],
                  rad = sz * planetScale(r),
                  main = i === 1
                const center = () => (main ? launch() : choose(index + i - 1))
                return (
                  <div
                    key={r.url}
                    className={'world-ui ' + (main ? 'focus' : 'neighbor')}
                    style={{ left: x, top: y }}
                  >
                    {!webgl && (
                      <img
                        alt=""
                        src={miniature(r, uni?.snapshot)}
                        className="flat"
                        style={{ width: rad * 2.79 }}
                      />
                    )}
                    <button
                      className="hit"
                      style={{ width: rad * 2.37, height: rad * 2.53 }}
                      aria-label={(main ? '着陆探索 ' : '选择 ') + r.name}
                      onClick={(e) => {
                        if (!e.detail || drag.current.dist < 6) center()
                      }}
                    />
                    <div className="tag" style={{ top: rad * 1.15 + (mobile ? 5 : 13) }}>
                      <button className="planet-name" onClick={center} title={r.name}>
                        {r.isFork && <GitFork size={17} />}
                        <strong>{r.name}</strong>
                      </button>
                      <div className="languages">
                        {r.languages.length ? (
                          r.languages.slice(0, mobile && !main ? 1 : main ? 3 : 2).map((l) => (
                            <span
                              key={l.name}
                              title={r.bytes ? l.name + ' ' + percent(l.size / r.bytes) : l.name}
                            >
                              <i style={{ background: l.color }} />
                              {l.name}
                            </span>
                          ))
                        ) : (
                          <span>{r.isEmpty ? '空仓库' : '未标注语言'}</span>
                        )}
                      </div>
                      {main && (
                        <button className="gold launch" onClick={launch}>
                          <Rocket size={21} strokeWidth={2.5} />
                          着陆探索
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
              {n > 1 && (
                <>
                  {btn('上一颗星球', <ChevronLeft />, () => choose(index - 1), 'prev')}
                  {btn('下一颗星球', <ChevronRight />, () => choose(index + 1), 'next')}
                </>
              )}
              {webgl && (
                <div className="toolbox">
                  {btn('放大', <Plus />, () => adjust(0.1))}
                  {btn(zoom <= 0.75 ? '展开时间星图' : '缩小', <Minus />, () => adjust(-0.1))}
                  {btn('重置视角', <LocateFixed />, reset)}
                </div>
              )}
              <section className="welcome" style={{ left: bird.x + bird.r * 0.81, top: bird.y }}>
                <button className="chat" onClick={() => open('search')}>
                  <b>
                    欢迎来到 <em>{login}</em> 的宇宙！
                  </b>
                  <span>
                    {repos.filter((o) => !o.isFork).length} 颗星球
                    {repos.some((o) => o.isFork)
                      ? '、' + repos.filter((o) => o.isFork).length + ' 颗卫星'
                      : ''}
                    ，出发吧！
                  </span>
                </button>
              </section>
              <button
                aria-label="小鸟的旅行手册"
                onClick={() => open('help')}
                className="bird-button"
                style={{ width: bird.r * 1.6, height: bird.r * 2.1, left: bird.x, top: bird.y }}
              >
                <img key={greeting} src="./bird.png" alt="W 帽小鸟" />
              </button>
              <div className="dock">
                <button onClick={chart}>
                  <Map />
                  <span>星图</span>
                </button>
                <button onClick={() => open('collection')}>
                  <BookOpen />
                  <span>图鉴</span>
                </button>
                <button onClick={() => open('search')}>
                  <Search />
                  <span>探索宇宙</span>
                </button>
              </div>
              {webgl && zoom <= 1.1 && (
                <button className="hint" onClick={() => open('help')}>
                  <Move size={15} />
                  拖动旋转
                  <span />
                  <Mouse size={16} />
                  滚轮缩放
                </button>
              )}
            </>
          )}
          {phase === 'flight' && !archived && (
            <div className="going">
              正在飞往 {repo.name}
              <button onClick={() => phaseTo('walk')}>
                跳过 <SkipForward size={15} />
              </button>
            </div>
          )}
          {!webgl && (phase === 'walk' || archived) && (
            <img className="flat-land" alt="" src={miniature(repo, uni?.snapshot)} />
          )}
          {phase === 'walk' && !archived && (
            <>
              <div className="groundTop">
                <button className="glass pill" onClick={home}>
                  <ArrowLeft size={18} />
                  返回星图
                </button>
                <div>
                  <b>{repo.name}</b>
                  {riverEvent && riverTime >= 0 ? (
                    <button className="river-return" onClick={() => setRiverEvent(undefined)}>
                      回看 #{riverEvent.url.split('/').pop()} · {riverEvent.state} <X size={13} />
                    </button>
                  ) : (
                    <small>{repo.description || 'GitHub 公开仓库'}</small>
                  )}
                </div>
              </div>
              {webgl && (
                <button id="archivePin" className="landmark" onClick={visit}>
                  <House size={16} />
                  档案馆
                </button>
              )}
              {webgl && repo.languages.length > 0 && (
                <div className="locate">
                  {repo.languages.slice(0, 8).map((l, i) => (
                    <button
                      key={l.name}
                      onClick={() => {
                        input.go = i
                        tell(l.name + ' · ' + (marks[l.name]?.[2] || '星尘'))
                      }}
                      title={'寻找 ' + l.name}
                    >
                      <img src={portrait(l.name)} alt="" />
                      {l.name}
                      {!!repo.bytes && repo.languages.length > 1 && (
                        <small aria-hidden>{percent(l.size / repo.bytes)}</small>
                      )}
                    </button>
                  ))}
                </div>
              )}
              <div className="groundnav">
                {btn(marked ? '取消收藏' : '收藏', <Heart fill={marked ? '#ff948d' : 'none'} />, favorite)}
                <button className="gold" onClick={visit}>
                  <BookOpenText size={20} />
                  进入档案馆
                </button>
                {btn('分享', <Share2 />, () => open('share'))}
                {btn('语言图鉴', <BookOpen />, () => open('collection'))}
                {webgl && btn('回到停机坪', <LocateFixed />, reset)}
              </div>
              <div className="walktips">
                {!webgl
                  ? '当前设备使用静态星球预览'
                  : mobile
                    ? '拖动地表漫游'
                    : 'W A S D 漫游　 空格跳跃　 E 查看档案'}
                {webgl && (
                  <button onClick={() => (input.jump = performance.now())}>
                    <ArrowUp size={16} />
                    跳跃
                  </button>
                )}
              </div>
              <button className="end" onClick={() => phaseTo('bye')}>
                <DoorOpen size={17} />
                结束旅程
              </button>
            </>
          )}
          {phase === 'bye' && (
            <div className="goodbye">
              <img className="returnbird" src="./bird.png" alt="" />
              <h1>下次再见，旅行者！</h1>
              <p>
                你在 {login} 的宇宙里到访了 {repos.filter((r) => seen.includes(r.url)).length} 颗星球。
              </p>
              <button className="gold" onClick={home}>
                <Orbit />
                回到星图
              </button>
              <button className="pill glass" onClick={() => open('search')}>
                <Search size={19} />
                探索其他宇宙
              </button>
            </div>
          )}
          {archived && (
            <Suspense fallback={<div className="loader">正在打开档案馆…</div>}>
              <Archive
                repo={repo}
                login={login}
                time={time}
                setTime={setTime}
                onClose={() => setTime(-1)}
                onVisitGate={
                  webgl
                    ? (gate) => {
                        setRiverEvent(repo.events[time])
                        input.go = { gate }
                        setTime(-1)
                      }
                    : undefined
                }
                onTravel={travel}
                onExpand={(next, selected) => {
                  setUni((u) =>
                    u ? { ...u, repos: u.repos.map((r) => (r.url === next.url ? next : r)) } : u,
                  )
                  setTime(selected)
                }}
                loading={waiting}
              />
            </Suspense>
          )}
          {planetErr && <div className="status">{planetErr}</div>}
        </>
      )}
      {(dialog === 'atlas' || forming) && uni && current && (
        <Suspense fallback={forming ? null : <div className="loader">正在展开星图…</div>}>
          <Atlas
            forming={forming}
            universe={uni}
            current={repo}
            onChoose={(r) => choose(repos.indexOf(r))}
            onClose={close}
            onList={() => open('chart')}
            seen={seen}
            stars={stars}
            reduce={reduce}
          />
        </Suspense>
      )}
      {dialog && dialog !== 'atlas' && (
        <div
          className="shade"
          onClick={(e) => {
            if (e.target === e.currentTarget && !loading && current) close()
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={titles[dialog]}
            className={'modal panel-' + dialog}
          >
            <div className="modalhead">
              <h2>{titles[dialog]}</h2>
              {current && btn('关闭', <X />, close)}
            </div>
            {dialog === 'search' && (
              <>
                <p>输入任意 GitHub 用户名，去看看 TA 的公开作品。</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (lookup.trim()) travel(lookup)
                  }}
                >
                  <label className="input">
                    {github()}
                    <input
                      aria-label="GitHub 用户名"
                      placeholder="GitHub 用户名"
                      value={lookup}
                      onChange={(e) => query(e.target.value)}
                      autoFocus
                      maxLength={48}
                    />
                  </label>
                  <button className="gold" disabled={loading || !lookup.trim()}>
                    {loading ? '正在寻找…' : '出发'}
                    <Rocket size={18} />
                  </button>
                </form>
                {fail && <p className="error">{fail}</p>}
                <h3>最近访问</h3>
                <div className="chips">
                  {[...new Set([...recent, 'whitsats'])].map((name) => (
                    <button key={name} disabled={loading} onClick={() => travel(name)}>
                      <Globe2 size={16} />
                      {name}
                    </button>
                  ))}
                </div>
                {current && (
                  <button
                    className="refresh"
                    disabled={loading}
                    onClick={() => travel(login, repo.name, true)}
                  >
                    <RefreshCw size={15} />
                    {uni?.snapshot
                      ? '正在展示 whitsats 公开快照，点击获取最新数据'
                      : '刷新当前宇宙的公开数据'}
                  </button>
                )}
              </>
            )}
            {dialog === 'chart' && (
              <>
                <div className="charttools">
                  <label className="input">
                    <Search size={19} />
                    <input
                      autoFocus
                      aria-label="查找仓库"
                      value={filter}
                      placeholder="查找仓库或语言"
                      onChange={(e) => filterBy(e.target.value)}
                    />
                  </label>
                  <select aria-label="按年份筛选" value={year} onChange={(e) => byYear(e.target.value)}>
                    <option value="">全部年份</option>
                    {[...new Set(repos.map((r) => r.createdAt.slice(0, 4)))]
                      .sort()
                      .reverse()
                      .map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                  </select>
                  {btn('只看收藏', <Heart fill={onlySaved ? '#ffb39e' : 'none'} />, () =>
                    setOnly(!onlySaved),
                  )}
                </div>
                <p>
                  {login} 的星系 · {shown.length} 个公开仓库
                </p>
                <div className="repolist">
                  {shown.map((r) => (
                    <button key={r.url} onClick={() => choose(repos.indexOf(r))}>
                      <span className="globe">
                        <img alt="" loading="lazy" src={miniature(r, uni?.snapshot)} />
                        {r.isFork && <GitFork size={15} />}
                      </span>
                      <span>
                        <strong>{r.name}</strong>
                        <small>
                          {r.createdAt.slice(0, 10)}　{r.languages[0]?.name || '未标注'}
                          {r.isFork ? ' · 卫星' : ''}
                          {r.isArchived ? ' · 已归档' : ''}
                        </small>
                      </span>
                      {stars.includes(r.url) && <Heart size={15} fill="#ffb39e" />}
                      {seen.includes(r.url) && <Check size={17} />}
                      <ChevronRight size={17} />
                    </button>
                  ))}
                  {!shown.length && <p>没有符合条件的星球。</p>}
                </div>
              </>
            )}
            {dialog === 'collection' && (
              <>
                <p>已遇见 {species.length} 种伙伴。选择一位伙伴，去它所在的星球看看。</p>
                <div className="species">
                  {[
                    ...new Set([
                      ...species,
                      ...repos.flatMap((r) => r.languages.map((l) => l.name)),
                      ...Object.keys(marks),
                    ]),
                  ].map((name) => {
                    const local = repo.languages.findIndex((l) => l.name === name),
                      world =
                        local >= 0 ? repo : repos.find((r) => r.languages.some((l) => l.name === name))
                    return (
                      <button
                        key={name}
                        disabled={!world}
                        className={species.includes(name) ? 'found' : ''}
                        onClick={() => {
                          if (webgl && phase === 'walk' && local >= 0 && local < 8) {
                            open(null)
                            input.go = local
                          } else if (world) choose(repos.indexOf(world))
                        }}
                      >
                        <img src={portrait(name)} alt="" />
                        <strong>{name}</strong>
                        <small>
                          {species.includes(name)
                            ? marks[name]?.[2] || '星尘'
                            : world
                              ? '等待发现'
                              : '本星系未发现'}
                        </small>
                      </button>
                    )
                  })}
                </div>
              </>
            )}
            {dialog === 'settings' && (
              <>
                {(
                  [
                    ['互动音效', !mute, audioOn],
                    ['减少动态效果', reduce, () => setReduce(!reduce)],
                    ['轻量画质', low, () => setLow(!low)],
                  ] as const
                ).map(([text, on, toggle]) => (
                  <button className="setting" role="switch" aria-checked={on} key={text} onClick={toggle}>
                    {text}
                    <i />
                  </button>
                ))}
                {document.fullscreenEnabled && (
                  <button
                    className="setting"
                    onClick={() =>
                      fullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen()
                    }
                  >
                    {fullscreen ? '退出全屏' : '进入全屏'}
                    {fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
                  </button>
                )}
                <button className="setting" onClick={() => open('help')}>
                  旅行手册
                  <Keyboard size={20} />
                </button>
                {worker && (
                  <button className="setting" onClick={() => open('login')}>
                    {visitor ? '@' + visitor.login : 'GitHub 登录（可选）'}
                    {github()}
                  </button>
                )}
                <button
                  className="setting"
                  onClick={() => {
                    open(null)
                    setTime(-1)
                    phaseTo('bye')
                  }}
                >
                  结束旅程
                  <DoorOpen size={19} />
                </button>
              </>
            )}
            {worker && dialog === 'login' && (
              <>
                {visitor ? (
                  <>
                    <p>你的旅行者身份是 @{visitor.login}</p>
                    <button
                      className="pill glass"
                      onClick={() => {
                        logout()
                        setVisitor(undefined)
                        open(null)
                      }}
                    >
                      <LogOut size={18} />
                      退出登录
                    </button>
                  </>
                ) : (
                  <>
                    <p>
                      所有公开星球都能直接探索。登录后可使用自己的 GitHub 头像，批量读取仓库的语言组成。
                    </p>
                    <button className="gold" onClick={signIn}>
                      {github()}使用 GitHub 登录
                    </button>
                  </>
                )}
              </>
            )}
            {dialog === 'share' && uni && (
              <>
                <p>把 {repo.name} 的星球坐标分享给朋友。</p>
                <label className="input">
                  <input
                    aria-label="星球链接"
                    readOnly
                    onFocus={(e) => e.target.select()}
                    value={recenter(uni, index)}
                  />
                </label>
                <button
                  className="gold"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(recenter(uni, index))
                      tell('链接已复制')
                      close()
                    } catch {
                      tell('请选中链接手动复制')
                    }
                  }}
                >
                  复制链接
                </button>
              </>
            )}
            {dialog === 'help' && (
              <>
                <p>我是戴着 W 帽子的小鸟！每一颗星球都是一份真实的 GitHub 作品，卫星代表 Fork 仓库。</p>
                <p>
                  点两侧的星球切换目的地，拖动中央星球转一圈。点「着陆探索」后，就能拖动地表或使用 WASD
                  走动。
                </p>
                <p>走进档案馆，拖动时间轴查看提交和版本记录。点左上角的用户名，还能去其他人的宇宙串门。</p>
                <button className="gold" onClick={chart}>
                  <Compass size={18} />
                  打开星图
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
