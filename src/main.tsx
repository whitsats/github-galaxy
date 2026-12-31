import {
  useState,
  useCallback,
  useSyncExternalStore,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  lazy,
  Suspense,
  type PointerEvent,
} from 'react'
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
  Camera,
  Download,
  Award,
  Sparkles,
  MessageCircle,
  Sun,
  Sunset,
  Moon,
  KeyRound,
  ExternalLink,
  Eye,
  EyeOff,
  ShieldCheck,
  Images,
  Trash2,
  Smile,
  Star,
  Telescope,
} from 'lucide-react'
import { ARRIVE_MS, DEPART_MS, FLIGHT_MS, layout, clamp, type Phase } from './layout'
import { portrait, miniature, useLiveMiniatures } from './portrait'
import {
  percent,
  marks,
  planetScale,
  seedOf,
  themeOf,
  validName,
  starLight,
  type Universe,
  type Repo,
  type Entry,
} from './model'
import {
  SKY_LABELS,
  buildCritterSpeech,
  computePassport,
  renderPlanetPostcard,
  resolveSkyMood,
  type CritterSpeech,
  type SkyMood,
} from './critterTalk'
import { CUTE_FACES, drawFace, resolveTravelerAvatar, type FaceId, type FaceOption } from './faces'
import { BadgeEmblem } from './badges'
import {
  loadAlbumPhotos,
  MAX_PHOTOS,
  saveAlbumPhoto,
  deleteAlbumPhoto,
  type AlbumPhoto,
  type GalaxyStamp,
} from './album'
import { sound } from './sound'
import {
  TOKEN_CREATE_URL,
  authSession,
  starState,
  starPermission,
  starRevision,
  subscribeStars,
  type StarSource,
  connectPersonalToken,
  loadUser,
  loadPlanet,
  loggedIn,
  logout,
  rateLimitInfo,
  tokenRemembered,
  userInfo,
  type RateLimitInfo,
} from './api'
import Sky, { OuterOrbit } from './Sky'
import { prepareGalaxy } from './Nebula'
import type { Motion, PhotoCam } from './Stage'
import { entryMs, type RoomKind, type RoomVisit, type Exhibit, type ArchiveTab } from './room'
import './style.css'
import { RoomOverlay } from './RoomOverlay'
import { useRoster } from './useRoster'
import { ownsGalaxy } from './roster'
import { destination, nextStation, visitedByOwner, routeName, type Journey } from './itinerary'
import Atlas from './Atlas'
import StarAction from './StarAction'
import './social.css'
const Stage = lazy(() => import('./Stage'))
const Archive = lazy(() => import('./Archive'))
const Routes = lazy(() => import('./Routes'))
const StarRoutes = lazy(() => import('./StarRoutes'))
type Dialog =
  | 'atlas'
  | 'search'
  | 'chart'
  | 'settings'
  | 'login'
  | 'collection'
  | 'share'
  | 'help'
  | 'routes'
  | 'constellation'
  | null
type Destination = {
  user: string
  planet?: string | null
  refresh: boolean
  direct?: boolean
}
const url = new URL(location.href)
const hasDirectTarget = url.searchParams.has('user') || url.searchParams.has('repo')
const initial = url.searchParams.get('user') || 'whitsats'
const initialPlanet = url.searchParams.get('repo')
const webgl = !!document.createElement('canvas').getContext('webgl2')
function useStored<T>(key: string, fallback: T | (() => T)) {
  const [value, set] = useState<T>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (saved != null) return saved
    } catch {
      /* Fall back to the in-memory defaults. */
    }
    return typeof fallback === 'function' ? (fallback as () => T)() : fallback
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

function useModalFocus(panel: Dialog | 'postcard') {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const modal = ref.current
    if (!panel || !modal) return
    const trigger = document.activeElement
    const controls = () =>
      [...modal.querySelectorAll<HTMLElement>('button, input, select, a[href], [tabindex]')].filter(
        (el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length,
      )
    const initial = modal.querySelector<HTMLElement>('[data-initial-focus]') ?? controls()[0]
    initial?.focus({ preventScroll: true })
    const cycle = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      // The list can change when filtering repositories or validating a token.
      const available = controls()
      const index = available.findIndex((el) => el === document.activeElement)
      if (index !== -1 && index !== (event.shiftKey ? 0 : available.length - 1)) return
      event.preventDefault()
      available.at(event.shiftKey ? -1 : 0)?.focus()
    }
    document.addEventListener('keydown', cycle)
    return () => {
      document.removeEventListener('keydown', cycle)
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [panel])
  return ref
}

function github() {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden>
      <path d="M12 .5A11.7 11.7 0 0 0 8.3 23.3c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.7-1.3-1.7-1.1-.7 0-.7 0-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.7.4-1.3.8-1.6-2.6-.3-5.4-1.3-5.4-5.8 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2a11.3 11.3 0 0 1 6 0C17.3 4.9 18.3 5 18.3 5c.7 1.7.2 2.9.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.5-2.8 5.5-5.5 5.8.5.4.9 1.1.9 2.2v3.3c0 .3.2.7.8.6A11.7 11.7 0 0 0 12 .5Z" />
    </svg>
  )
}
function FacePreview({ id }: { id: FaceOption['id'] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (canvas.current) drawFace(canvas.current, id)
  }, [id])
  return <canvas ref={canvas} width={128} height={128} aria-hidden />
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
function tick(launch = false) {
  if (launch) sound.playLaunch()
  else sound.playClick()
}
function App() {
  useLiveMiniatures()
  const [viewport, resize] = useState([innerWidth, innerHeight])
  const [index, setIndex] = useState(0),
    [zoom, setZoom] = useState(1)
  const [phaseState, setPhaseState] = useState<{ phase: Phase; start: number }>(() => ({
      phase: hasDirectTarget ? 'map' : 'cover',
      start: performance.now(),
    })),
    [dialog, setDialog] = useState<Dialog>(null)
  const { phase, start: phaseStart } = phaseState
  const [uni, setUni] = useState<Universe>()
  const [journey, setJourney] = useState<Journey>()
  const [routeLanguage, setRouteLanguage] = useState('')
  const [source, setSource] = useState<StarSource>({ kind: 'mine', login: 'whitsats' })
  const [message, tell] = useState(''),
    [fail, setFail] = useState(''),
    [loading, setLoading] = useState(false)
  const [time, setTime] = useState(-1),
    [waiting, setWaiting] = useState(false),
    [planetErr, setPlanetErr] = useState('')
  const [riverEvent, setRiverEvent] = useState<Entry>()
  const [greeting, setGreeting] = useState(0)
  const [showGate, setShowGate] = useState(true)
  const [welcomeMode, setWelcomeMode] = useState<'intro' | 'steady' | 'return'>('intro')
  const [ready, setReady] = useState(!webgl || !hasDirectTarget)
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
  const [soundOn, setSoundOn] = useStored('gg-sound-on', true)
  const mute = !soundOn
  const [seen, saveSeen] = useStored<string[]>('gg-seen', [])
  const [stars, saveStars] = useStored<string[]>('gg-star', [])
  const [recent, setRecent] = useStored<string[]>('gg-recent', [])
  const [species, discover] = useStored<string[]>('gg-species', [])
  const [face, setFace] = useStored<FaceId>('gg-face', 'cyber')
  const [facePop, setFacePop] = useState(0)
  const [baseProx, setBaseProx] = useState<'cabin' | 'rocket' | null>(null)
  const [indoors, setIndoors] = useState<RoomKind>()
  const [closeUp, setCloseUp] = useState(false)
  const [entering, setEntering] = useState<number>()
  useEffect(() => {
    if (entering == null) return
    const id = window.setTimeout(() => setEntering(undefined), entryMs)
    return () => window.clearTimeout(id)
  }, [entering])
  const [nearExhibit, setNearExhibit] = useState<Exhibit>()
  const [highlighted, highlight] = useState<string>()
  const [archiveTab, setArchiveTab] = useState<ArchiveTab>('timeline')
  const pickFace = (id: FaceId) => {
    setFace(id)
    setFacePop(performance.now())
  }
  const [stamps, setStamps] = useStored<GalaxyStamp[]>('gg-stamps', [])
  // Older passports only have stamps and landed repository URLs. Suggestions aren't visits.
  const [visitedLogins, setVisitedLogins] = useStored<string[]>('gg-visited-logins', () => {
    const owners = seen.map((url) => /^https:\/\/github\.com\/([^/]+)\//i.exec(url)?.[1] || '')
    return [
      ...new Set([...stamps.map((s) => s.login), ...owners].filter(Boolean).map((s) => s.toLowerCase())),
    ]
  })
  const [trip, setTrip] = useState<string[]>([])
  const [album, setAlbum] = useState<AlbumPhoto[]>([])
  const [albumView, setAlbumView] = useState<AlbumPhoto | null>(null)
  const [cabinTab, setCabinTab] = useState<'badges' | 'stamps' | 'album' | 'species'>('badges')
  const [coverTarget, setCoverTarget] = useState(() => recent[0] || 'whitsats')
  const quickLogins = [...new Set([...(visitor ? [visitor.login] : []), ...recent, 'whitsats'])].slice(0, 4)
  const [departSender, setDepartSender] = useState<{ login: string; avatarUrl: string } | null>(null)
  const [departDest, setDepartDest] = useState('')
  const travelerAvatar = useMemo(
    () => resolveTravelerAvatar(face, visitor?.avatar_url),
    [face, visitor?.avatar_url],
  )
  const [fullscreen, setFull] = useState(!!document.fullscreenElement)
  const [poseMode, setPoseMode] = useState(false)
  const [atlasClosing, setAtlasClosing] = useState(false)
  const [atlasOrigin, setAtlasOrigin] = useState<{ x: number; y: number } | undefined>(undefined)
  const atlasTimer = useRef<number | null>(null)
  const homeTimer = useRef<number | null>(null)
  const [skyOverride, setSkyOverride] = useState<SkyMood | 'auto'>('auto')
  const [postcard, setPostcard] = useState<string | null>(null)
  const modalRef = useModalFocus(postcard ? 'postcard' : dialog)
  const [shutterFlash, setShutterFlash] = useState(false)
  const [photoZoomPct, setPhotoZoomPct] = useState(152)
  const photoCam = useRef<PhotoCam>({ yaw: 0, pitch: 0.16, zoom: 1.52 })
  const captureRef = useRef<(() => HTMLCanvasElement | null) | null>(null)
  const [nearCritter, setNearCritter] = useState<{ id: string; name: string } | null>(null)
  const [critterSpeech, setCritterSpeech] = useState<CritterSpeech | null>(null)
  const [critterTrigger, setCritterTrigger] = useState<{ seq: number; id?: string }>({ seq: 0 })
  const critterTurn = useRef<Record<string, number>>({})
  const newSpecies = useRef(new Set<string>())
  const [tokenInput, setTokenInput] = useState('')
  const [replacing, setReplacing] = useState(false)
  const [tokenShow, setTokenShow] = useState(false)
  const [tokenRemember, setTokenRemember] = useState(() => tokenRemembered())
  const [tokenBusy, setTokenBusy] = useState(false)
  const [tokenErr, setTokenErr] = useState('')
  const [quota, setQuota] = useState<RateLimitInfo | null>(() => rateLimitInfo())
  const authRequest = useRef<AbortController | null>(null)
  const [failedDestination, setFailedDestination] = useState<Destination>()
  const [tokenReturn, setTokenReturn] = useState<{ backToSearch: boolean; retry?: Destination }>({
    backToSearch: false,
  })
  const passport = useMemo(
    () =>
      computePassport({
        species,
        seen,
        stars,
        visitedLogins,
        albumCount: album.length,
        customFace: !!travelerAvatar,
      }),
    [species, seen, stars, visitedLogins, album.length, travelerAvatar],
  )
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
  useSyncExternalStore(subscribeStars, starRevision)
  const session = authSession()
  const signedIn = loggedIn()
  useEffect(() => {
    if (!signedIn && visitor) {
      setVisitor(undefined)
      if (face === 'github') setFace('cyber')
      tell('GitHub 授权已失效，已切换到游客模式。')
    }
  }, [session, signedIn, visitor])
  const isSelfGalaxy = signedIn && !!uni && phase !== 'cover' && ownsGalaxy(visitor?.login, login)
  const brandGoesHome = isSelfGalaxy || !!journey || phase === 'arrive' || phase === 'bye'
  const crew = useRoster(
    indoors === 'archive' || (time >= 0 && archiveTab === 'crew'),
    login,
    current,
    uni?.fetched ?? 0,
    signedIn,
    uni?.avatarUrl,
    isSelfGalaxy,
  )
  const activeMood: SkyMood = current
    ? skyOverride === 'auto'
      ? resolveSkyMood(current)
      : skyOverride
    : 'day'
  const riverTime = riverEvent && current ? current.events.indexOf(riverEvent) : -1
  const repo = current!,
    archived = time >= 0
  const slots = [
    n > 2 ? repos[(index + n - 1) % n] : undefined,
    current,
    n > 1 ? repos[(index + 1) % n] : undefined,
  ]
  const selectedUrl = current?.url
  const exploring = phase === 'map' || phase === 'flight' || phase === 'walk'
  const marked = stars.includes(selectedUrl || '')
  const starButton = current && <StarAction key={current.url} repo={current} tell={tell} reduce={reduce} />
  const nextStop = journey ? nextStation(journey.route, journey.index, seen) : -1
  const journeyName = routeName(journey?.route.source)
  useEffect(() => {
    // A route derived from an account must not follow a replacement credential.
    setJourney((old) => (old?.route.source && old.route.source.kind !== 'theirs' ? undefined : old))
  }, [session])
  useEffect(() => {
    if (phase !== 'arrive' || dialog || !window.requestIdleCallback) return
    const idle = window.requestIdleCallback(() => prepareGalaxy(w, h, seedOf(login)))
    return () => window.cancelIdleCallback(idle)
  }, [phase, dialog, login, w, h])

  useEffect(() => {
    return () => {
      if (atlasTimer.current != null) window.clearTimeout(atlasTimer.current)
      if (homeTimer.current != null) window.clearTimeout(homeTimer.current)
    }
  }, [])
  function dismissAtlas(origin?: { x: number; y: number }) {
    if (atlasTimer.current != null) window.clearTimeout(atlasTimer.current)
    if (dialog === 'atlas' && !reduce) {
      setAtlasOrigin(origin)
      setAtlasClosing(true)
      atlasTimer.current = window.setTimeout(() => {
        setAtlasClosing(false)
        setAtlasOrigin(undefined)
        atlasTimer.current = null
      }, 230)
    } else {
      setAtlasClosing(false)
      setAtlasOrigin(undefined)
    }
  }
  const open = (name: Dialog, origin?: { x: number; y: number }) => {
    input.keys.clear()
    if (dialog === 'login' && name !== 'login') {
      authRequest.current?.abort()
      setTokenBusy(false)
      setTokenInput('')
      setTokenShow(false)
    }
    if (name === 'atlas') {
      if (atlasTimer.current != null) {
        window.clearTimeout(atlasTimer.current)
        atlasTimer.current = null
      }
      setAtlasClosing(false)
      setAtlasOrigin(undefined)
    } else if (dialog === 'atlas') {
      dismissAtlas(origin)
    }
    if (name) {
      tell('')
      if (phase === 'map') setWelcomeMode('steady')
    }
    setDialog(name)
    setFail('')
    setTokenErr('')
    query('')
    filterBy('')
    byYear('')
    setOnly(false)
  }
  const openTokenPanel = (backToSearch = false, retry?: Destination) => {
    setReplacing(false)
    setTokenReturn({ backToSearch, retry })
    setTokenInput('')
    setTokenShow(false)
    setTokenErr('')
    setTokenRemember(tokenRemembered())
    setQuota(rateLimitInfo())
    open('login')
  }
  const submitToken = async (e: React.FormEvent) => {
    e.preventDefault()
    if (tokenBusy) return
    authRequest.current?.abort()
    const ctrl = new AbortController()
    authRequest.current = ctrl
    setTokenBusy(true)
    setTokenErr('')
    try {
      const me = await connectPersonalToken(tokenInput, tokenRemember, ctrl.signal)
      if (ctrl.signal.aborted) return
      authRequest.current = null
      setVisitor({ login: me.login, avatar_url: me.avatar_url })
      setQuota(me.rateLimit)
      if (face === 'cyber') setFace('github')
      setTokenInput('')
      setTokenShow(false)
      const { backToSearch, retry } = tokenReturn
      setTokenReturn({ backToSearch: false })
      if (retry) {
        open(null)
        void travel(retry.user, retry.planet, retry.refresh, { direct: retry.direct, viewer: me.login })
      } else if (backToSearch) {
        open('search')
      } else {
        open(null)
      }
      tell(
        tokenRemember && !tokenRemembered()
          ? '已连接，浏览器未能记住 Token。下次可能需要重新填写。'
          : `已连接 @${me.login}`,
      )
    } catch (err) {
      if (ctrl.signal.aborted) return
      setTokenErr(
        err instanceof Error && /[\u4e00-\u9fff]/.test(err.message)
          ? err.message
          : '验证 Token 失败，请检查网络或 Token 是否完整。',
      )
    } finally {
      if (!ctrl.signal.aborted) setTokenBusy(false)
    }
  }
  const audioOn = () => {
    const nextOn = !soundOn
    setSoundOn(nextOn)
    sound.setEnabled(nextOn)
  }
  useEffect(() => {
    sound.setEnabled(soundOn)
  }, [soundOn])
  useEffect(() => {
    return () => sound.setEnabled(false)
  }, [])
  useEffect(() => {
    const t = current ? themeOf(current) : 'forest'
    const scene =
      dialog === 'atlas' || phase === 'bye' || phase === 'cover' || phase === 'arrive'
        ? 'atlas'
        : activeMood === 'night'
          ? 'night'
          : phase === 'walk' || phase === 'flight'
            ? 'walk'
            : 'map'
    sound.setContext(t, scene)
  }, [current?.url, dialog, activeMood, phase])
  useEffect(() => {
    void loadAlbumPhotos().then(setAlbum)
  }, [])
  function phaseTo(value: Phase, settled = false) {
    setIndoors(undefined)
    setEntering(undefined)
    setArchiveTab('timeline')
    const now = performance.now()
    if (value !== 'map') {
      setShowGate(false)
    } else if (phase !== 'map') {
      setWelcomeMode('return')
    }
    if (value !== 'walk') {
      setPoseMode(false)
      setPostcard(null)
      setCritterSpeech(null)
      setNearCritter(null)
    }
    setPhaseState({ phase: value, start: settled ? now - ARRIVE_MS - 200 : now })
    input.start = now
    input.nearArchive = false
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
  function openStars(mine = false) {
    const target = phase === 'cover' ? coverTarget.trim().replace(/^@/, '') : login
    const owner = validName(target) ? target : 'whitsats'
    setSource({ kind: mine || ownsGalaxy(visitor?.login, owner) ? 'mine' : 'theirs', login: owner })
    open('constellation')
  }
  function openJourney() {
    if (journey?.route.source) {
      setSource(journey.route.source)
      open('constellation')
    } else open('routes')
  }
  function home() {
    if (journey) {
      if (phase === 'flight') phaseTo('walk')
      else openJourney()
      return
    }
    if (!mute && (phase === 'walk' || phase === 'flight')) sound.playDepart()
    phaseTo('map')
    setTime(-1)
    open(null)
    reset()
  }
  function choose(i: number, origin?: { x: number; y: number }) {
    if (!n) return
    setIndex((i + n) % n)
    phaseTo('map')
    setTime(-1)
    open(null, origin)
    reset()
  }
  function launch() {
    if (!current) return
    open(null)
    setTime(-1)
    phaseTo(reduce || !webgl ? 'walk' : 'flight')
    if (!mute) tick(true)
  }
  function visit() {
    if (webgl) changeRoom('archive')
    else openArchive('timeline')
  }
  function openArchive(tab: ArchiveTab) {
    if (!current) return
    setArchiveTab(tab)
    open(null)
    input.keys.clear()
    setTime(riverTime >= 0 ? riverTime : current.events.length - 1)
  }
  function favorite() {
    if (!selectedUrl) return
    saveStars(marked ? stars.filter((s) => s !== selectedUrl) : [...stars, selectedUrl])
    tell(marked ? '已取消收藏' : '已收藏到星图')
  }
  function endJourney() {
    if (isSelfGalaxy || journey) returnToBase()
    else phaseTo('bye')
  }
  function returnToBase() {
    action.current?.abort()
    setJourney(undefined)
    if (homeTimer.current != null) {
      window.clearTimeout(homeTimer.current)
      homeTimer.current = null
    }
    setLoading(false)
    setTime(-1)
    setDialog(null)
    setAlbumView(null)
    setFail('')
    setCoverTarget(uni?.login || recent[0] || 'whitsats')
    const finishHome = () => {
      homeTimer.current = null
      setDepartSender(null)
      setDepartDest('')
      phaseTo('cover')
      reset()
      try {
        history.replaceState(null, '', location.pathname)
      } catch {
        /* Ignore history API errors in sandboxed iframes. */
      }
    }
    // Play the full Host send-off + rocket vertical liftoff flight when departing a Host Star Port!
    if (!isSelfGalaxy && !reduce && webgl && uni && (phase === 'bye' || phase === 'arrive')) {
      setDepartSender({ login: uni.login, avatarUrl: uni.avatarUrl })
      setDepartDest('__home__')
      phaseTo('depart')
      if (!mute) sound.playLaunch()
      homeTimer.current = window.setTimeout(finishHome, DEPART_MS)
      return
    }
    finishHome()
  }
  function openCabin(tab: 'badges' | 'stamps' | 'album' | 'species' = 'badges') {
    setCabinTab(tab)
    setAlbumView(null)
    open('collection')
  }
  function changeRoom(kind?: RoomKind) {
    input.roomYaw = input.roomPitch = 0
    setCloseUp(false)
    setEntering(kind && !reduce && !dialog && !archived ? performance.now() : undefined)
    open(null)
    setTime(-1)
    setCritterSpeech(null)
    setNearExhibit(undefined)
    highlight(undefined)
    setIndoors(kind)
    input.dx = input.dy = 0
    input.go = undefined
    drag.current.id = -1
  }
  function exhibit(id: Exhibit) {
    if (id === 'timeline' || id === 'crew' || id === 'readme') openArchive(id)
    else openCabin(id)
  }
  const room: RoomVisit | undefined = indoors
    ? {
        kind: indoors,
        closeUp: indoors === 'archive' && closeUp && crew.members.length > 0,
        members: indoors === 'archive' ? crew.members : [],
        onTravel: visitContributor,
        onExhibit: exhibit,
        onNear: setNearExhibit,
        highlighted,
        entering,
        blocked: !!dialog || archived || loading || entering != null,
      }
    : undefined
  function visitContributor(user: string) {
    if (!loading && !ownsGalaxy(user, login)) void travel(user)
  }
  const visitLinkedRepo = useCallback(
    (owner: string, name: string) => {
      if (!loading) void travel(owner, name)
    },
    [loading, uni, visitor, phase, reduce, mute],
  )
  function close() {
    if (albumView) {
      setAlbumView(null)
      return
    }
    if (postcard) {
      setPostcard(null)
      return
    }
    if (poseMode) {
      setPoseMode(false)
      return
    }
    if (dialog) {
      if (!uni && phase !== 'cover') return
      action.current?.abort()
      setLoading(false)
      open(null)
    } else if (archived) setTime(-1)
    else if (room) changeRoom()
    else if (phase === 'walk' || phase === 'flight') home()
  }
  function handleCritterHello(resident: { id: string; name: string; langIndex: number }) {
    if (!current) return
    const isNew = newSpecies.current.delete(resident.name)
    const turn = critterTurn.current[resident.id] ?? 0
    critterTurn.current[resident.id] = turn + 1
    setCritterSpeech(buildCritterSpeech(current, resident.name, resident.id, turn, isNew))
    if (!mute) sound.playCritter(resident.langIndex)
  }
  function openPhotoMode() {
    input.keys.clear()
    setCritterSpeech(null)
    photoCam.current = { yaw: 0, pitch: 0.16, zoom: 1.52 }
    setPhotoZoomPct(152)
    setPoseMode(true)
  }
  function zoomPhoto(delta: number) {
    const next = clamp(photoCam.current.zoom + delta, 0.85, 2.25)
    photoCam.current.zoom = next
    setPhotoZoomPct(Math.round(next * 100))
  }
  function resetPhotoCam() {
    photoCam.current = { yaw: 0, pitch: 0.16, zoom: 1.52 }
    setPhotoZoomPct(152)
  }
  function takePostcard() {
    if (!current) return
    if (!mute) sound.playShutter()
    if (!reduce) {
      setShutterFlash(true)
      window.setTimeout(() => setShutterFlash(false), 260)
    }
    const src = captureRef.current?.() ?? null
    const postcardUrl = renderPlanetPostcard({
      sourceCanvas: src,
      repo: current,
      login,
      theme: themeOf(current),
      mood: activeMood,
    })
    setPostcard(postcardUrl)
    const photo: AlbumPhoto = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      owner: login,
      repoName: current.name,
      theme: themeOf(current),
      mood: activeMood,
      createdAt: Date.now(),
      dataUrl: postcardUrl,
    }
    setAlbum((prev) => [photo, ...prev].slice(0, MAX_PHOTOS))
    void saveAlbumPhoto(photo).then((saved) =>
      tell(saved ? '明信片已收入基地相册' : '相册暂时无法保存，刷新前请下载 PNG 留存。'),
    )
  }
  function downloadPostcard(dataUrl = postcard, name = current?.name || 'planet') {
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = `${name}-postcard.png`
    a.click()
    tell('明信片已保存')
  }
  function removeAlbumItem(id: string) {
    setAlbum((prev) => prev.filter((p) => p.id !== id))
    if (albumView?.id === id) setAlbumView(null)
    void deleteAlbumPhoto(id).then((deleted) =>
      tell(deleted ? '已从相册移除' : '仅从本页移除，浏览器无法更新相册。'),
    )
  }
  function recenter(u: Universe, i: number) {
    const here = new URL(location.href)
    here.search = ''
    here.hash = ''
    here.searchParams.set('user', u.login)
    if (u.repos[i]) here.searchParams.set('repo', u.repos[i].name)
    return here.href
  }
  function flyToStop(next: Journey) {
    if (loading) return
    const { login, repo } = next.route.stops[next.index]
    void travel(login, repo.name, false, { journey: next })
  }
  async function travel(
    user: string,
    planet?: string | null,
    refresh = false,
    opts?: { direct?: boolean; viewer?: string; journey?: Journey },
  ) {
    const clean = user.trim().replace(/^@/, '')
    const originPhase = phase
    // Token recovery and a restored deep link can run before React has
    // committed the new visitor, so accept the just-verified login too.
    const viewer = loggedIn() ? (opts?.viewer ?? visitor?.login) : undefined
    const useDepartAnim =
      !opts?.direct &&
      !refresh &&
      !reduce &&
      webgl &&
      !ownsGalaxy(viewer, clean) &&
      !(originPhase !== 'cover' && ownsGalaxy(viewer, uni?.login ?? ''))
    const ctrl = new AbortController()
    action.current?.abort()
    action.current = ctrl
    setLoading(true)
    setFail('')
    setFailedDestination(undefined)
    setDepartDest(clean)
    setDepartSender(
      useDepartAnim && originPhase !== 'cover' && uni
        ? { login: uni.login, avatarUrl: uni.avatarUrl }
        : null,
    )
    if (useDepartAnim) {
      setDialog(null)
      setTime(-1)
      phaseTo('depart')
      if (!mute) sound.playLaunch()
    }
    try {
      const fetchTask = opts?.journey ? destination(opts.journey) : loadUser(clean, ctrl.signal, refresh)
      const waitTask = useDepartAnim
        ? new Promise<void>((resolve) => window.setTimeout(resolve, DEPART_MS))
        : Promise.resolve()
      const [result] = await Promise.all([fetchTask, waitTask])
      if (!result.repos.length) throw Error('这个用户还没有公开仓库。')
      if (ctrl.signal.aborted) return
      const next = Math.max(
        0,
        result.repos.findIndex((r) => r.name === planet),
      )
      setUni(result)
      setJourney(opts?.journey)
      setIndex(next)
      const owner = result.login.toLowerCase()
      const ownDestination = ownsGalaxy(viewer, result.login)
      setVisitedLogins((prev) => (prev.includes(owner) ? prev : [...prev, owner]))
      if (!refresh || owner !== uni?.login.toLowerCase()) setTrip([])
      setRecent((prev) => [result.login, ...prev.filter((it) => it !== result.login)].slice(0, 6))
      setStamps((prev) => {
        const prior = prev.find((s) => s.login.toLowerCase() === owner)
        const visitedCount = opts?.journey
          ? visitedByOwner(seen, owner)
          : result.repos.filter((r) => seen.includes(r.url)).length
        const nextStamp: GalaxyStamp = {
          login: result.login,
          avatarUrl: result.avatarUrl,
          totalRepos: opts?.journey ? prior?.totalRepos : result.repos.length,
          visitedRepos: visitedCount,
          lastVisitAt: Date.now(),
          theme: themeOf(result.repos[0]),
        }
        return [
          nextStamp,
          ...prev.filter((s) => s.login.toLowerCase() !== result.login.toLowerCase()),
        ].slice(0, 24)
      })
      setDepartSender(null)
      if (opts?.journey) {
        reset()
        open(null)
        setTime(-1)
        phaseTo(reduce || !webgl ? 'walk' : 'flight')
      } else if (!ownDestination && !planet && !refresh && !opts?.direct) {
        // Land at the Host's Star Port first so the host welcomes you & the bird, then open 3D Star Chart directly!
        setTime(-1)
        open(null)
        reset()
        phaseTo('arrive')
      } else {
        phaseTo('map')
        setTime(-1)
        open(ownDestination && !planet && !refresh ? 'atlas' : null)
        reset()
        if (!refresh) {
          setGreeting((v) => v + 1)
          setShowGate(!ownDestination)
          setWelcomeMode('intro')
        }
      }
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
      setFailedDestination({ user: clean, planet, refresh, direct: opts?.direct })
      setDepartSender(null)
      if (journey && originPhase !== 'cover') {
        setTime(-1)
        phaseTo('walk')
        if (opts?.direct) {
          openJourney()
          tell(msg)
        } else {
          query(clean)
          setDialog('search')
        }
      } else if (originPhase === 'cover' || !uni) {
        setCoverTarget(clean)
        setReady(true)
        phaseTo('cover')
      } else {
        query(clean)
        setTime(-1)
        phaseTo('map')
        setDialog('search')
      }
    } finally {
      setQuota(rateLimitInfo())
      if (!loggedIn()) setVisitor(undefined)
      if (!ctrl.signal.aborted) setLoading(false)
    }
  }
  async function restoreVisitor() {
    authRequest.current?.abort()
    const ctrl = new AbortController()
    authRequest.current = ctrl
    setTokenBusy(true)
    try {
      const me = await userInfo(ctrl.signal)
      if (ctrl.signal.aborted) return
      setVisitor(me)
      return me.login
    } catch (error) {
      if (ctrl.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return
      // Only the API can distinguish an expired credential from an unavailable network.
      tell(
        loggedIn()
          ? '暂时无法验证 GitHub 账号，已保留连接，可在旅行设置中重试。'
          : 'GitHub 授权已失效，已切换到游客模式。',
      )
    } finally {
      if (!ctrl.signal.aborted) {
        authRequest.current = null
        setQuota(rateLimitInfo())
        setTokenBusy(false)
      }
    }
  }
  function disconnect() {
    authRequest.current?.abort()
    logout()
    setVisitor(undefined)
    if (face === 'github') setFace('cyber')
    setQuota(null)
    tell('已断开 GitHub 连接，已切回游客模式')
    open(null)
  }
  useEffect(() => {
    const restore = loggedIn() ? restoreVisitor() : Promise.resolve(undefined)
    if (hasDirectTarget)
      void restore.then((viewer) => travel(initial, initialPlanet, false, { direct: true, viewer }))
    const size = () => resize([innerWidth, innerHeight]),
      full = () => setFull(!!document.fullscreenElement),
      blur = () => input.keys.clear()
    addEventListener('resize', size)
    document.addEventListener('fullscreenchange', full)
    addEventListener('blur', blur)
    return () => {
      authRequest.current?.abort()
      removeEventListener('resize', size)
      document.removeEventListener('fullscreenchange', full)
      removeEventListener('blur', blur)
    }
  }, [])
  useEffect(() => {
    if (uni && current && ready && phase !== 'cover' && phase !== 'depart') {
      history.replaceState(null, '', recenter(uni, index))
    }
  }, [selectedUrl, ready, phase])
  useEffect(() => {
    if (!current || !exploring) return
    const ctrl = new AbortController(),
      detail = archived && archiveTab === 'timeline'
    setPlanetErr('')
    setWaiting(detail && !current.history)
    const timer = setTimeout(
      () => {
        loadPlanet(login, current, detail, ctrl.signal)
          .then((next) => {
            if (ctrl.signal.aborted || next === current) return
            setUni((u) => (u ? { ...u, repos: u.repos.map((r) => (r.url === next.url ? next : r)) } : u))
            if (detail) setTime(next.events.length - 1)
            if (detail && !next.history) setPlanetErr('只获取到部分公开事件')
          })
          .catch(() => {
            if (!loggedIn()) setVisitor(undefined)
            if (!ctrl.signal.aborted) setPlanetErr('部分数据暂时无法获取')
          })
          .finally(() => {
            setQuota(rateLimitInfo())
            if (!ctrl.signal.aborted) setWaiting(false)
          })
      },
      detail || phase !== 'map' ? 0 : 480,
    )
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [selectedUrl, archived, archiveTab, uni?.fetched, exploring, session])
  useEffect(() => {
    if (phase === 'flight') {
      const remaining = Math.max(0, phaseStart + FLIGHT_MS - performance.now())
      const id = setTimeout(() => phaseTo('walk'), reduce ? 0 : remaining)
      return () => clearTimeout(id)
    }
  }, [phase, phaseStart, reduce])
  useEffect(() => {
    if (current && phase === 'walk') {
      setTrip((prev) => (prev.includes(current.url) ? prev : [...prev, current.url]))
      saveSeen((prev) => (prev.includes(current.url) ? prev : [...prev, current.url]))
      if (uni) {
        const visited = new Set(seen).add(current.url)
        const visitedRepos = journey
          ? visitedByOwner(visited, uni.login)
          : uni.repos.filter((r) => visited.has(r.url)).length
        const lastVisitAt = Date.now()
        setStamps((old) =>
          old.map((s) => (s.login === uni.login ? { ...s, visitedRepos, lastVisitAt } : s)),
        )
      }
      const fresh = current.languages.map((l) => l.name).filter((name) => !species.includes(name))
      for (const name of fresh) newSpecies.current.add(name)
      if (fresh.length) discover((prev) => [...new Set([...prev, ...fresh])])
    } else {
      newSpecies.current.clear()
    }
  }, [phase, selectedUrl, current?.languages])
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => tell(''), 3300)
      return () => clearTimeout(id)
    }
  }, [message])
  useEffect(() => {
    if (!critterSpeech) return
    const id = setTimeout(() => setCritterSpeech(null), 5800)
    return () => clearTimeout(id)
  }, [critterSpeech])
  useEffect(() => {
    setCritterSpeech(null)
    setNearCritter(null)
    setPoseMode(false)
    setPostcard(null)
    setSkyOverride('auto')
  }, [selectedUrl])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        return
      }
      if (
        dialog ||
        archived ||
        poseMode ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return
      if (e.key === ' ' && e.target instanceof HTMLButtonElement && !input.keys.size) return
      const k = e.key.toLowerCase()
      if (room) {
        if (room.blocked) return
        if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 's', 'w', 'd'].includes(k)) {
          e.preventDefault()
          input.keys.add(k)
        }
        if (k === 'e' && nearExhibit && !e.repeat) exhibit(nearExhibit)
        return
      }
      if (phase === 'cover') {
        if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 's', 'w', 'd', ' '].includes(k)) {
          e.preventDefault()
          input.keys.add(k)
          if (k === ' ' && !e.repeat) {
            input.jump = performance.now()
            if (!mute) sound.playJump()
          }
        }
        if (k === 'e' && !e.repeat) {
          if (baseProx === 'cabin') changeRoom('cabin')
          else if (baseProx === 'rocket' && coverTarget.trim() && !loading) travel(coverTarget)
        }
        return
      }
      if (phase === 'walk') {
        if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 's', 'w', 'd', ' '].includes(k)) {
          e.preventDefault()
          input.keys.add(k)
          if (k === ' ' && !e.repeat) input.jump = performance.now()
        }
        if (k === 'e' && !e.repeat) visit()
        if (k === 'f' && !e.repeat) {
          setCritterTrigger((t) => ({ seq: t.seq + 1, id: nearCritter?.id }))
        }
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
    if (
      !e.isPrimary ||
      dialog ||
      archived ||
      phase === 'flight' ||
      (phase === 'cover' && !room) ||
      phase === 'depart' ||
      phase === 'arrive' ||
      phase === 'bye'
    )
      return
    if (postcard || (e.target as Element).closest('button:not(.hit),input,select,a,.critter-bubble')) return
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
    if (room) {
      input.roomYaw = clamp((input.roomYaw ?? 0) - x * 0.006, room.closeUp ? -0.5 : -0.98, 0.34)
      input.roomPitch = clamp((input.roomPitch ?? 0) + y * 0.004, -0.17, 0.28)
    } else if (phase === 'walk' && poseMode && !postcard) {
      // Orbit around astronauts (360° yaw) + above-ground pitch tilt (clamped [-0.34, +0.36])
      photoCam.current.yaw += x * 0.0085
      photoCam.current.pitch = clamp(photoCam.current.pitch + y * 0.0052, -0.34, 0.36)
    } else if (phase === 'walk') {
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
      chart()
      window.setTimeout(() => setZoom(1), reduce ? 0 : 340)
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
    routes: '热门航线',
    constellation: routeName(source),
    atlas: '时间星图',
    search: '探索其他宇宙',
    chart: '仓库星图',
    settings: '旅行设置',
    login: 'GitHub Token 授权',
    collection: '基地收集小屋',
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
        (room && !archived ? (entering != null ? ' opening-room' : ' indoors') : '') +
        (archived ? ' archived' : '') +
        (!dialog && !archived && !poseMode && (phase === 'cover' || phase === 'walk')
          ? ' interactive'
          : '') +
        (ready ? ' ready' : '') +
        (activeMood !== 'day' ? ' mood-' + activeMood : '')
      }
      style={
        entering == null
          ? undefined
          : ({
              '--door-x': (input.entryX ?? w / 2) + 'px',
              '--door-y': (input.entryY ?? h / 2) + 'px',
              '--entry-time': entryMs + 'ms',
            } as React.CSSProperties)
      }
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleEnd}
      onPointerCancel={() => (drag.current.id = -1)}
      onWheel={(e) => {
        if (speech && !dialog) adjust(e.deltaY < 0 ? 0.06 : -0.06)
        else if (phase === 'walk' && poseMode && !postcard) {
          zoomPhoto(e.deltaY < 0 ? 0.14 : -0.14)
        }
      }}
      onClickCapture={(e) => {
        if (mute) return
        const btnEl = (e.target as Element).closest('button')
        if (!btnEl) return
        if (btnEl.matches('.launch, .back, .sound, .end, .dock-end, .cover-go')) return
        tick()
      }}
    >
      <Sky ui={stage} show={speech && n > 1 && dialog !== 'atlas'} />
      {speech && uni && zoom < 1 && n > 3 && !mobile && w >= 900 && h >= 620 && (
        <OuterOrbit universe={uni} choose={choose} index={index} zoom={zoom} />
      )}
      {webgl && (uni || phase === 'cover' || phase === 'depart') && (
        <Suspense fallback={null}>
          <Stage
            ui={stage}
            snapshot={uni?.snapshot}
            greeting={ready ? greeting : 0}
            paused={dialog === 'atlas' || dialog === 'routes' || dialog === 'constellation'}
            repos={
              uni && (phase === 'map' || phase === 'flight' || phase === 'walk')
                ? slots
                : [undefined, undefined, undefined]
            }
            phase={phase}
            phaseStart={phaseStart}
            avatar={uni?.avatarUrl || './whitsats-avatar.jpg'}
            visitor={travelerAvatar}
            isSelfGalaxy={isSelfGalaxy}
            sender={phase === 'depart' ? departSender : null}
            facePop={facePop}
            room={room}
            onOpenCabin={() => changeRoom('cabin')}
            onOpenArchive={() => changeRoom('archive')}
            onBaseBirdTap={() => {
              if (!mute) sound.playCritter(1)
              tell('W 帽小鸟：准备好了吗？输入 GitHub 用户名就能一起点火起飞！')
            }}
            onBaseProximity={setBaseProx}
            input={input}
            reduce={reduce}
            low={low}
            skyMood={activeMood}
            time={time}
            riverTime={riverTime}
            poseMode={poseMode}
            photoCam={photoCam}
            captureRef={captureRef}
            critterTrigger={critterTrigger}
            activeCritterId={critterSpeech?.id ?? null}
            onCritterHello={handleCritterHello}
            onCritterFar={() => setCritterSpeech(null)}
            onNearCritter={setNearCritter}
            onReady={() => setReady(true)}
          />
        </Suspense>
      )}
      {room && entering == null && !dialog && !archived && (
        <RoomOverlay
          room={room}
          near={nearExhibit}
          crew={crew}
          w={w}
          toggleView={() => {
            input.roomYaw = input.roomPitch = 0
            setCloseUp(!closeUp)
          }}
          highlight={highlight}
          exit={() => changeRoom()}
        />
      )}
      {phase === 'cover' && !room && (
        <>
          <header>
            <div className="header-group">
              <div className="brand cover-brand">
                <Logo />
                <span>CodeOrbit</span>
              </div>
            </div>
            <nav>
              <button
                type="button"
                className="pill glass cabin-entry"
                aria-label="收集小屋"
                onClick={() => openCabin('badges')}
              >
                <House size={17} />
                <span>收集小屋</span>
                <span className="cabin-count">{passport.unlockedCount + stamps.length + album.length}</span>
              </button>
              {btn(mute ? '开启声音' : '关闭声音', mute ? <VolumeX /> : <Volume2 />, audioOn, 'sound')}
              {btn('旅行设置', <Settings2 />, () => open('settings'))}
            </nav>
          </header>
          <section className="cover-hero" aria-label="星港基地启航台">
            <h1>
              <Sparkles aria-hidden />
              星码漫游
              <Sparkles aria-hidden />
            </h1>
            <p className="cover-sub">输入 GitHub 用户名，和小鸟一起探索代码星球</p>
            <form
              className="cover-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (coverTarget.trim() && !loading) travel(coverTarget)
              }}
            >
              <label className="input cover-input">
                {github()}
                <input
                  aria-label="目的地 GitHub 用户名"
                  placeholder="输入 GitHub 用户名（如 whitsats）"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="go"
                  onFocus={(e) => e.target.select()}
                  value={coverTarget}
                  onChange={(e) => {
                    setCoverTarget(e.target.value)
                    if (fail) setFail('')
                  }}
                  maxLength={48}
                />
              </label>
              <button type="submit" className="gold cover-go" disabled={loading || !coverTarget.trim()}>
                <Rocket size={18} />
                {loading ? '正在启航…' : '启航出发'}
              </button>
            </form>
            {fail && (
              <div className="cover-err" role="alert">
                <p className="error">{fail}</p>
                {!loggedIn() && /限制了访问|限流/.test(fail) && (
                  <button
                    type="button"
                    className="token-rescue"
                    onClick={() => openTokenPanel(false, failedDestination)}
                  >
                    <KeyRound size={15} />
                    连接 GitHub Token 后重试
                    <ChevronRight size={15} />
                  </button>
                )}
              </div>
            )}
            {!fail && (
              <div className="cover-quick">
                <button
                  type="button"
                  className="cover-chip route-entry"
                  disabled={loading}
                  onClick={() => open('routes')}
                >
                  <Compass size={15} />
                  热门航线
                </button>
                <button
                  className="cover-chip star-entry"
                  disabled={loading}
                  onClick={() => openStars(true)}
                >
                  <Telescope size={15} />
                  我的星座
                </button>
                <span className="cover-quick-label">快捷星系</span>
                {quickLogins.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className={
                      'cover-chip' +
                      (coverTarget.trim().toLowerCase() === name.toLowerCase() ? ' active' : '')
                    }
                    disabled={loading}
                    onClick={() => {
                      setCoverTarget(name)
                      travel(name)
                    }}
                  >
                    <Globe2 size={13} />
                    <span title={name}>{name === visitor?.login ? `@${name}（我的）` : name}</span>
                  </button>
                ))}
              </div>
            )}
            {!webgl && (
              <div className="cover-flat-crew">
                <img src="./bird.png" alt="W 帽小鸟" />
              </div>
            )}
          </section>
          {webgl && (
            <button
              id="cabinPin"
              type="button"
              className={'cabin-pin' + (baseProx === 'cabin' ? ' near' : '')}
              style={{ display: 'none' }}
              onClick={() => changeRoom('cabin')}
            >
              <House size={14} />
              <span>{baseProx === 'cabin' ? '按 E 进入收集小屋' : '收集小屋'}</span>
              <small>{passport.unlockedCount + stamps.length + album.length}</small>
            </button>
          )}
          <div className="cover-bottom-stack">
            {webgl && (
              <div className="base-walk-hint">
                {baseProx === 'rocket' ? (
                  mobile ? (
                    '已走到登船桥 · 点上方「启航出发」登船'
                  ) : (
                    '已走到登船桥 · 按 E 立即启航出发'
                  )
                ) : mobile ? (
                  '点火箭去登船桥 · 点小屋进门 · 点小鸟互动'
                ) : (
                  <>
                    <kbd>WASD</kbd> 或点击平台移动　<kbd>空格</kbd> 跳跃　<kbd>E</kbd> 互动
                  </>
                )}
              </div>
            )}
            <div className="cover-bottom-bar" role="group" aria-label="选择宇航员小脸">
              <span className="cover-quick-label">
                <Smile size={14} />
                我的小脸
              </span>
              <div className="face-strip">
                {CUTE_FACES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={'face-dot' + (face === f.id ? ' active' : '')}
                    title={f.label}
                    aria-label={'选择小脸：' + f.label}
                    aria-pressed={face === f.id}
                    onClick={() => pickFace(f.id)}
                  >
                    <FacePreview id={f.id} />
                  </button>
                ))}
                {visitor && (
                  <button
                    type="button"
                    className={'face-dot' + (face === 'github' ? ' active' : '')}
                    title={'我的 GitHub 头像 (@' + visitor.login + ')'}
                    aria-label="使用我的 GitHub 头像"
                    aria-pressed={face === 'github'}
                    onClick={() => pickFace('github')}
                  >
                    <img src={visitor.avatar_url} alt={visitor.login} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      {phase === 'depart' && (
        <div className="depart-banner" role="status">
          <Rocket size={18} />
          <span>
            {departDest === '__home__'
              ? `${departSender ? `@${departSender.login} 正在挥手送别，` : ''}你和小鸟正乘火箭返回星港基地…`
              : departSender
                ? `@${departSender.login} 正在挥手送别，你和小鸟飞往 @${departDest} 的星系…`
                : `你和小鸟已点火启航，正飞向 @${departDest} 的星系…`}
          </span>
        </div>
      )}
      {phase !== 'cover' && phase !== 'depart' && (!uni || !ready) && !dialog && (
        <div className="loader">
          <img src="./bird.png" />
          <strong>正在寻找 {login} 的星系…</strong>
        </div>
      )}
      {current && phase !== 'cover' && phase !== 'depart' && (
        <>
          {!room && !archived && phase !== 'flight' && !poseMode && (
            <header>
              <div className="header-group">
                <button
                  className="brand"
                  aria-label={brandGoesHome ? '回到基地' : '回到星图首页'}
                  onClick={brandGoesHome ? returnToBase : () => choose(0)}
                >
                  <Logo />
                  <span>星码漫游</span>
                </button>
                <button
                  className="owner glass"
                  onClick={() => open('search')}
                  title="查看或切换 GitHub 宇宙"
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
          {phase === 'arrive' && dialog !== 'atlas' && (
            <div className="arrive-hero">
              {!webgl && <img className="returnbird" src="./bird.png" alt="" />}
              <h1>欢迎来到 {login} 的星系！</h1>
              <p>
                共 {repos.filter((o) => !o.isFork).length} 颗代码星球
                {repos.some((o) => o.isFork) ? `、${repos.filter((o) => o.isFork).length} 颗卫星` : ''}
                ，选一颗开始探索吧。
              </p>
              <div className="arrive-actions">
                <button type="button" className="gold" onClick={() => open('atlas')}>
                  <Orbit size={19} />
                  展开 3D 星图
                </button>
                <button type="button" className="pill glass" onClick={returnToBase}>
                  <House size={18} />
                  返回我的基地
                </button>
              </div>
            </div>
          )}
          {speech && (
            <>
              {!reduce && showGate && (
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
                        style={{
                          width: rad * 2.79,
                          filter:
                            'drop-shadow(0 0 ' +
                            starLight(starState(r).count ?? r.stargazerCount) * 30 +
                            'px #ffdc93)',
                        }}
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
                        {main && (starState(r).count ?? r.stargazerCount) != null && (
                          <span className="map-stars">
                            <Star size={13} fill={starState(r).starred ? 'currentColor' : 'none'} />
                            {(starState(r).count ?? r.stargazerCount)?.toLocaleString('zh-CN')}
                          </span>
                        )}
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
              <button
                aria-label="小鸟的旅行手册"
                onClick={() => open('help')}
                className="bird-button"
                style={{ width: bird.r * 1.6, height: bird.r * 2.1, left: bird.x, top: bird.y }}
              >
                {!webgl && <img key={greeting} src="./bird.png" alt="W 帽小鸟" />}
              </button>
              <div className="dock">
                <button onClick={chart}>
                  <Map />
                  <span>星图</span>
                </button>
                <button className="dock-end" onClick={endJourney}>
                  <DoorOpen />
                  <span>结束旅程</span>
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
          {(speech || (phase === 'flight' && !archived && !dialog)) && (
            <section
              key={phase === 'flight' ? 'leaving' : `map-${greeting}-${welcomeMode}`}
              className={
                'welcome ' +
                (phase === 'flight'
                  ? 'welcome-leaving'
                  : welcomeMode === 'intro'
                    ? 'welcome-intro'
                    : welcomeMode === 'return'
                      ? 'welcome-return'
                      : '')
              }
              style={{
                left: bird.x + bird.r * (mobile ? 0.88 : 0.96),
                top: bird.y - bird.r * (mobile ? 0.16 : 0.3),
              }}
            >
              <button className="chat" onClick={() => open('search')}>
                <b>
                  {isSelfGalaxy ? (
                    '欢迎回到自己的宇宙！'
                  ) : (
                    <>
                      欢迎来到 <em>{login}</em> 的宇宙！
                    </>
                  )}
                </b>
                {journey ? (
                  <span>
                    {journeyName} · 第 {journey.index + 1} 站，准备降落！
                  </span>
                ) : (
                  <span>
                    {repos.filter((o) => !o.isFork).length} 颗星球
                    {repos.some((o) => o.isFork)
                      ? '、' + repos.filter((o) => o.isFork).length + ' 颗卫星'
                      : ''}
                    ，出发吧！
                  </span>
                )}
              </button>
            </section>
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
          {phase === 'walk' && !room && !archived && !poseMode && (
            <>
              <div className="groundTop">
                {journey ? (
                  <span className="route-controls">
                    <button className="glass pill" onClick={home} aria-label={journeyName}>
                      <Compass size={17} />
                      {journeyName} · {journey.index + 1}
                    </button>
                    {nextStop >= 0 ? (
                      <button
                        className="glass pill route-next"
                        disabled={loading}
                        onClick={() => flyToStop({ route: journey.route, index: nextStop })}
                      >
                        下一站
                        <ChevronRight size={16} />
                      </button>
                    ) : (
                      <button className="glass pill" onClick={home}>
                        换条航线
                      </button>
                    )}
                  </span>
                ) : (
                  <button className="glass pill" onClick={home}>
                    <ArrowLeft size={18} />
                    返回星图
                  </button>
                )}
                <div>
                  <b>{repo.name}</b>
                  {starButton}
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
                <button
                  id="archivePin"
                  className="landmark"
                  style={{ display: 'none' }}
                  onClick={() => changeRoom('archive')}
                >
                  <House size={16} />
                  <span>档案馆</span>
                </button>
              )}
              {webgl && (
                <button
                  id="critterPin"
                  className="critter-pin"
                  style={{ display: 'none' }}
                  onClick={() => setCritterTrigger((t) => ({ seq: t.seq + 1, id: nearCritter?.id }))}
                >
                  <MessageCircle size={14} />
                  {nearCritter
                    ? `${marks[nearCritter.name]?.[2] || nearCritter.name} · ${mobile ? '点我聊聊' : '按 F 打招呼'}`
                    : '打招呼'}
                </button>
              )}
              {webgl && (
                <div
                  id="critterBubble"
                  className="critter-bubble"
                  style={{ display: 'none' }}
                  role="status"
                  onClick={() =>
                    critterSpeech && setCritterTrigger((t) => ({ seq: t.seq + 1, id: critterSpeech.id }))
                  }
                >
                  {critterSpeech && (
                    <>
                      <div className="critter-bubble-head">
                        <img src={portrait(critterSpeech.lang)} alt="" />
                        <strong>{critterSpeech.pet}</strong>
                        <span style={{ borderColor: critterSpeech.color + '88' }}>
                          {critterSpeech.meta}
                        </span>
                      </div>
                      <p>{critterSpeech.line}</p>
                    </>
                  )}
                </div>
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
                {webgl && btn('星球明信片', <Camera />, openPhotoMode)}
                {btn('分享', <Share2 />, () => open('share'))}
                {webgl && btn('回到停机坪', <LocateFixed />, reset)}
              </div>
              <div className="walktips">
                {!webgl
                  ? '当前设备使用静态星球预览'
                  : mobile
                    ? '拖动漫游 · 点伙伴互动'
                    : 'W A S D 漫游　 空格跳跃　 F 找伙伴互动　 E 进档案馆'}
                {webgl && (
                  <button onClick={() => (input.jump = performance.now())}>
                    <ArrowUp size={16} />
                    跳跃
                  </button>
                )}
              </div>
              <button className="end" onClick={endJourney}>
                <DoorOpen size={17} />
                {journey ? '回到基地' : '结束旅程'}
              </button>
            </>
          )}
          {phase === 'walk' && !archived && poseMode && (
            <>
              <div className="photo-frame" aria-hidden="true">
                <i className="pf-tl" />
                <i className="pf-tr" />
                <i className="pf-bl" />
                <i className="pf-br" />
              </div>
              {!postcard && (
                <div className="photo-bar">
                  <span className="photo-hint">
                    <Sparkles size={15} />
                    {mobile ? '拖动画面调整角度，点 − / + 缩放' : '拖动画面调整角度，滚动滚轮缩放'}
                  </span>
                  <div className="photo-actions">
                    <div className="photo-sky" role="group" aria-label="拍照天色切换">
                      {(
                        [
                          ['day', <Sun size={14} key="d" />],
                          ['dusk', <Sunset size={14} key="u" />],
                          ['night', <Moon size={14} key="n" />],
                        ] as const
                      ).map(([m, icon]) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={activeMood === m}
                          aria-label={SKY_LABELS[m]}
                          title={SKY_LABELS[m]}
                          onClick={() => setSkyOverride(m)}
                        >
                          {icon}
                          <span>{SKY_LABELS[m]}</span>
                        </button>
                      ))}
                    </div>
                    <div className="photo-zoom">
                      <button
                        type="button"
                        aria-label="拉远镜头"
                        onClick={() => zoomPhoto(-0.18)}
                        disabled={photoZoomPct <= 85}
                      >
                        <Minus size={16} />
                      </button>
                      <button type="button" title="重置拍照机位" onClick={resetPhotoCam}>
                        {photoZoomPct}%
                      </button>
                      <button
                        type="button"
                        aria-label="拉近镜头"
                        onClick={() => zoomPhoto(0.18)}
                        disabled={photoZoomPct >= 225}
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                    <button type="button" className="pill glass" onClick={() => setPoseMode(false)}>
                      退出拍照
                    </button>
                    <button type="button" className="gold" onClick={takePostcard}>
                      <Camera size={18} />
                      拍一张明信片
                    </button>
                  </div>
                </div>
              )}
              {shutterFlash && <div className="shutter-flash" aria-hidden="true" />}
              {postcard && (
                <div
                  className="shade"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) setPostcard(null)
                  }}
                >
                  <section
                    ref={modalRef}
                    className="modal panel-postcard"
                    role="dialog"
                    aria-modal="true"
                    aria-label="星球明信片预览"
                  >
                    <div className="modalhead">
                      <h2>星球明信片</h2>
                      {btn('关闭', <X />, () => setPostcard(null))}
                    </div>
                    <img className="postcard-img" src={postcard} alt={repo.name + ' 星球明信片'} />
                    <div className="postcard-actions">
                      <button type="button" className="pill glass" onClick={() => setPostcard(null)}>
                        重拍一张
                      </button>
                      <button type="button" className="gold" onClick={() => downloadPostcard()}>
                        <Download size={18} />
                        保存 PNG 明信片
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </>
          )}
          {phase === 'bye' && dialog !== 'atlas' && (
            <div className="goodbye">
              {!webgl && <img className="returnbird" src="./bird.png" alt="" />}
              <h1>下次再见，旅行者！</h1>
              <p>
                在 @{login} 的星系，本次共到访 {trip.length} 颗星球。
              </p>
              <div className="arrive-actions">
                <button className="gold" onClick={returnToBase}>
                  <House size={19} />
                  返回我的基地
                </button>
                <button
                  className="pill glass"
                  onClick={() => {
                    phaseTo('arrive', true)
                    open('atlas')
                  }}
                >
                  <Orbit size={19} />
                  重返 {login} 星图
                </button>
              </div>
            </div>
          )}
          {archived && (
            <Suspense fallback={<div className="loader">正在打开档案馆…</div>}>
              <Archive
                repo={repo}
                login={login}
                webgl={webgl}
                reduce={reduce}
                time={time}
                setTime={setTime}
                onClose={() => setTime(-1)}
                star={starButton}
                tab={archiveTab}
                onOpenRepo={visitLinkedRepo}
                crew={crew}
                onTab={setArchiveTab}
                onMeetCrew={
                  webgl
                    ? (group) => {
                        crew.setGroup(group)
                        if (room) setTime(-1)
                        else changeRoom('archive')
                      }
                    : undefined
                }
                onVisitGate={
                  webgl
                    ? (gate) => {
                        setIndoors(undefined)
                        setRiverEvent(repo.events[time])
                        input.go = { gate }
                        setTime(-1)
                      }
                    : undefined
                }
                onTravel={visitContributor}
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
      {(dialog === 'atlas' || atlasClosing || forming) && uni && current && (
        <Atlas
          forming={forming}
          closing={atlasClosing && dialog !== 'atlas'}
          origin={atlasOrigin}
          universe={uni}
          onHome={isSelfGalaxy ? returnToBase : undefined}
          current={repo}
          onChoose={(r, origin) => choose(repos.indexOf(r), origin)}
          onClose={close}
          onList={() => open('chart')}
          onStars={() => openStars()}
          seen={seen}
          stars={stars}
          reduce={reduce}
        />
      )}
      {dialog && dialog !== 'atlas' && (
        <div
          className="shade"
          onClick={(e) => {
            if (e.target === e.currentTarget && !loading && (current || phase === 'cover')) close()
          }}
        >
          <section
            ref={modalRef}
            key={dialog}
            role="dialog"
            aria-modal="true"
            aria-label={titles[dialog]}
            className={'modal panel-' + dialog + (dialog === 'constellation' ? ' panel-routes' : '')}
          >
            <div className="modalhead">
              <h2>{titles[dialog]}</h2>
              {dialog === 'collection' && webgl && phase === 'cover' && !room && (
                <button className="room-enter" onClick={() => changeRoom('cabin')}>
                  <DoorOpen size={16} />
                  进屋漫游
                </button>
              )}
              {(current || phase === 'cover') && btn('关闭', <X />, close)}
            </div>
            {dialog === 'constellation' && (
              <Suspense fallback={<p role="status">正在展开星座…</p>}>
                <StarRoutes
                  source={source}
                  viewer={visitor?.login}
                  change={setSource}
                  current={phase === 'walk' ? selectedUrl : undefined}
                  seen={seen}
                  loading={loading}
                  onChoose={flyToStop}
                  initial={journey?.route}
                  onSettings={() => open('settings')}
                  onStarMap={
                    journey && current
                      ? () => travel(login, current.name, false, { direct: true })
                      : undefined
                  }
                />
              </Suspense>
            )}
            {dialog === 'routes' && (
              <Suspense fallback={<p role="status">正在打开航线…</p>}>
                <Routes
                  initial={routeLanguage}
                  onFilter={setRouteLanguage}
                  seen={seen}
                  current={phase === 'walk' ? selectedUrl : undefined}
                  onChoose={flyToStop}
                  loading={loading}
                  onStarMap={
                    journey && current
                      ? () => travel(login, current.name, false, { direct: true })
                      : undefined
                  }
                />
              </Suspense>
            )}
            {dialog === 'search' && (
              <>
                <p>输入任意 GitHub 用户名，去看看 TA 的公开作品。</p>
                <button className="pill glass find-route" disabled={loading} onClick={() => open('routes')}>
                  <Compass size={16} />
                  热门航线
                  <ChevronRight size={15} />
                </button>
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
                      onChange={(e) => {
                        query(e.target.value)
                        if (fail) setFail('')
                      }}
                      autoCapitalize="none"
                      spellCheck={false}
                      data-initial-focus
                      maxLength={48}
                    />
                  </label>
                  <button className="gold" disabled={loading || !lookup.trim()}>
                    {loading ? '正在寻找…' : '出发'}
                    <Rocket size={18} />
                  </button>
                </form>
                {fail && (
                  <>
                    <p className="error" role="alert">
                      {fail}
                    </p>
                    {!loggedIn() && /限制了访问|限流/.test(fail) && (
                      <button
                        type="button"
                        className="token-rescue"
                        onClick={() => openTokenPanel(true, failedDestination)}
                      >
                        <KeyRound size={15} />
                        连接 GitHub Token 后重试
                        <ChevronRight size={15} />
                      </button>
                    )}
                  </>
                )}
                {recent.length > 0 && (
                  <>
                    <div className="recent-head">
                      <h3>最近访问</h3>
                      {recent.length > 1 && (
                        <button
                          type="button"
                          className="recent-clear"
                          disabled={loading}
                          onClick={() => setRecent([])}
                        >
                          清空
                        </button>
                      )}
                    </div>
                    <div className="chips">
                      {recent.map((name) => (
                        <span key={name} className="chip">
                          <button
                            type="button"
                            className="chip-go"
                            disabled={loading}
                            onClick={() => travel(name)}
                          >
                            <Globe2 size={16} />
                            {name}
                          </button>
                          <button
                            type="button"
                            className="chip-del"
                            disabled={loading}
                            aria-label={'移除最近访问 ' + name}
                            title="移除记录"
                            onClick={() => setRecent((prev) => prev.filter((it) => it !== name))}
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </>
                )}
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
                <button
                  type="button"
                  className={'token-banner' + (visitor ? ' connected' : '')}
                  disabled={loading}
                  onClick={() => openTokenPanel(true)}
                >
                  {visitor ? <ShieldCheck size={15} /> : <KeyRound size={15} />}
                  <span>
                    {visitor ? (
                      <>
                        已连接 <b>@{visitor.login}</b>
                        {quota && ` · 剩余 ${quota.remaining}/${quota.limit}`}
                      </>
                    ) : loggedIn() ? (
                      '查看 GitHub 连接'
                    ) : (
                      <>
                        游客模式 · <b>连接 GitHub Token</b> 使用个人头像和更多查询额度
                      </>
                    )}
                  </span>
                  <ChevronRight size={15} />
                </button>
              </>
            )}
            {dialog === 'chart' && (
              <>
                <div className="charttools">
                  <label className="input">
                    <Search size={19} />
                    <input
                      data-initial-focus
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
              <div className="cabin-body">
                <div className="cabin-tabs" role="tablist" aria-label="基地收集小屋分区">
                  {(
                    [
                      ['badges', '小徽章陈列室', <Award size={15} key="b" />, passport.unlockedCount],
                      ['stamps', '星系纪念章', <Globe2 size={15} key="s" />, stamps.length],
                      ['album', '星球相册本', <Images size={15} key="a" />, album.length],
                      ['species', '语言小生物', <BookOpen size={15} key="p" />, species.length],
                    ] as const
                  ).map(([id, label, icon, count]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={cabinTab === id}
                      className={'cabin-tab' + (cabinTab === id ? ' active' : '')}
                      onClick={() => {
                        setCabinTab(id)
                        setAlbumView(null)
                      }}
                    >
                      {icon}
                      <span>{label}</span>
                      <small>{count}</small>
                    </button>
                  ))}
                </div>

                {cabinTab === 'badges' && (
                  <div className="passport-card">
                    <div className="passport-stats">
                      <div>
                        <strong>{passport.universes}</strong>
                        <span>到访星系</span>
                      </div>
                      <div>
                        <strong>{passport.planets}</strong>
                        <span>着陆星球</span>
                      </div>
                      <div>
                        <strong>{album.length}</strong>
                        <span>相册明信片</span>
                      </div>
                      <div>
                        <strong>
                          {passport.speciesCount}/{passport.speciesTotal}
                        </strong>
                        <span>语言小生物</span>
                      </div>
                    </div>
                    <div className="passport-badges-head">
                      <span>
                        <Award size={15} />
                        小徽章陈列室
                      </span>
                      <small>
                        已点亮 {passport.unlockedCount} / {passport.badges.length}
                      </small>
                    </div>
                    <div className="passport-badges">
                      {passport.badges.map((b) => (
                        <div
                          key={b.id}
                          className={'pbadge pbadge-' + b.tone + (b.unlocked ? ' unlocked' : '')}
                          title={b.desc}
                        >
                          <BadgeEmblem id={b.id} tone={b.tone} unlocked={b.unlocked} />
                          <strong>{b.title}</strong>
                          <span className="pbadge-desc">{b.desc}</span>
                          <small>{b.unlocked ? '已点亮' : b.progress}</small>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {cabinTab === 'stamps' && (
                  <div className="stamps-section">
                    {stamps.length > 0 ? (
                      <div className="stamps-grid">
                        {stamps.map((s) => (
                          <div key={s.login} className={'stamp-card stamp-' + s.theme}>
                            <button
                              type="button"
                              className="stamp-go"
                              onClick={() => {
                                open(null)
                                setCoverTarget(s.login)
                                travel(s.login)
                              }}
                            >
                              <img
                                src={s.avatarUrl}
                                alt=""
                                onError={(e) => {
                                  e.currentTarget.src = './bird.png'
                                }}
                              />
                              <div className="stamp-info">
                                <strong>@{s.login}</strong>
                                <span>
                                  {s.totalRepos && s.totalRepos >= s.visitedRepos
                                    ? `${s.totalRepos} 颗星球 · `
                                    : ''}
                                  已踏足 {s.visitedRepos} 颗
                                </span>
                                <small>
                                  印章日期 {new Date(s.lastVisitAt).toLocaleDateString('zh-CN')}
                                </small>
                              </div>
                            </button>
                            <button
                              type="button"
                              className="stamp-del"
                              aria-label={'移除星系纪念章 ' + s.login}
                              title="移除纪念章"
                              onClick={() => setStamps((prev) => prev.filter((it) => it.login !== s.login))}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="cabin-empty">
                        还没有星系纪念章。从星港启航拜访第一位 GitHub 创作者，就能盖下第一枚纪念印章！
                      </p>
                    )}
                  </div>
                )}

                {cabinTab === 'album' && (
                  <div className="album-section">
                    {albumView ? (
                      <div className="album-lightbox">
                        <img src={albumView.dataUrl} alt={albumView.repoName} className="postcard-img" />
                        <div className="album-light-meta">
                          <strong>
                            {albumView.repoName} · @{albumView.owner}
                          </strong>
                          <small>{new Date(albumView.createdAt).toLocaleString('zh-CN')}</small>
                        </div>
                        <div className="postcard-actions">
                          <button type="button" className="pill glass" onClick={() => setAlbumView(null)}>
                            返回相册本
                          </button>
                          <button
                            type="button"
                            className="pill glass"
                            onClick={() => removeAlbumItem(albumView.id)}
                          >
                            <Trash2 size={16} />
                            删除
                          </button>
                          <button
                            type="button"
                            className="gold"
                            onClick={() => downloadPostcard(albumView.dataUrl, albumView.repoName)}
                          >
                            <Download size={17} />
                            下载 PNG
                          </button>
                        </div>
                      </div>
                    ) : album.length > 0 ? (
                      <div className="album-grid">
                        {album.map((p) => (
                          <div key={p.id} className="album-card">
                            <button type="button" className="album-thumb" onClick={() => setAlbumView(p)}>
                              <img src={p.dataUrl} alt={p.repoName} />
                            </button>
                            <div className="album-foot">
                              <div>
                                <strong>{p.repoName}</strong>
                                <small>
                                  @{p.owner} · {new Date(p.createdAt).toLocaleDateString('zh-CN')}
                                </small>
                              </div>
                              <button
                                type="button"
                                className="stamp-del"
                                aria-label={'删除相片 ' + p.repoName}
                                onClick={() => removeAlbumItem(p.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="cabin-empty">
                        星球相册本还是空的。着陆到任意星球后点击拍照按钮拍下明信片，会自动珍藏在这里！
                      </p>
                    )}
                  </div>
                )}

                {cabinTab === 'species' && (
                  <>
                    <p>已遇见 {species.length} 种语言小生物，每次降落新语言星球都会点亮对应的伙伴。</p>
                    <div className="species">
                      {[...new Set([...species, ...Object.keys(marks)])].map((name) => (
                        <div
                          key={name}
                          className={'species-card' + (species.includes(name) ? ' found' : '')}
                        >
                          <img src={portrait(name)} alt="" />
                          <strong>{name}</strong>
                          <small>{species.includes(name) ? marks[name]?.[2] || '星尘' : '等待遇见'}</small>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
            {dialog === 'settings' && (
              <>
                <div className="setting-faces">
                  <div className="setting-faces-head">
                    <span>
                      <Smile size={16} />
                      宇航员小脸
                    </span>
                    <small>
                      {face === 'github'
                        ? 'GitHub 头像'
                        : CUTE_FACES.find((f) => f.id === face)?.label || '呆萌小机'}
                    </small>
                  </div>
                  <div className="face-strip">
                    {CUTE_FACES.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={'face-dot' + (face === f.id ? ' active' : '')}
                        title={f.label}
                        aria-label={'切换小脸：' + f.label}
                        aria-pressed={face === f.id}
                        onClick={() => pickFace(f.id)}
                      >
                        <FacePreview id={f.id} />
                      </button>
                    ))}
                    {visitor && (
                      <button
                        type="button"
                        className={'face-dot' + (face === 'github' ? ' active' : '')}
                        title={'我的 GitHub 头像 (@' + visitor.login + ')'}
                        aria-label="切换为我的 GitHub 头像"
                        aria-pressed={face === 'github'}
                        onClick={() => pickFace('github')}
                      >
                        <img src={visitor.avatar_url} alt={visitor.login} />
                      </button>
                    )}
                  </div>
                </div>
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
                <button className="setting" onClick={() => open('routes')}>
                  热门航线
                  <Compass size={20} />
                </button>
                <button className="setting" onClick={() => openStars(true)}>
                  我的星座
                  <Telescope size={20} />
                </button>
                {phase !== 'cover' && !isSelfGalaxy && (
                  <button className="setting" onClick={() => openStars()}>
                    同好航线
                    <Star size={20} />
                  </button>
                )}
                <button className="setting" onClick={() => openTokenPanel(false)}>
                  <span className="setting-label">
                    {visitor
                      ? 'GitHub Token 授权 · @' + visitor.login
                      : loggedIn()
                        ? 'GitHub 连接'
                        : 'GitHub Token 授权'}
                    {visitor && (
                      <small className="setting-sub">
                        GitHub 直连
                        {quota ? ` · 剩余 ${quota.remaining}/${quota.limit}` : ''}
                      </small>
                    )}
                  </span>
                  <KeyRound size={19} />
                </button>
                {phase !== 'cover' && (
                  <button
                    className="setting"
                    onClick={() => {
                      open(null)
                      setTime(-1)
                      endJourney()
                    }}
                  >
                    结束旅程
                    <DoorOpen size={19} />
                  </button>
                )}
              </>
            )}
            {dialog === 'login' && (
              <div className="token-panel">
                {visitor && !replacing ? (
                  <>
                    <div className="token-profile">
                      <img src={visitor.avatar_url} alt={visitor.login} className="token-avatar" />
                      <div className="token-profile-info">
                        <b>@{visitor.login}</b>
                        <span>
                          GitHub 直连{tokenRemembered() ? ' · 已记住在此浏览器' : ' · 仅本次会话'}
                        </span>
                        {quota && (
                          <small>
                            当前 API 剩余额度：{quota.remaining} / {quota.limit}
                            {quota.resetAt > Date.now()
                              ? `（约 ${Math.max(1, Math.ceil((quota.resetAt - Date.now()) / 60000))} 分钟后重置）`
                              : ''}
                          </small>
                        )}
                      </div>
                    </div>
                    <p className="token-note">
                      <ShieldCheck size={14} />
                      {starPermission() === 'read'
                        ? '当前 Token 可以浏览。要直接 Star 请换用有 Starring 读写权限的 Token。'
                        : starPermission() === 'write'
                          ? '已获得 Star 读写权限。'
                          : '直接 Star 需要 Starring 读写权限，浏览不受影响。'}
                    </p>
                    <button
                      className="token-change"
                      onClick={() => {
                        setReplacing(true)
                        setTokenRemember(false)
                      }}
                    >
                      <KeyRound size={14} />
                      更换 Token
                    </button>
                    <div className="token-actions">
                      <button
                        type="button"
                        className="gold"
                        onClick={() => {
                          open(null)
                          travel(visitor.login)
                        }}
                      >
                        <Rocket size={17} />
                        逛逛我的宇宙
                      </button>
                      <button type="button" className="pill glass" onClick={disconnect}>
                        <LogOut size={17} />
                        清除 Token
                      </button>
                    </div>
                  </>
                ) : loggedIn() && !replacing ? (
                  <>
                    <p role="status">
                      {tokenBusy
                        ? '正在验证 GitHub 账号…'
                        : '暂时无法获取账号信息。你可以重新验证，或断开连接后以游客身份继续。'}
                    </p>
                    <div className="token-actions">
                      <button type="button" className="gold" onClick={restoreVisitor} disabled={tokenBusy}>
                        <RefreshCw size={17} />
                        重新验证
                      </button>
                      <button type="button" className="pill glass" onClick={disconnect}>
                        <LogOut size={17} />
                        断开连接
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="token-step">
                      <div className="token-step-head">
                        <span className="token-badge">1</span>
                        <b>在 GitHub 创建个人访问令牌</b>
                      </div>
                      <p>
                        已预填账户权限 Starring（读写），可在星球上直接 Star 或取消 Star。仓库访问保持
                        Public repositories 即可。已有只读 Token 也能浏览。
                      </p>
                      <div className="token-links">
                        <a className="token-link" href={TOKEN_CREATE_URL} target="_blank" rel="noreferrer">
                          {github()}
                          在 GitHub 创建 Token
                          <ExternalLink size={14} />
                        </a>
                      </div>
                    </div>
                    <form className="token-form" onSubmit={submitToken}>
                      <div className="token-step-head">
                        <span className="token-badge">2</span>
                        <b>粘贴 Token</b>
                      </div>
                      <label className="input token-input">
                        <KeyRound size={17} />
                        <input
                          aria-label="GitHub Personal Access Token"
                          type={tokenShow ? 'text' : 'password'}
                          placeholder="粘贴 ghp_... 或 github_pat_..."
                          value={tokenInput}
                          disabled={tokenBusy}
                          aria-invalid={!!tokenErr}
                          aria-describedby={tokenErr ? 'token-error' : 'token-note'}
                          onChange={(e) => {
                            setTokenInput(e.target.value)
                            if (tokenErr) setTokenErr('')
                          }}
                          autoComplete="off"
                          spellCheck={false}
                          data-initial-focus={mobile ? undefined : true}
                        />
                        <button
                          type="button"
                          className="token-eye"
                          aria-label={tokenShow ? '隐藏 Token' : '显示 Token'}
                          title={tokenShow ? '隐藏 Token' : '显示 Token'}
                          onClick={() => setTokenShow((v) => !v)}
                        >
                          {tokenShow ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </label>
                      <label className="token-check">
                        <input
                          type="checkbox"
                          checked={tokenRemember}
                          disabled={tokenBusy}
                          onChange={(e) => setTokenRemember(e.target.checked)}
                        />
                        <span>在此浏览器记住 Token（仅限私人设备）</span>
                      </label>
                      {tokenErr && (
                        <p className="error" id="token-error" role="alert">
                          {tokenErr}
                        </p>
                      )}
                      <p className="token-note" id="token-note">
                        <ShieldCheck size={14} />
                        {tokenRemember
                          ? 'Token 会保存在此浏览器的本地存储中，可随时在旅行设置中清除。'
                          : '默认仅在当前会话保存 Token，浏览器直接连接 api.github.com。'}
                      </p>
                      <div className="token-actions">
                        <button type="submit" className="gold" disabled={tokenBusy || !tokenInput.trim()}>
                          <ShieldCheck size={17} />
                          {tokenBusy ? '正在验证…' : tokenReturn.retry ? '连接并重试' : '验证并连接'}
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </div>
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
                <p>
                  我是戴着 W 帽子的小鸟！在基地输入 GitHub
                  用户名，我就陪你去探索这位创作者的星系。也可以从「热门航线」挑一颗新星球直接着陆。
                </p>
                <p>
                  选好星球后点「着陆探索」，跟语言小生物打个招呼，拍张星球明信片。点「进入档案馆」或按 E
                  {webgl
                    ? ' 进屋，再点展台翻看 README、仓库时间线和贡献者名单。'
                    : ' 翻看 README、仓库时间线和贡献者名单。'}
                </p>
                <p>
                  爱心只收藏到本机。Star 会同步到 GitHub，需在旅行设置中连接有 Starring 读写权限的
                  Token。基地的「我的星座」可以重访已 Star
                  的公开项目，在其他人的星图里点「同好航线」还能找出共同 Star。
                </p>
                {webgl && (
                  <p>
                    点基地或星球上的小屋进门。拖动转视角，点地板走动，靠近展品按 E
                    查看。档案馆里点「近看同伴」就能看贡献者传星星，点铭牌还能去他们的星系串门。
                  </p>
                )}
                <p>
                  结束旅程回到你的基地后，打开右上角「收集小屋」，就能翻看所有小徽章、小星系纪念章与星球相册本。
                </p>
                {journey ? (
                  <button className="gold" onClick={openJourney}>
                    <Compass size={18} />
                    {journeyName}
                  </button>
                ) : uni && phase !== 'cover' ? (
                  <button className="gold" onClick={chart}>
                    <Compass size={18} />
                    打开星图
                  </button>
                ) : (
                  <button className="gold" onClick={close}>
                    <Rocket size={18} />
                    回到基地启航
                  </button>
                )}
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
