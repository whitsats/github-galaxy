import { Canvas, events, useFrame, useThree } from '@react-three/fiber'
import {
  lazy,
  Suspense,
  useCallback,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react'
import { entryMs, type RoomVisit } from './room'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { LiveMiniature } from './LiveMiniature'
import { Walkers, useCrew } from './Walkers'
import { Rivers } from './Rivers'
import { riverSegments } from './streams'
import { prepareWorld, type WorldModel } from './worldBuilder'
import { archiveBase, archiveDoor } from './planets'
import { Contact, Friends, Records } from './Habitat'
import {
  allObstacles,
  arrivalRotation,
  landingPad,
  locals,
  meetAt,
  type LandingPad,
  type Resident,
} from './sites'
import { resolveOnSphere, slideOnSphere, walkerRadius, type SlideMemory } from './collision'
import { walkerSpot } from './footing'
import { BASE_CABIN_POS, BASE_PAD_X, HOST_PAD_X, createBasePort, createPort } from './spaceport'
import { distantPlanet, glowTexture, luckyStar, release, v } from './galaxy'
import { createAstronaut, createShip, createBird } from './mascots'
import { gestureAt } from './gestures'
import { arriveAt, clamp, departAt, easeInterval, flightAt, type UI, type Phase } from './layout'
import { planetScale, starLight, themeOf, type Repo, type Theme } from './model'
import { starState } from './api'
import { starShape } from './mascotGeometry'
import type { SkyMood } from './critterTalk'
import { sound } from './sound'

const Interior = lazy(() => import('./Interior'))

export type Motion = {
  keys: Set<string>
  dx: number
  dy: number
  jump: number
  yaw: number
  pitch: number
  start: number
  reset: number
  dir: number
  walk: number
  nearArchive?: boolean
  entryX?: number
  entryY?: number
  roomYaw?: number
  roomPitch?: number
  go?: number | { gate: number }
}
export type PhotoCam = {
  /** 360-degree orbit angle around the astronauts' surface up normal (rad). */
  yaw: number
  /** Above-ground pitch tilt in [-0.34, +0.40] rad (+ = lower heroic angle, safely above surface). */
  pitch: number
  /** Close-up zoom multiplier in [0.85, 2.25]. */
  zoom: number
}
export type SceneProps = {
  ui: UI
  snapshot?: boolean
  greeting: number
  paused: boolean
  repos: (Repo | undefined)[]
  phase: Phase
  phaseStart: number
  input: Motion
  avatar: string
  visitor?: string
  isSelfGalaxy?: boolean
  /** Previous universe host standing on the Star Port to wave you off on cover / depart. */
  sender?: { login: string; avatarUrl: string } | null
  /** Timestamp of the latest face pick so the Base astronaut plays a happy showcase bounce. */
  facePop?: number
  /** Clicking the 3D 收集小屋 on the Base Star Port opens the Collection Cabin modal. */
  onOpenCabin?: () => void
  onOpenArchive?: () => void
  room?: RoomVisit
  /** Clicking the W-cap bird on the Base Star Port plays a friendly greeting. */
  onBaseBirdTap?: () => void
  /** Notifies parent when the walking Base astronaut is close to the Cabin or Rocket. */
  onBaseProximity?: (spot: 'cabin' | 'rocket' | null) => void
  reduce: boolean
  time: number
  riverTime: number
  low: boolean
  skyMood?: SkyMood
  poseMode?: boolean
  photoCam?: MutableRefObject<PhotoCam>
  captureRef?: MutableRefObject<(() => HTMLCanvasElement | null) | null>
  critterTrigger?: { seq: number; id?: string }
  activeCritterId?: string | null
  onCritterHello?: (resident: { id: string; name: string; langIndex: number }) => void
  onCritterFar?: () => void
  onNearCritter?: (resident: { id: string; name: string } | null) => void
  onReady: () => void
}

type PadBeacon = {
  ready: boolean
  docked: boolean
  worldPos: T.Vector3
  worldUp: T.Vector3
  worldQuat: T.Quaternion
  worldScale: number
}

const { sin, cos, PI } = Math
const SHIP_LANDED_SCALE = 0.142
const SHIP_BASE_LIFT = 0.9
const SHIP_UPRIGHT = new T.Quaternion().setFromEuler(new T.Euler(0, 0, PI / 2))

function useModel<TObj extends T.Object3D>(make: () => TObj, deps: any[]) {
  const m = useMemo(make, deps)
  useEffect(() => () => release(m), [m])
  return m
}

function setShipFlame(ship: T.Group, power: number, t: number) {
  const flame = ship.userData.flame as T.Group | undefined
  if (!flame) return
  const visible = power > 0.02
  flame.visible = visible
  if (!visible) return
  const flicker = 1 + 0.13 * sin(t * 42) + 0.07 * cos(t * 67)
  flame.scale.set(power * flicker, 0.72 + 0.28 * power, 0.72 + 0.28 * power)
}

const SKY_PRESETS: Record<
  SkyMood,
  {
    hemiSky: T.Color
    hemiGround: T.Color
    hemiInt: number
    sunColor: T.Color
    sunPos: T.Vector3
    sunInt: number
    rimColor: T.Color
    rimInt: number
    envInt: number
  }
> = {
  day: {
    hemiSky: new T.Color('#fff7f2'),
    hemiGround: new T.Color('#d1bfea'),
    hemiInt: 1.35,
    sunColor: new T.Color('#fff0d8'),
    sunPos: new T.Vector3(-3300, 5000, 4000),
    sunInt: 2.3,
    rimColor: new T.Color('#b6ceff'),
    rimInt: 2.35,
    envInt: 0.32,
  },
  dusk: {
    hemiSky: new T.Color('#ffd3b0'),
    hemiGround: new T.Color('#7f64aa'),
    hemiInt: 1.18,
    sunColor: new T.Color('#ff9d5c'),
    sunPos: new T.Vector3(-4800, 2900, 3600),
    sunInt: 2.4,
    rimColor: new T.Color('#9fb2ff'),
    rimInt: 1.95,
    envInt: 0.28,
  },
  night: {
    hemiSky: new T.Color('#96b9ff'),
    hemiGround: new T.Color('#2c2859'),
    hemiInt: 0.96,
    sunColor: new T.Color('#b6d6ff'),
    sunPos: new T.Vector3(-2400, 5400, 3200),
    sunInt: 1.55,
    rimColor: new T.Color('#7ceaff'),
    rimInt: 2.55,
    envInt: 0.24,
  },
}

function Lights({ span, low, mood }: { span: number; low: boolean; mood: SkyMood }) {
  const { gl, scene } = useThree()
  const hemi = useRef<T.HemisphereLight>(null!)
  const sun = useRef<T.DirectionalLight>(null!)
  const rim = useRef<T.DirectionalLight>(null!)
  useEffect(() => {
    const room = new RoomEnvironment(),
      pmrem = new T.PMREMGenerator(gl)
    const target = pmrem.fromScene(room, 0.04)
    scene.environment = target.texture
    scene.environmentIntensity = 0.32
    pmrem.dispose()
    room.dispose()
    return () => {
      scene.environment = null
      target.dispose()
    }
  }, [gl, scene])
  useFrame((_, dt) => {
    const p = SKY_PRESETS[mood]
    const k = 1 - Math.exp(-Math.min(dt, 0.056) * 4.5)
    if (hemi.current) {
      hemi.current.color.lerp(p.hemiSky, k)
      hemi.current.groundColor.lerp(p.hemiGround, k)
      hemi.current.intensity += (p.hemiInt - hemi.current.intensity) * k
    }
    if (sun.current) {
      sun.current.color.lerp(p.sunColor, k)
      sun.current.position.lerp(p.sunPos, k)
      sun.current.intensity += (p.sunInt - sun.current.intensity) * k
    }
    if (rim.current) {
      rim.current.color.lerp(p.rimColor, k)
      rim.current.intensity += (p.rimInt - rim.current.intensity) * k
    }
    scene.environmentIntensity += (p.envInt - scene.environmentIntensity) * k
  })
  return (
    <>
      <hemisphereLight ref={hemi} args={['#fff7f2', '#d1bfea', 1.35]} />
      <directionalLight
        ref={sun}
        color="#fff0d8"
        position={[-3300, 5000, 4000]}
        intensity={2.3}
        castShadow={!low}
        shadow-bias={-0.000055}
        shadow-normalBias={0.75}
        shadow-radius={2}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-span}
        shadow-camera-right={span}
        shadow-camera-top={span}
        shadow-camera-bottom={-span}
        shadow-camera-near={300}
        shadow-camera-far={12000}
      />
      <directionalLight ref={rim} color="#b6ceff" position={[3, 1.6, -3]} intensity={2.35} />
    </>
  )
}

const moteGeo = new T.OctahedronGeometry(0.015, 0)

// One draw call for the glow's stars, independent of terrain and collision geometry.
function Starlight({ level, reduce, low }: { level: number; reduce: boolean; low: boolean }) {
  const n = Math.ceil(level * (low ? 16 : 54))
  const mesh = useRef<T.InstancedMesh>(null!)
  const shape = useMemo(() => starShape(1, 4, 0.32), [])
  useLayoutEffect(() => {
    const dummy = new T.Object3D()
    for (let i = 0; i < n; i++) {
      const theta = i * 2.39996,
        r = 1.13 + ((i * 19) % 31) * 0.009
      dummy.position.set(cos(theta) * r, sin(theta) * r, -0.38)
      dummy.scale.setScalar(i % 6 === 0 ? 0.036 : 0.009 + 0.007 * (i % 3))
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  }, [n])
  useFrame(({ clock }) => {
    mesh.current.rotation.z = reduce ? 0 : clock.elapsedTime * 0.025
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, n]} frustumCulled={false}>
      <shapeGeometry args={[shape]} />
      <meshBasicMaterial color="#ffe9a2" transparent opacity={0.85} depthWrite={false} />
    </instancedMesh>
  )
}

function RoofStar({
  house,
  from,
  litAt,
  reduce,
  close,
}: {
  house: T.Vector3
  from: T.Vector3
  litAt?: number
  reduce: boolean
  close: boolean
}) {
  const star = useModel(luckyStar, [])
  const group = useRef<T.Group>(null!)
  const shine = useRef<T.Sprite>(null!)
  const halo = useMemo(glowTexture, [])
  const origin = useMemo(() => from.clone().normalize(), [litAt])
  useFrame(({ clock, camera }) => {
    const body = group.current
    if (!body.parent) return
    const t = reduce ? 0 : clock.elapsedTime
    const elapsed = litAt == null || reduce ? 3 : (performance.now() - litAt) / 1000
    const progress = easeInterval(elapsed, 0, 0.85)
    body.position
      .copy(origin)
      .lerp(house, progress)
      .normalize()
      .multiplyScalar(1.18 + 0.48 * progress + 0.28 * sin(PI * progress) + 0.018 * sin(2 * t))
    body.parent.getWorldQuaternion(body.quaternion).invert().multiply(camera.quaternion)
    star.rotation.y = t === 0 ? 0 : sin(t * 1.5) * 0.37 + 2 * PI * progress
    const flash = sin(PI * clamp((elapsed - 0.6) / 0.8))
    body.scale.setScalar((close ? 0.063 : 0.084) + 0.014 * flash)
    shine.current.scale.setScalar(4 + 5 * flash)
  })
  return (
    <group ref={group}>
      <primitive object={star} />
      <sprite ref={shine}>
        <spriteMaterial
          map={halo}
          color="#ffd66f"
          transparent
          opacity={0.83}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </sprite>
    </group>
  )
}

function MicroClimate({
  theme,
  mood,
  reduce,
  low,
}: {
  theme: Theme
  mood: SkyMood
  reduce: boolean
  low: boolean
}) {
  const count = low ? 16 : 32
  const meshRef = useRef<T.InstancedMesh>(null!)
  const dummy = useMemo(() => new T.Object3D(), [])
  const motes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / count)
        const theta = i * 2.39996323
        return {
          phi,
          theta,
          alt: 1.055 + ((i * 37) % 19) * 0.0095,
          speed: 0.12 + ((i * 17) % 11) * 0.018,
          phase: i * 1.41,
          size: 0.65 + ((i * 29) % 10) * 0.08,
        }
      }),
    [count],
  )
  const tint =
    theme === 'ice'
      ? mood === 'night'
        ? '#9cf2ff'
        : '#eef9ff'
      : theme === 'peach'
        ? mood === 'dusk'
          ? '#ffd89a'
          : '#ffcce6'
        : mood === 'day'
          ? '#fff6c2'
          : '#d4ff7a'
  const baseOpacity =
    theme === 'forest' && mood === 'day' ? 0.42 : mood === 'night' ? 0.88 : mood === 'dusk' ? 0.72 : 0.66

  useFrame(({ clock }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const t = reduce ? 0 : clock.elapsedTime
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i]
      const a = m.theta + t * m.speed * (theme === 'ice' ? 0.6 : 1)
      const p =
        theme === 'ice' ? ((m.phi + t * 0.18) % (PI - 0.25)) + 0.12 : m.phi + sin(t * 0.75 + m.phase) * 0.08
      const r = m.alt + sin(t * 1.4 + m.phase) * 0.018
      const s = Math.sin(p)
      dummy.position.set(r * s * cos(a), r * cos(p), r * s * sin(a))
      dummy.rotation.set(t * 0.9 + i, t * 1.1, i)
      const pulse = 0.55 + 0.45 * sin(t * (mood === 'night' ? 2.6 : 1.7) + m.phase)
      dummy.scale.setScalar(m.size * (0.65 + 0.5 * pulse))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} args={[moteGeo, undefined, count]} frustumCulled={false}>
      <meshBasicMaterial color={tint} transparent opacity={baseOpacity} depthWrite={false} />
    </instancedMesh>
  )
}

function Backdrop({ props }: { props: SceneProps }) {
  const { ui, reduce, phase, phaseStart, time } = props
  const back = useRef<T.Group>(null!)
  const amount = useRef(1)
  const { w, h, mobile } = ui
  const saturn = useModel(() => distantPlanet('#6056af', '#e7aeff'), [])
  const stars = useMemo(() => Array.from({ length: 4 }, luckyStar), [])
  useEffect(() => () => stars.forEach(release), [stars])
  useFrame(({ clock }, dt) => {
    const target =
      (phase === 'map' ||
        phase === 'cover' ||
        phase === 'depart' ||
        phase === 'arrive' ||
        phase === 'bye') &&
      time < 0
        ? 1
        : 0
    amount.current =
      phase === 'flight'
        ? flightAt(performance.now() - phaseStart).orbit
        : T.MathUtils.damp(amount.current, target, 7, reduce ? 10 : dt)
    back.current.visible = amount.current > 0.01
    back.current.position.y = (1 - amount.current) * h * 0.29
    back.current.scale.setScalar(amount.current)
    if (!reduce)
      stars.forEach((s, i) => {
        s.rotation.set(0.27, sin(i + clock.elapsedTime * 0.43) * 0.61, i * 2 + 0.23)
        s.position.y = h * (0.5 - [0.629, 0.18, 0.576, 0.765][i]) + cos(i + clock.elapsedTime) * 3
      })
  })
  return (
    <group ref={back} position={[0, 0, -1200]}>
      <primitive
        object={saturn}
        scale={mobile ? 14 : h * 0.037}
        position={[w * (mobile ? -0.39 : -0.34), h * 0.31, 0]}
        rotation={[0, 0, 0.39]}
      />
      {[
        [0.098, 0.629, 12],
        [0.756, 0.18, 11],
        [0.925, 0.576, 15],
        [0.403, 0.765, 8],
      ].map(([x, y, r], i) => (
        <primitive
          key={i}
          object={stars[i]}
          position={[(x - 0.5) * w, (0.5 - y) * h, 0]}
          scale={r * Math.min(1.6, h / 830) * (mobile ? 0.67 : 1)}
        />
      ))}
    </group>
  )
}

function padBasis(pad: LandingPad) {
  const n = pad.dir.clone().normalize()
  const z = new T.Vector3(1, 0, 0).cross(n)
  if (z.lengthSq() < 1e-6) z.set(0, 0, 1).cross(n)
  z.normalize()
  const x = n.clone().cross(z).normalize()
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, n, z))
}

function LandedShip({
  ship,
  pad,
  padQuat,
  docked,
  touchdown,
  contact,
  interactive,
}: {
  ship: T.Group
  pad: LandingPad
  padQuat: T.Quaternion
  docked: React.RefObject<boolean>
  touchdown: React.RefObject<number>
  contact: React.RefObject<number>
  interactive: boolean
}) {
  const pivot = useRef<T.Group>(null!)
  const body = useRef<T.Group>(null!)
  const puff = useRef<T.Mesh<T.RingGeometry, T.MeshBasicMaterial>>(null!)
  const revStart = useRef(-10000)
  const shadow = useRef<T.MeshBasicMaterial>(null!)
  useFrame(({ clock }) => {
    if (!pivot.current || !body.current) return
    const shown = !!docked.current
    pivot.current.visible = shown || contact.current > 0
    body.current.visible = shown
    shadow.current.opacity = 0.6 * contact.current
    if (!shown) puff.current.visible = false
    if (!shown) return
    const t = clock.elapsedTime
    const td = touchdown.current ?? 1
    const revElapsed = (performance.now() - revStart.current) / 1100
    const revving = revElapsed >= 0 && revElapsed < 1

    // Gentle landing compression bounce OR playful engine rev hop + rumble on click.
    const bounce = td < 1 ? sin(td * PI) * 0.085 : 0
    const revHop = revving ? sin(revElapsed * PI) * 0.22 : 0
    shadow.current.opacity /= 1 + 4 * revHop
    const rumble = revving ? sin(t * 72) * 0.026 * (1 - revElapsed) : 0
    body.current.position.set(rumble, revHop, rumble * 0.7)
    body.current.scale.set(1 + bounce * 0.48, 1 - bounce, 1 + bounce * 0.48)
    setShipFlame(ship, revving ? sin(revElapsed * PI) * 1.12 : 0, t)

    if (puff.current) {
      const puffU = revving ? revElapsed : td > 0.01 && td < 0.99 ? td : -1
      const puffOn = puffU >= 0
      puff.current.visible = puffOn
      if (puffOn) {
        const s = 0.68 + puffU * (revving ? 1.85 : 1.48)
        puff.current.scale.setScalar(s)
        puff.current.material.opacity = (1 - puffU) * (1 - puffU) * (revving ? 0.68 : 0.56)
      }
    }
  })
  return (
    <group
      ref={pivot}
      visible={false}
      position={pad.dir.clone().multiplyScalar(pad.floor)}
      quaternion={padQuat}
      scale={SHIP_LANDED_SCALE}
      onClick={
        interactive
          ? (e) => {
              e.stopPropagation()
              revStart.current = performance.now()
              sound.playRocketRev()
            }
          : undefined
      }
      onPointerOver={
        interactive
          ? (e) => {
              e.stopPropagation()
              document.body.style.cursor = 'pointer'
            }
          : undefined
      }
      onPointerOut={
        interactive
          ? () => {
              document.body.style.cursor = ''
            }
          : undefined
      }
    >
      <Contact size={1.62} materialRef={shadow} />
      <mesh ref={puff} visible={false} rotation-x={-PI / 2} position-y={0.05}>
        <ringGeometry args={[0.56, 0.92, 32]} />
        <meshBasicMaterial color="#fff6e6" transparent opacity={0} depthWrite={false} />
      </mesh>
      <group ref={body}>
        <primitive object={ship} position={[0, SHIP_BASE_LIFT, 0]} rotation={[0, 0, PI / 2]} />
      </group>
    </group>
  )
}

type WorldProps = {
  props: SceneProps
  repo: Repo
  slot: number
  crew: ReturnType<typeof useCrew>
  landedShip: T.Group
  beacon: React.RefObject<PadBeacon>
  retiring?: boolean
}

// Keep the last mesh alive while more precise language data is being built.
// The scene key is independent of archive records, camera mode and slot.
function World(args: WorldProps) {
  const {
    repo,
    slot,
    props: { low },
  } = args
  const [built, setBuilt] = useState<{ model: WorldModel; recipe: Repo }>()
  const signature = JSON.stringify([
    repo.url,
    repo.isFork,
    !!repo.isEmpty,
    themeOf(repo),
    repo.languages.map((l) => [l.name, l.color, repo.bytes ? l.size / repo.bytes : 1]),
  ])
  useEffect(
    () => prepareWorld(repo, low, slot === 1, (model) => setBuilt({ model, recipe: repo })),
    [signature, low],
  )
  useEffect(
    () => () => {
      if (built) {
        release(built.model.planet)
        release(built.model.undergrowth)
      }
    },
    [built],
  )
  if (!built) return null
  return <Landscape {...args} {...built} />
}

function Landscape({
  props,
  repo,
  slot,
  crew,
  landedShip,
  beacon,
  retiring,
  model,
  recipe,
}: WorldProps & { model: WorldModel; recipe: Repo }) {
  const { ui, phase, phaseStart, input, reduce, time } = props
  const main = slot === 1 && !retiring,
    pos = ui.slots[slot],
    h = ui.h,
    w = ui.w
  const { planet, undergrowth } = model
  const theme = themeOf(recipe)
  // Reframe the single traveler without changing the landing pad, collision
  // checks or guided walks, all of which use the same reserved surface spot.
  const soloOffset = useMemo(
    () => (props.isSelfGalaxy ? walkerSpot(theme, false).x : 0),
    [props.isSelfGalaxy, theme],
  )
  const pad = useMemo(() => (main ? landingPad(recipe, planet) : null), [planet, main])
  const padQuat = useMemo(() => (pad ? padBasis(pad) : null), [pad])
  const cluster = useMemo(
    () => locals(recipe, planet, pad ?? undefined, main ? undefined : 5),
    [planet, pad, main],
  )
  const halo = useMemo(glowTexture, [])
  const visitCursor = useRef<Record<number, number>>({})

  // Expose every placed critter as a real spherical obstacle for walkers and rivers
  // (slightly tighter than full placement aura so characters glide past small mascots naturally).
  useEffect(() => {
    visitCursor.current = {}
    planet.userData.critters = cluster.map((c) => ({ center: c.dir, radius: c.radius * 0.84 }))
    return () => {
      planet.userData.critters = undefined
      planet.userData.shipObstacle = undefined
    }
  }, [planet, cluster])

  const ref = useRef<T.Group>(null!),
    terrain = useRef<T.Group>(null!)
  const house = useMemo(() => archiveBase(theme), [theme])
  const door = useMemo(() => archiveDoor(theme), [theme])
  const initR = main ? pos.r * planetScale(repo) * 0.68 : 0
  const offset = useRef({ x: pos.x + (slot - 1) * w * 0.12, y: pos.y, r: initR, z: main ? 0 : -500 })
  const growth = useRef(1)
  const shown = useRef(false)
  const touchdownRef = useRef(1)
  const padContact = useRef(0)
  const dockedRef = useRef(false)
  const reactTimes = useRef<Record<string, number>>({})
  const { count = repo.stargazerCount, starred, litAt } = starState(repo)
  const light = starLight(count)
  useEffect(() => {
    if (!main || !litAt || reduce || performance.now() - litAt > 1300) return
    for (const resident of cluster) reactTimes.current[resident.id] = litAt + 380
  }, [litAt, cluster, main, reduce])
  const crewPosRef = useRef({ explorer: v(0, 1, 0), pilot: v(0.15, 0.98, 0).normalize(), ready: false })
  const nearIdRef = useRef<string | null>(null)
  const pendingTalkRef = useRef<string | null>(null)
  const lastTriggerSeq = useRef(0)
  const triggerCritter = useCallback(
    (resident: Resident) => {
      reactTimes.current[resident.id] = performance.now()
      props.onCritterHello?.({ id: resident.id, name: resident.name, langIndex: resident.langIndex })
    },
    [props.onCritterHello],
  )
  const scratch = useMemo(
    () => ({
      pos: v(),
      up: v(),
      quat: new T.Quaternion(),
      worldSpot: v(),
      curSpot: v(),
      rawSpot: v(),
      resolvedSpot: v(),
      resolvedWorld: v(),
      fallback: v(),
      yawAxis: v(),
      invQ: new T.Quaternion(),
      proposedQ: new T.Quaternion(),
      stepQ: new T.Quaternion(),
      fixQ: new T.Quaternion(),
      photoCenterQ: new T.Quaternion(),
      photoAim: new T.Quaternion(),
      photoMid: v(),
      photoRight: v(),
      photoFwd: v(),
      photoCamFwd: v(0, -Math.sqrt(1 - 0.72 * 0.72), 0.72),
      photoMatA: new T.Matrix4(),
      photoMatB: new T.Matrix4(),
      photoLeft: v(-0.092, 0.72, Math.sqrt(1 - 0.092 * 0.092 - 0.72 * 0.72)),
      photoCentered: v(0, 0.72, Math.sqrt(1 - 0.72 * 0.72)),
    }),
    [],
  )
  const archiveRotation = useMemo(() => new T.Quaternion().setFromEuler(new T.Euler(-0.15, 0.17, 0)), [])
  const toGround = main && time < 0 && (phase === 'walk' || phase === 'flight')
  const focus = main && time >= 0
  const riverTime = focus ? time : props.riverTime
  // Build PR tributaries during approach rather than on the exact touchdown->walk boundary frame.
  const channels =
    main && !recipe.isEmpty && (focus || phase === 'walk' || phase === 'flight')
      ? riverSegments(repo, riverTime)
      : []
  const show = !retiring && (phase === 'map' || toGround || focus)
  const right = v(1, 0, 0),
    look = v(0, 0.765, 0.644).normalize()
  const arrival = useMemo(() => arrivalRotation(theme), [theme])
  const motion = useRef({
    rotation: new T.Quaternion(),
    goal: null as T.Quaternion | null,
    lastReset: input.reset,
    onFoot: false,
    slide: { sign: 0 } as SlideMemory,
  })
  const handleCritterClick = useCallback(
    (resident: Resident) => {
      if (!terrain.current) return
      const bodyR = walkerRadius(ui.mobile ? 0.111 : 0.098)
      walkerSpot(theme, false, scratch.worldSpot)
      if (!crewPosRef.current.ready) return
      scratch.curSpot.copy(crewPosRef.current.explorer)
      if (resident.dir.distanceTo(scratch.curSpot) <= 0.225) {
        pendingTalkRef.current = null
        triggerCritter(resident)
      } else {
        // Walk right up beside the clicked critter (~0.185 rad away) instead of talking across the planet.
        const approachDir = scratch.curSpot.clone().sub(resident.dir)
        approachDir.addScaledVector(resident.dir, -approachDir.dot(resident.dir))
        if (approachDir.lengthSq() < 1e-8) approachDir.set(1, 0, 0).cross(resident.dir)
        approachDir.normalize()
        const standLocal = resident.dir
          .clone()
          .multiplyScalar(Math.cos(0.185))
          .addScaledVector(approachDir, Math.sin(0.185))
          .normalize()
        resolveOnSphere(standLocal, allObstacles(planet, true), bodyR, approachDir)
        const standWorld = standLocal.clone().applyQuaternion(motion.current.rotation).normalize()
        const rot = new T.Quaternion()
          .setFromUnitVectors(standWorld, scratch.worldSpot)
          .multiply(motion.current.rotation)
          .normalize()
        motion.current.goal = rot
        pendingTalkRef.current = resident.id
      }
    },
    [theme, ui.mobile, planet, scratch, triggerCritter],
  )

  useFrame(({ clock }, delta) => {
    if (main && planet.userData.archiveDoor) {
      const matrix: T.Matrix4 = planet.userData.archiveDoor
      if (props.room?.entering != null) {
        const swing = easeInterval((performance.now() - props.room.entering) / entryMs, 0, 0.82)
        matrix
          .makeRotationY(-1.45 * swing)
          .premultiply(door.hinge)
          .multiply(door.inverse)
      } else matrix.identity()
    }
    if (props.room && time < 0) {
      motion.current.goal = null
      pendingTalkRef.current = null
      return
    }
    const dt = clamp(delta, 0, 0.056),
      t = reduce ? 0 : clock.elapsedTime
    if (planet.userData.waterTime) planet.userData.waterTime.value = t
    const ecoMotion = planet.userData.ecoMotion
    if (ecoMotion) {
      const enabled = main && !props.low && !reduce
      ecoMotion.value = enabled ? T.MathUtils.damp(ecoMotion.value, 1, 6, dt) : 0
    }
    const ms = performance.now() - phaseStart
    const flying = phase === 'flight' && !reduce
    const flight = flying ? flightAt(ms) : null
    const advance = toGround ? (flight?.approach ?? 1) : 0
    if (main && !shown.current) {
      shown.current = true
      props.onReady()
    }
    const zoom = focus ? (ui.mobile ? 0.97 : 1.33) : 1
    const ox = focus && !ui.mobile ? w * 0.277 : pos.x,
      oy = focus ? (ui.mobile ? h * 0.235 : h * 0.455) : pos.y
    const r = pos.r * planetScale(repo) * zoom
    const range = (ui.mobile ? Math.min(h * 0.67, w * 0.89) : h * 0.73) * (0.67 + 0.34 * planetScale(repo))
    const photoActive = toGround && phase === 'walk' && !!props.poseMode && !focus
    const pCam = props.photoCam?.current

    let targetX: number
    let targetR: number
    let targetHeight: number
    if (photoActive && pCam) {
      const pYaw = pCam.yaw
      const pPitch = clamp(pCam.pitch, -0.34, 0.36)
      const pZoom = clamp(pCam.zoom, 0.85, 2.25)
      if (props.isSelfGalaxy) {
        // Preserve the walking orientation and use the actual planted feet as
        // the orbit pivot, even if a tree or the rocket shifted the standing spot.
        if (crewPosRef.current.ready)
          scratch.worldSpot.copy(crewPosRef.current.explorer).applyQuaternion(motion.current.rotation)
        else walkerSpot(theme, false, scratch.worldSpot)
        scratch.photoCenterQ
          .setFromUnitVectors(scratch.worldSpot, scratch.photoCentered)
          .multiply(motion.current.rotation)
      } else if (crewPosRef.current.ready) {
        // Level the pair along their shared tangent and center the midpoint.
        const E = crewPosRef.current.explorer
        const P = crewPosRef.current.pilot
        scratch.photoMid.copy(E).add(P).normalize()
        scratch.photoRight.copy(P).sub(E)
        scratch.photoRight.addScaledVector(scratch.photoMid, -scratch.photoRight.dot(scratch.photoMid))
        if (scratch.photoRight.lengthSq() > 1e-8) {
          scratch.photoRight.normalize()
          // Avoid flipping 180° if pilot happens to be standing on the left of explorer.
          scratch.pos.copy(scratch.photoRight).applyQuaternion(motion.current.rotation)
          if (scratch.pos.x < 0) scratch.photoRight.negate()
          scratch.photoFwd.crossVectors(scratch.photoRight, scratch.photoMid).normalize()
          scratch.photoMatA.makeBasis(scratch.photoRight, scratch.photoMid, scratch.photoFwd).transpose()
          scratch.photoMatB.makeBasis(right, scratch.photoCentered, scratch.photoCamFwd)
          scratch.photoMatB.multiply(scratch.photoMatA)
          scratch.photoCenterQ.setFromRotationMatrix(scratch.photoMatB)
        }
      } else {
        walkerSpot(theme, false, scratch.worldSpot)
        scratch.photoCenterQ
          .setFromUnitVectors(scratch.worldSpot, scratch.photoLeft)
          .multiply(motion.current.rotation)
      }
      scratch.stepQ.setFromAxisAngle(scratch.photoCentered, pYaw)
      scratch.photoAim
        .setFromAxisAngle(right, pPitch)
        .multiply(scratch.stepQ)
        .multiply(scratch.photoCenterQ)
        .normalize()
      scratch.pos.copy(scratch.photoCentered).multiplyScalar(1.06).applyAxisAngle(right, pPitch)
      targetR = range * pZoom
      targetX = w * 0.5 - scratch.pos.x * targetR
      targetHeight = h * 0.53 + scratch.pos.y * targetR
    } else {
      const targetY = h * 0.555 + range * look.y
      const sideFlight = !!flight && !main && !retiring
      const exit = sideFlight ? 1 - flight.orbit : show ? 0 : 1
      targetX = ox + (w * 0.5 - soloOffset * range - ox) * advance + (slot - 1) * w * 0.16 * exit
      targetR = sideFlight ? r * flight.orbit : show ? r + (range - r) * advance : 0
      targetHeight = oy + (targetY - oy) * advance
    }
    const speed = flying ? 24 : photoActive ? 11 : phase === 'map' && !retiring ? 8.6 : 8.2
    const lerp = reduce ? 1 : 1 - Math.exp(-dt * speed)
    const off = offset.current
    off.x += (targetX - off.x) * lerp
    off.y += (targetHeight - off.y) * lerp
    off.r += (targetR - off.r) * lerp
    off.z += ((main ? 0 : -500) - off.z) * lerp
    ref.current.visible = off.r > 1
    ref.current.position.set(
      off.x - w * 0.5,
      h * 0.5 - off.y + (reduce ? 0 : sin(t * 0.81 + slot * 1.97) * 4) * (1 - advance),
      off.z,
    )
    ref.current.scale.setScalar(Math.max(0.0001, off.r))
    const m = motion.current
    if (!focus && (!toGround || phase === 'flight')) {
      const spin = reduce ? 0 : t * (main ? 0.14 : 0.17 + slot * 0.025)
      m.rotation.setFromEuler(
        new T.Euler(
          0.11 + 0.022 * sin(t * 0.66 + slot) + (main ? input.pitch : 0),
          spin + (main ? input.yaw : 0),
          (slot - 1) * -0.1,
        ),
      )
      if (toGround) m.rotation.slerp(arrival, advance)
    } else if (!focus && !photoActive) {
      if (m.lastReset !== input.reset || !m.onFoot) {
        m.goal = null
        pendingTalkRef.current = null
        m.rotation.copy(arrival)
        m.lastReset = input.reset
        m.slide.sign = 0
        m.slide.flipLock = 0
      }
      if (input.go !== undefined) {
        pendingTalkRef.current = null
        const go = input.go
        let target: number | T.Vector3 | undefined
        if (typeof go === 'number') {
          const matches = cluster.filter((c) => c.langIndex === go)
          if (matches.length) {
            const pick = (visitCursor.current[go] ?? 0) % matches.length
            visitCursor.current[go] = (pick + 1) % matches.length
            target = matches[pick].dir
          }
        } else {
          target = planet.userData.obstacles?.find((b: { gate?: number }) => b.gate === go.gate)?.center
        }
        if (target != null) m.goal = meetAt(planet, theme, cluster, target, m.rotation)
        input.go = undefined
      }
      if (m.goal) {
        m.rotation.slerp(m.goal, reduce ? 1 : 1 - Math.exp(-dt * 6.9))
        if (m.rotation.angleTo(m.goal) < 0.001) m.goal = null
      }
      const keys = input.keys
      const x =
        Number(keys.has('a') || keys.has('arrowleft')) - Number(keys.has('d') || keys.has('arrowright'))
      const y =
        Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'))
      const dx = input.dx,
        dy = input.dy
      if (x || y || dx || dy) {
        m.goal = null
        pendingTalkRef.current = null
        const bodyR = walkerRadius(ui.mobile ? 0.111 : 0.098)
        walkerSpot(theme, false, scratch.worldSpot)
        scratch.invQ.copy(m.rotation).invert()
        scratch.curSpot.copy(scratch.worldSpot).applyQuaternion(scratch.invQ).normalize()
        scratch.fallback.set(1, 0, 0).applyQuaternion(scratch.invQ).normalize()

        scratch.proposedQ.copy(m.rotation)
        scratch.stepQ.setFromAxisAngle(right, -dt * y * 0.62 + dy / range)
        scratch.proposedQ.premultiply(scratch.stepQ)
        scratch.stepQ.setFromAxisAngle(scratch.yawAxis.set(0, -look.z, look.y), -dt * x * 0.62 - dx / range)
        scratch.proposedQ.premultiply(scratch.stepQ).normalize()

        scratch.invQ.copy(scratch.proposedQ).invert()
        scratch.rawSpot.copy(scratch.worldSpot).applyQuaternion(scratch.invQ).normalize()

        slideOnSphere(
          scratch.curSpot,
          scratch.rawSpot,
          allObstacles(planet, true),
          bodyR,
          scratch.fallback,
          m.slide,
          scratch.resolvedSpot,
        )

        // Only apply rotation if the explorer actually made meaningful progress;
        // when cleanly blocked in a tight corner, keep the planet rock-steady (zero camera tremble).
        if (scratch.resolvedSpot.distanceTo(scratch.curSpot) > 0.001) {
          scratch.resolvedWorld.copy(scratch.resolvedSpot).applyQuaternion(scratch.proposedQ).normalize()
          scratch.fixQ.setFromUnitVectors(scratch.resolvedWorld, scratch.worldSpot)
          m.rotation.copy(scratch.proposedQ).premultiply(scratch.fixQ).normalize()
          input.walk = performance.now()
          input.dir = Math.atan2(-x - (dx / range) * 30, y - (dy / range) * 30)
        }
        input.dx = input.dy = 0
      }
    }
    const manual =
      toGround &&
      phase === 'walk' &&
      m.onFoot &&
      m.lastReset === input.reset &&
      !m.goal &&
      performance.now() - input.walk < 700
    if (!focus) m.onFoot = toGround && phase === 'walk'
    // Overlay the archive camera on the saved walking orientation. Keep the
    // on-foot coordinates untouched when entering or dismissing the archive.
    const aim = focus ? archiveRotation : photoActive && pCam ? scratch.photoAim : m.rotation
    const turnSpeed = manual
      ? 7
      : photoActive
        ? 11
        : focus
          ? 8.2
          : phase === 'walk' && !m.goal
            ? 11
            : flying
              ? 22
              : 8.2
    terrain.current.quaternion.slerp(aim, reduce ? 1 : 1 - Math.exp(-dt * turnSpeed))

    const goal = focus ? clamp((time + 1) / Math.max(repo.events.length, 1)) : 1
    growth.current += (goal - growth.current) * lerp
    const terrainScale = 0.78 + 0.22 * growth.current
    terrain.current.scale.setScalar(terrainScale)
    const stage = clamp(growth.current * 1.45)
    planet.children.forEach((part, i) => {
      if (i >= (theme === 'forest' ? 5 : 3)) part.scale.setScalar(0.62 + stage * 0.38)
    })

    // Publish exact world-space pose of the surface landing pad for seamless ship touchdown & takeoff.
    if (main && pad && padQuat) {
      const docked = toGround && (phase === 'walk' || reduce || (flight ? flight.travel >= 0.995 : false))
      touchdownRef.current = flight ? flight.touchdown : 1
      if (docked) padContact.current = 1
      else if (flight) padContact.current = easeInterval(flight.travel, 0.88, 0.995)
      else padContact.current = reduce ? 0 : Math.max(0, padContact.current - 6 * dt)
      planet.userData.shipObstacle = docked ? { center: pad.dir, radius: pad.radius } : undefined
      dockedRef.current = docked
      const shipWorldScale = off.r * terrainScale * SHIP_LANDED_SCALE
      scratch.pos
        .copy(pad.dir)
        .multiplyScalar(pad.floor + SHIP_BASE_LIFT * SHIP_LANDED_SCALE)
        .applyQuaternion(terrain.current.quaternion)
        .multiplyScalar(off.r * terrainScale)
        .add(ref.current.position)
      scratch.up.copy(pad.dir).applyQuaternion(terrain.current.quaternion).normalize()
      scratch.quat.copy(terrain.current.quaternion).multiply(padQuat).multiply(SHIP_UPRIGHT)

      const b = beacon.current
      if (b) {
        b.ready = true
        b.docked = docked
        b.worldPos.copy(scratch.pos)
        b.worldUp.copy(scratch.up)
        b.worldQuat.copy(scratch.quat)
        b.worldScale = shipWorldScale
      }
    }

    if (toGround && phase === 'walk') {
      const pin = document.getElementById('archivePin')
      if (pin) {
        const pt = house.clone().multiplyScalar(1.46).applyQuaternion(terrain.current.quaternion)
        const left = off.x + pt.x * off.r,
          top = off.y - pt.y * off.r
        pin.style.display =
          props.poseMode ||
          repo.isEmpty ||
          pt.z < 0 ||
          left < 47 ||
          left > w - 47 ||
          top < 94 ||
          top > h * 0.76 ||
          (left < w * (ui.mobile ? 0.72 : 0.307) && top < h * 0.33)
            ? 'none'
            : 'flex'
        pin.style.left = left + 'px'
        pin.style.top = top + 'px'
      }

      // Use the astronaut's actual position. The camera can arrive before the walker.
      scratch.pos.copy(door.center).applyQuaternion(terrain.current.quaternion)
      input.entryX = off.x + scratch.pos.x * off.r
      input.entryY = off.y - scratch.pos.y * off.r
      scratch.curSpot.copy(crewPosRef.current.explorer)
      input.nearArchive =
        !repo.isEmpty &&
        crewPosRef.current.ready &&
        scratch.pos.copy(door.center).normalize().distanceTo(scratch.curSpot) < 0.23
      if (pin) pin.classList.toggle('near', input.nearArchive)
      let nearest: Resident | null = null
      let nearestDist = 0.215
      for (let i = 0; crewPosRef.current.ready && i < cluster.length; i++) {
        const d = cluster[i].dir.distanceTo(scratch.curSpot)
        if (d < nearestDist) {
          nearestDist = d
          nearest = cluster[i]
        }
      }
      const nextNearId = !props.poseMode && nearest ? nearest.id : null
      if (nextNearId !== nearIdRef.current) {
        nearIdRef.current = nextNearId
        props.onNearCritter?.(nearest && nextNearId ? { id: nearest.id, name: nearest.name } : null)
      }

      // If the player clicked a distant critter and just arrived beside it, trigger the greeting now.
      if (pendingTalkRef.current && !props.poseMode) {
        const targetCritter = cluster.find((c) => c.id === pendingTalkRef.current)
        if (!targetCritter) {
          pendingTalkRef.current = null
        } else if (targetCritter.dir.distanceTo(scratch.curSpot) <= 0.225) {
          pendingTalkRef.current = null
          triggerCritter(targetCritter)
        }
      }

      // Handle explicit F-key or proximity-button trigger: only interact when actually right beside the critter.
      const trig = props.critterTrigger
      if (trig && trig.seq !== lastTriggerSeq.current) {
        lastTriggerSeq.current = trig.seq
        const chosen = trig.id
          ? cluster.find((c) => c.id === trig.id && c.dir.distanceTo(scratch.curSpot) <= 0.225)
          : nearest
        if (chosen) {
          pendingTalkRef.current = null
          triggerCritter(chosen)
        }
      }

      // Project proximity prompt (#critterPin) above nearest critter when idle.
      const cPin = document.getElementById('critterPin')
      if (cPin) {
        const showPin = !props.poseMode && nearest && props.activeCritterId !== nearest.id
        if (showPin && nearest) {
          const pt = scratch.pos
            .copy(nearest.dir)
            .multiplyScalar(nearest.floor + nearest.scale * 1.18)
            .applyQuaternion(terrain.current.quaternion)
          const left = off.x + pt.x * off.r
          const top = off.y - pt.y * off.r
          const ok = pt.z > 0.12 && left > 64 && left < w - 64 && top > 82 && top < h * 0.78
          cPin.style.display = ok ? 'flex' : 'none'
          if (ok) {
            cPin.style.left = clamp(left, 88, w - 88) + 'px'
            cPin.style.top = top + 'px'
          }
        } else {
          cPin.style.display = 'none'
        }
      }

      // Project live speech bubble (#critterBubble) right above the speaking critter,
      // and dismiss it immediately as soon as the player walks away (> 0.35) or rotates it behind the globe.
      const cBub = document.getElementById('critterBubble')
      if (cBub) {
        const speaker = props.activeCritterId
          ? cluster.find((c) => c.id === props.activeCritterId)
          : undefined
        if (!props.poseMode && speaker) {
          const dist = speaker.dir.distanceTo(scratch.curSpot)
          const pt = scratch.pos
            .copy(speaker.dir)
            .multiplyScalar(speaker.floor + speaker.scale * 1.28)
            .applyQuaternion(terrain.current.quaternion)
          if (dist > 0.26 || pt.z < 0.08) {
            cBub.style.display = 'none'
            props.onCritterFar?.()
          } else {
            const left = clamp(off.x + pt.x * off.r, 148, w - 148)
            const top = clamp(off.y - pt.y * off.r, 92, h * 0.72)
            cBub.style.display = 'block'
            cBub.style.left = left + 'px'
            cBub.style.top = top + 'px'
          }
        } else {
          cBub.style.display = 'none'
        }
      }
    }
  }, -1)

  return (
    <group ref={ref}>
      <mesh position={[0, 0, -1.08]}>
        <planeGeometry args={[4.15 + light, 4.15 + light]} />
        <meshBasicMaterial
          map={halo}
          color={theme === 'forest' ? '#56ddcd' : theme === 'ice' ? '#64b9ff' : '#ff9bce'}
          transparent
          opacity={0.32 + light * 0.54}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </mesh>
      {light > 0 && !toGround && <Starlight level={light} reduce={reduce} low={props.low} />}
      <group ref={terrain} userData={{ planetSurface: true }}>
        <primitive object={planet} />
        {starred && (
          <RoofStar
            house={house}
            from={crewPosRef.current.explorer}
            litAt={litAt}
            reduce={reduce}
            close={toGround}
          />
        )}
        {main && toGround && phase === 'walk' && !props.poseMode && !repo.isEmpty && (
          <group onClick={() => props.onOpenArchive?.()}>
            <mesh position={house.clone().multiplyScalar(1.17)}>
              <sphereGeometry args={[0.184, 12, 10]} />
              <meshBasicMaterial visible={false} />
            </mesh>
            <mesh position={door.center}>
              <sphereGeometry args={[0.093, 10, 8]} />
              <meshBasicMaterial visible={false} />
            </mesh>
          </group>
        )}
        {main && !props.snapshot && !focus && <LiveMiniature planet={planet} repo={recipe} />}
        {main && pad && padQuat && (
          <LandedShip
            ship={landedShip}
            pad={pad}
            padQuat={padQuat}
            docked={dockedRef}
            touchdown={touchdownRef}
            contact={padContact}
            interactive={toGround && phase === 'walk' && !props.poseMode}
          />
        )}
        {main && !retiring && (
          <MicroClimate theme={theme} mood={props.skyMood ?? 'day'} reduce={reduce} low={props.low} />
        )}
        {main && pad && (
          <Walkers
            crew={crew}
            props={props}
            planet={planet}
            pad={pad}
            repo={recipe}
            target={motion.current.rotation}
            crewPos={crewPosRef}
          />
        )}
        {(!focus || time > 0) && <primitive object={undergrowth} />}
        {(!focus || time >= 0.35 * (repo.events.length - 1)) && (
          <Friends
            cluster={cluster}
            reduce={reduce}
            focus={main}
            interactive={toGround && phase === 'walk' && !props.poseMode}
            reactTimes={reactTimes}
            onInteract={handleCritterClick}
          />
        )}
        <Rivers planet={planet} theme={theme} channels={channels} time={riverTime} reduce={reduce} />
        {focus && <Records repo={repo} time={time} channels={channels.length} reduce={reduce} />}
      </group>
    </group>
  )
}

function cubicBezier(
  p0: T.Vector3,
  p1: T.Vector3,
  p2: T.Vector3,
  p3: T.Vector3,
  t: number,
  out: T.Vector3,
) {
  const u = 1 - t
  const uu = u * u
  const tt = t * t
  return out
    .copy(p0)
    .multiplyScalar(uu * u)
    .addScaledVector(p1, 3 * uu * t)
    .addScaledVector(p2, 3 * u * tt)
    .addScaledVector(p3, tt * t)
}

function isDescendant(obj: T.Object3D | null, ancestor: T.Object3D): boolean {
  let cur = obj
  while (cur) {
    if (cur === ancestor) return true
    cur = cur.parent
  }
  return false
}

const BASE_WALK_OBSTACLES: readonly [number, number, number][] = [
  [BASE_CABIN_POS[0], BASE_CABIN_POS[2], 0.64], // 3D 收集小屋
  [-0.22, -0.72, 0.25], // Brass telescope
  [0.34, -0.74, 0.27], // Rear park bench
  [1.14, 0.5, 0.24], // </> signpost
  [-0.56, -0.52, 0.2], // Rear planter
  [0.98, -0.56, 0.2], // Back-right planter
]

function clampBaseWalk(rawX: number, rawZ: number): [number, number] {
  let x = rawX
  let z = rawZ
  // Narrow the path gradually so a straight walk from spawn eases onto the bridge.
  const onBridge = x > 0.85 && Math.abs(z + 0.02) < 0.34
  if (onBridge) {
    x = Math.min(x, 1.44)
    const width = 0.34 - 0.21 * easeInterval(x, 0.85, 1.25)
    z = clamp(z, -0.02 - width, -0.02 + width)
  } else {
    const rx = 1.34
    const rz = 0.72
    const norm = Math.hypot(x / rx, z / rz)
    if (norm > 1) {
      x /= norm
      z /= norm
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const [ox, oz, r] of BASE_WALK_OBSTACLES) {
      const dx = x - ox
      const dz = z - oz
      const dist = Math.hypot(dx, dz)
      if (dist < r) {
        const push = r / Math.max(dist, 1e-4)
        x = ox + dx * push
        z = oz + dz * push
      }
    }
    if (!(x > 1.06 && Math.abs(z + 0.02) < 0.22)) {
      const rx = 1.34
      const rz = 0.72
      const norm = Math.hypot(x / rx, z / rz)
      if (norm > 1) {
        x /= norm
        z /= norm
      }
    }
  }
  return [x, z]
}

function Travelers({ props, beacon }: { props: SceneProps; beacon: React.RefObject<PadBeacon> }) {
  const {
    ui: { w, h, mobile, bird: b, ship: s },
    phase,
    phaseStart,
    reduce,
    avatar,
    visitor,
    sender,
    facePop = 0,
    onOpenCabin,
    onBaseBirdTap,
    onBaseProximity,
    input,
  } = props
  const ship = useModel(createShip, [])
  const bird = useMemo(createBird, [])
  const pilot = useMemo(
    () => (props.isSelfGalaxy ? null : createAstronaut(avatar)),
    [avatar, props.isSelfGalaxy],
  )
  // Always render the explorer in the signature teal Visitor suit so YOU are clearly distinct from every Host.
  const traveler = useMemo(() => createAstronaut(visitor, { visitor: true, chart: true }), [visitor])
  // Reuse existing `pilot` when the sending host is the current galaxy owner (avoids rebuilding the 3D mesh on takeoff!).
  const extraSender = useMemo(
    () => (sender?.avatarUrl && sender.avatarUrl !== avatar ? createAstronaut(sender.avatarUrl) : null),
    [sender?.avatarUrl, avatar],
  )
  const senderActor = sender?.avatarUrl ? (sender.avatarUrl === avatar ? pilot : extraSender) : null
  useEffect(() => () => release(bird.root), [bird])
  useEffect(
    () => () => {
      if (pilot) release(pilot.root)
    },
    [pilot],
  )
  useEffect(() => () => release(traveler.root), [traveler])
  useEffect(() => {
    if (!extraSender) return
    return () => release(extraSender.root)
  }, [extraSender])
  const hostPort = useModel(createPort, [])
  const basePort = useMemo(createBasePort, [])
  useEffect(() => () => release(basePort.root), [basePort])
  // Subtle pulsing glowing floor ring shown during click-to-walk on Base plaza
  const walkRing = useMemo(() => {
    const geo = new T.RingGeometry(0.085, 0.125, 32)
    geo.rotateX(-PI / 2)
    const mat = new T.MeshBasicMaterial({
      color: '#7ef9f0',
      transparent: true,
      opacity: 0.75,
      side: T.DoubleSide,
      depthWrite: false,
    })
    const mesh = new T.Mesh(geo, mat)
    mesh.visible = false
    mesh.position.set(0, 0.015, 0)
    return mesh
  }, [])
  useEffect(() => {
    basePort.root.add(walkRing)
    return () => {
      basePort.root.remove(walkRing)
      walkRing.geometry.dispose()
      ;(walkRing.material as T.Material).dispose()
    }
  }, [basePort.root, walkRing])

  const baseWalk = useRef({
    x: 0.0,
    z: 0.24,
    yaw: 0.28,
    cycle: 0,
    pace: 0,
    jumpY: 0,
    jumpV: 0,
    lastJump: -1000,
    lastActive: -1000,
    target: null as { x: number; z: number } | null,
    proximity: null as 'cabin' | 'rocket' | null,
    birdPop: -1000,
    birdFacing: 0,
    departStartX: 0.0,
    departStartZ: 0.24,
    departStartYaw: 0.28,
    departBirdLx: 0.66,
    departBirdLz: 0.3,
  })
  const cabinHover = useRef(false)
  useEffect(() => {
    return () => {
      if (cabinHover.current) document.body.style.cursor = ''
    }
  }, [])
  useEffect(() => {
    if (phase !== 'cover' || props.room) {
      if (cabinHover.current) {
        cabinHover.current = false
        document.body.style.cursor = ''
      }
      if (phase !== 'cover' && baseWalk.current.proximity !== null) {
        baseWalk.current.proximity = null
        onBaseProximity?.(null)
      }
      baseWalk.current.target = null
      walkRing.visible = false
    }
  }, [phase, onBaseProximity, walkRing, props.room?.kind])
  const appear = useRef(0)
  const dock = useRef<T.Group>(null!)

  const anim = useRef({
    dock: phase === 'cover' || phase === 'bye' || phase === 'arrive' ? 1 : 0,
    birdAway: 0,
    birdLeaving: true,
    prevPhase: phase as Phase,
    wasDocked: false,
    takeoff: 1,
    takeoffPos: v(),
    takeoffUp: v(0, 1, 0),
    takeoffQuat: new T.Quaternion(),
    takeoffScale: 40,
    flightStartPos: v(),
    flightStartQuat: new T.Quaternion(),
    flightStartScale: 40,
  })

  const scratch = useMemo(
    () => ({
      p0: v(),
      p1: v(),
      p2: v(),
      p3: v(),
      cur: v(),
      ahead: v(),
      tan: v(),
      qOrbit: new T.Quaternion(),
      qPath: new T.Quaternion(),
      qFinal: new T.Quaternion(),
      euler: new T.Euler(),
      xAxis: v(1, 0, 0),
    }),
    [],
  )

  useEffect(() => {
    appear.current = performance.now()
  }, [props.greeting])

  useFrame(({ clock }, dt) => {
    basePort.hinge.rotation.y =
      props.room?.entering == null
        ? 0
        : -1.86 * easeInterval((performance.now() - props.room.entering) / entryMs, 0, 0.74)
    if (props.room) return
    const t = reduce ? 0 : clock.elapsedTime,
      now = performance.now(),
      elapsed = now - phaseStart,
      intro = (now - appear.current) / 1000
    // Walking and gravity always advance in real time, including reduced-motion mode.
    const step = clamp(dt, 0, 0.056)
    const flying = phase === 'flight',
      bye = phase === 'bye',
      arrive = phase === 'arrive',
      cover = phase === 'cover',
      departing = phase === 'depart'
    const isHostPort = bye || arrive
    const useBaseModel = cover || (departing && !sender)
    const flight = flying && !reduce ? flightAt(elapsed) : null
    const dep = departing ? departAt(reduce ? 9999 : elapsed) : null
    const arr = arrive ? arriveAt(reduce ? 9999 : elapsed) : null
    const a = anim.current
    const pad = beacon.current

    const coast = sin(t * 0.7)
    const orbitPos = scratch.p0.set(s.x - w * 0.5, h * 0.5 - s.y + coast * 5, 1200)
    const orbitQuat = scratch.qOrbit.setFromEuler(scratch.euler.set(0.13, -0.28, 0.48 + 0.04 * coast))

    // Detect clean transitions so takeoff and re-launch always begin from the exact on-screen pose.
    if (a.prevPhase !== phase) {
      if (phase === 'map' || phase === 'flight' || phase === 'walk') {
        a.dock = 0
      } else if (phase === 'arrive' || phase === 'bye' || phase === 'cover') {
        // Lock Star Port scale to 1 immediately so the rocket and characters sit flush on the deck from frame 0.
        a.dock = 1
      }
      if (phase === 'depart') {
        if (a.prevPhase === 'bye') {
          baseWalk.current.departStartX = 0.56
          baseWalk.current.departStartZ = 0.16
          baseWalk.current.departStartYaw = -0.76
          baseWalk.current.departBirdLx = 0.9
          baseWalk.current.departBirdLz = 0.2
        } else if (a.prevPhase === 'arrive') {
          baseWalk.current.departStartX = 0.06
          baseWalk.current.departStartZ = 0.26
          baseWalk.current.departStartYaw = -0.44
          baseWalk.current.departBirdLx = 0.58
          baseWalk.current.departBirdLz = 0.3
        } else {
          baseWalk.current.departStartX = baseWalk.current.x
          baseWalk.current.departStartZ = baseWalk.current.z
          baseWalk.current.departStartYaw = baseWalk.current.yaw
          baseWalk.current.departBirdLx = 0.66
          baseWalk.current.departBirdLz = 0.3
        }
        baseWalk.current.target = null
      } else if (phase === 'cover') {
        baseWalk.current.jumpY = 0
        baseWalk.current.jumpV = 0
        baseWalk.current.lastJump = input.jump
      }
      if (phase === 'flight') {
        a.flightStartPos.copy(ship.visible ? ship.position : orbitPos)
        a.flightStartQuat.copy(ship.visible ? ship.quaternion : orbitQuat)
        a.flightStartScale = ship.visible && ship.scale.x > 1 ? ship.scale.x : s.r
        a.birdLeaving = true
      } else if (phase === 'map') {
        a.birdLeaving = false
        if (a.prevPhase === 'arrive') {
          appear.current = now - 950
          a.birdAway = 0
          a.takeoff = 1
        } else if (a.prevPhase === 'depart') {
          appear.current = now
          a.birdAway = 0
          a.takeoff = 1
        } else if (a.wasDocked && pad?.ready) {
          a.takeoff = 0
          a.takeoffPos.copy(pad.worldPos)
          if (a.takeoffPos.z < 0) a.takeoffPos.z = 380
          a.takeoffUp.copy(pad.worldUp)
          if (a.takeoffUp.y < 0.2) a.takeoffUp.set(0.25, 0.95, 0.2).normalize()
          a.takeoffQuat.copy(pad.worldQuat)
          a.takeoffScale = pad.worldScale
        } else if (a.prevPhase === 'flight' && ship.visible) {
          a.takeoff = 0
          a.takeoffPos.copy(ship.position)
          a.takeoffUp.set(0, 1, 0)
          a.takeoffQuat.copy(ship.quaternion)
          a.takeoffScale = ship.scale.x
        } else {
          a.takeoff = 1
        }
      } else if (phase === 'walk') {
        a.birdLeaving = true
      }
      a.prevPhase = phase
    }
    a.wasDocked = !!pad?.docked

    if (cover) {
      a.dock = reduce ? 1 : T.MathUtils.damp(a.dock, 1, 9, step)
    } else if (departing && dep) {
      a.dock = reduce ? 0 : 1 - dep.dockExit
    } else if (isHostPort) {
      // Host Star Port is already standing ready from frame 0 so the rocket lands cleanly onto it.
      a.dock = reduce ? 1 : T.MathUtils.damp(a.dock, 1, 10, step)
    } else {
      a.dock = reduce ? 0 : T.MathUtils.damp(a.dock, 0, 8, step)
    }
    const arrivalDock = a.dock
    const inPort = arrivalDock > 0.002 || cover || departing || isHostPort

    // Spacious Star Port sizing: larger grander floating plaza while keeping crisp sky margin above & below.
    const dockSize = useBaseModel
      ? mobile
        ? Math.min(w * 0.22, h * 0.24)
        : Math.min(h * 0.32, w * 0.236)
      : mobile
        ? Math.min(w * 0.233, h * 0.255)
        : Math.min(h * 0.35, w * 0.262)
    const portShiftX = (useBaseModel ? -0.43 : -0.4) * dockSize
    const portY = mobile ? -h * (useBaseModel ? 0.15 : 0.12) : -h * (useBaseModel ? 0.195 : 0.22)
    const padLocalX = useBaseModel ? BASE_PAD_X : HOST_PAD_X
    const tiltCos = cos(0.266)
    const tiltSin = sin(0.266)
    const toPortX = (lx: number) => portShiftX + lx * dockSize
    const toPortY = (ly: number, lz: number) => portY + (ly * tiltCos - lz * tiltSin) * dockSize
    const toPortZ = (ly: number, lz: number) => (ly * tiltSin + lz * tiltCos) * dockSize

    dock.current.visible = arrivalDock > 0.002
    dock.current.scale.setScalar(Math.max(0.0001, arrivalDock))
    dock.current.position.y = (arrivalDock - 1) * h * 0.22

    basePort.root.visible = useBaseModel
    hostPort.visible = !useBaseModel
    const activePort = useBaseModel ? basePort.root : hostPort
    activePort.position.set(portShiftX, portY, 0)
    activePort.rotation.x = 0.266
    activePort.scale.setScalar(dockSize)

    // Keep the roof star readable even at the ends of its swing.
    if (useBaseModel) {
      input.entryX = w / 2 + toPortX(BASE_CABIN_POS[0] + 0.13)
      input.entryY = h / 2 - toPortY(0.23, BASE_CABIN_POS[2] + 0.46)
      basePort.star.rotation.y = -basePort.cabin.rotation.y + 0.56 * sin(t * 1.15)
      const targetScale = cover && cabinHover.current ? 1.055 : 1
      const curScale = reduce
        ? targetScale
        : T.MathUtils.damp(basePort.cabin.scale.x, targetScale, 10, step)
      basePort.cabin.scale.setScalar(curScale)
    }

    // Project the 3D Collection Cabin roof tag (#cabinPin) cleanly above the cabin when at Base.
    const cabinPin = document.getElementById('cabinPin')
    if (cabinPin) {
      if (cover && arrivalDock > 0.85 && (mobile || h > 460)) {
        const pinX = w * 0.5 + toPortX(BASE_CABIN_POS[0])
        const roofTip = (basePort.star.position.y + 0.11) * basePort.cabin.scale.y
        const pinY = h * 0.5 - (toPortY(roofTip, BASE_CABIN_POS[2]) + dock.current.position.y)
        cabinPin.style.display = 'inline-flex'
        const margin = baseWalk.current.proximity === 'cabin' ? 106 : w <= 375 ? 55 : 73
        cabinPin.style.left = `${Math.round(Math.max(pinX, margin))}px`
        cabinPin.style.top = `${Math.round(pinY)}px`
      } else {
        cabinPin.style.display = 'none'
      }
    }

    // Circular Launch Pad world center & upright Rocket resting height (fins sit cleanly on blast ring)
    const shipScale = dockSize * 0.375
    const padX = toPortX(padLocalX) * arrivalDock
    const padSurfaceY = toPortY(0.018, -0.02) * arrivalDock
    const rocketRestY = padSurfaceY + shipScale * arrivalDock * 0.91

    // --- Rocket trajectory: upright standby -> vertical liftoff -> orbit -> planet touchdown -> Host vertical retro-landing ---
    if (departing && dep) {
      const u = dep.liftoff
      if (u <= 0.001) {
        const preIgnite = easeInterval(dep.board, 0.45, 1)
        const revShake = preIgnite > 0.05 ? sin(t * 52) * 1.6 * preIgnite : 0
        ship.visible = true
        ship.position.set(padX + revShake, rocketRestY + dock.current.position.y, 0)
        ship.scale.setScalar(shipScale)
        ship.rotation.set(0.06, -0.3, PI / 2 + revShake * 0.006)
        setShipFlame(ship, preIgnite * 1.15, t)
      } else if (u < 0.995) {
        // Vertical lift off the circular launchpad first, then pitch smoothly into the upper-right starfield
        scratch.p0.set(padX, rocketRestY, 0)
        scratch.p1.set(padX, rocketRestY + h * 0.36, 70)
        scratch.p2.set(padX + w * 0.2, rocketRestY + h * 0.62, -220)
        scratch.p3.set(w * 0.6, h * 0.72, -740)
        cubicBezier(scratch.p0, scratch.p1, scratch.p2, scratch.p3, u, scratch.cur)
        ship.position.copy(scratch.cur)
        const uNext = Math.min(1, u + 0.03)
        cubicBezier(scratch.p0, scratch.p1, scratch.p2, scratch.p3, uNext, scratch.ahead)
        scratch.tan.copy(scratch.ahead).sub(scratch.cur)
        const headingZ = scratch.tan.lengthSq() > 1e-4 ? Math.atan2(scratch.tan.y, scratch.tan.x) : PI / 2
        ship.rotation.set(0.06 * (1 - u), -0.3 * (1 - u), headingZ)
        const shrink = T.MathUtils.lerp(shipScale, shipScale * 0.22, easeInterval(u, 0.2, 1))
        ship.scale.setScalar(shrink)
        ship.visible = true
        setShipFlame(ship, 1.9 * (1 - 0.32 * u), t)
      } else {
        ship.visible = false
        setShipFlame(ship, 0, t)
      }
    } else if (arrive && arr) {
      // Authentic vertical retro-landing onto the Host's circular launchpad; flame cuts off at touchdown!
      const d = arr.descent
      const rem = 1 - d
      const swoopX = rem * rem * w * 0.08
      const dropY = rem * h * 0.6
      ship.visible = true
      ship.position.set(padX + swoopX, rocketRestY + dropY + dock.current.position.y, 0)
      ship.scale.setScalar(shipScale * T.MathUtils.lerp(0.65, 1, easeInterval(d, 0, 0.7)))
      ship.rotation.set(0.06, -0.3, PI / 2 - rem * rem * 0.24)
      setShipFlame(ship, arr.flame * 1.45, t)
    } else if (
      cover ||
      (bye && arrivalDock > 0.002) ||
      (!flying && !pad?.docked && phase !== 'map' && phase !== 'walk' && arrivalDock > 0.002)
    ) {
      // Parked cleanly upright on the circular launchpad, engine off in peaceful standby!
      ship.visible = true
      ship.position.set(padX, rocketRestY + dock.current.position.y, 0)
      ship.scale.setScalar(shipScale * arrivalDock)
      ship.rotation.set(0.06, -0.3, PI / 2)
      setShipFlame(ship, 0, t)
    } else if (pad?.docked) {
      ship.visible = false
      setShipFlame(ship, 0, t)
    } else if (flying && flight && pad?.ready) {
      const u = flight.travel
      const p0 = a.flightStartPos
      const p3 = pad.worldPos
      scratch.p1
        .copy(p0)
        .lerp(p3, 0.32)
        .add(v(w * (mobile ? 0.03 : 0.055), h * 0.14, 180))
      scratch.p2.copy(p3).addScaledVector(pad.worldUp, pad.worldScale * 3.1)
      cubicBezier(p0, scratch.p1, scratch.p2, p3, u, scratch.cur)
      ship.position.copy(scratch.cur)

      scratch.qPath.setFromEuler(scratch.euler.set(0.08 * (1 - u), -0.18 * (1 - u), 1.18))
      const glideIn = easeInterval(u, 0, 0.42)
      const align = easeInterval(u, 0.34, 0.96)
      scratch.qFinal.copy(a.flightStartQuat).slerp(scratch.qPath, glideIn).slerp(pad.worldQuat, align)
      ship.quaternion.copy(scratch.qFinal)

      const arcScale = T.MathUtils.lerp(a.flightStartScale, pad.worldScale, easeInterval(u, 0.08, 0.95))
      ship.scale.setScalar(arcScale)
      ship.visible = true
      const flamePower = 1 - easeInterval(u, 0.85, 1)
      setShipFlame(ship, flamePower, t)
    } else if (phase === 'map') {
      if (reduce) a.takeoff = 1
      else if (a.takeoff < 1) a.takeoff = Math.min(1, a.takeoff + step / 0.72)

      if (a.takeoff < 1) {
        const u = easeInterval(a.takeoff, 0, 1)
        const p0 = a.takeoffPos
        const p3 = orbitPos
        scratch.p1.copy(p0).addScaledVector(a.takeoffUp, a.takeoffScale * 3.4)
        scratch.p2
          .copy(p0)
          .lerp(p3, 0.65)
          .add(v(w * 0.04, h * 0.14, 160))
        cubicBezier(p0, scratch.p1, scratch.p2, p3, u, scratch.cur)
        ship.position.copy(scratch.cur)

        const uNext = Math.min(1, u + 0.04)
        cubicBezier(p0, scratch.p1, scratch.p2, p3, uNext, scratch.ahead)
        scratch.tan.copy(scratch.ahead).sub(scratch.cur)
        if (scratch.tan.lengthSq() > 1e-4) {
          scratch.qPath.setFromEuler(
            scratch.euler.set(0.13 * u, -0.28 * u, Math.atan2(scratch.tan.y, scratch.tan.x)),
          )
        } else {
          scratch.qPath.copy(orbitQuat)
        }
        scratch.qFinal
          .copy(a.takeoffQuat)
          .slerp(scratch.qPath, easeInterval(u, 0.05, 0.45))
          .slerp(orbitQuat, easeInterval(u, 0.55, 1))
        ship.quaternion.copy(scratch.qFinal)
        ship.scale.setScalar(T.MathUtils.lerp(a.takeoffScale, s.r, u))
        ship.visible = true
        setShipFlame(ship, 0.4 + 0.85 * sin(u * PI), t)
      } else {
        ship.position.copy(orbitPos)
        ship.quaternion.copy(orbitQuat)
        ship.scale.setScalar(s.r)
        ship.visible = true
        setShipFlame(ship, 0.85, t)
      }
    } else {
      ship.visible = false
      setShipFlame(ship, 0, t)
    }

    // --- W-cap bird choreography ---
    const baseBirdLx = 0.66
    const arriveBirdLx = 0.58
    const byeBirdLx = 0.9
    const byeBirdLz = 0.2
    const birdLz = 0.3
    const birdPortScale = dockSize * 0.235
    const bw = baseWalk.current
    const faceHappy = cover && facePop > 0 && now - facePop < 1350
    const birdTapped = cover && bw.birdPop > 0 && now - bw.birdPop < 1400
    // The bird yields to the walker, never the other way round. Use distance
    // so reversing direction or stopping under the bird is seamless.
    const clearance = 1 - easeInterval(Math.hypot(bw.x - baseBirdLx, bw.z - birdLz), 0.29, 0.63)
    const boarding = dep && bw.departStartX < baseBirdLx ? easeInterval(dep.board, 0, 0.24) : 0
    const rise = useBaseModel ? Math.max(clearance, boarding) : 0
    const baseBirdZ = birdLz - 0.18 * rise
    const lift = rise * (0.62 + bw.jumpY * 0.72) * dockSize

    if (departing && dep) {
      const follow = dep.birdFollow
      const depBirdLx = useBaseModel ? baseBirdLx : bw.departBirdLx
      const depBirdLz = useBaseModel ? baseBirdZ : bw.departBirdLz
      const startX = toPortX(depBirdLx)
      const startY = toPortY(0, depBirdLz) + dock.current.position.y + lift
      const cheerHop = follow < 0.02 ? (1 - rise) * Math.abs(sin(t * 9.5)) * dockSize * 0.05 : 0
      bird.root.visible = follow < 0.99
      bird.root.position.set(
        startX + follow * w * 0.46,
        startY + cheerHop + follow * h * 0.58 + sin(follow * PI) * h * 0.09,
        toPortZ(0, depBirdLz) * (1 - follow * 0.55),
      )
      bird.root.rotation.set(
        follow > 0.02 ? -0.22 * sin(follow * PI) : 0.026,
        follow > 0.02 ? 0.72 : 0.25,
        follow > 0.02 ? -0.18 : -0.04,
      )
      bird.root.scale.setScalar(birdPortScale * (1 - 0.35 * follow) * Math.max(0.01, arrivalDock + follow))
      bird.update(t, follow > 0.02 || rise > 0.05 ? 'fly' : 'idle')
    } else if (arrive && arr) {
      // Welcome ('arrive'): bird glides down alongside the rocket, settles beside you & bounces happily!
      const land = arr.birdLand
      const rem = 1 - land
      const endX = toPortX(arriveBirdLx)
      const endY = toPortY(0, birdLz) + dock.current.position.y
      const welcomeHop = rem <= 0.04 ? Math.abs(sin(t * 4.8)) * dockSize * 0.016 : 0
      const settleBounce = land > 0.85 && land < 1 ? sin(((land - 0.85) / 0.15) * PI) * dockSize * 0.045 : 0
      bird.root.visible = land > 0.01
      bird.root.position.set(
        endX + rem * w * 0.26,
        endY + rem * h * 0.52 + sin(land * PI) * h * 0.05 + settleBounce + welcomeHop,
        toPortZ(0, birdLz),
      )
      bird.root.rotation.set(
        rem > 0.04 ? 0.14 * rem : 0.026,
        T.MathUtils.lerp(-0.92, -0.46, easeInterval(land, 0.35, 1)),
        rem > 0.04 ? 0.14 * rem : 0.04,
      )
      bird.root.scale.setScalar(birdPortScale * T.MathUtils.lerp(0.75, 1, land))
      bird.update(t, rem > 0.04 ? 'fly' : 'idle')
    } else if (inPort) {
      const lx = useBaseModel ? baseBirdLx : byeBirdLx
      const lz = useBaseModel ? baseBirdZ : byeBirdLz
      const happyHop =
        !reduce && (faceHappy || birdTapped)
          ? Math.abs(sin(((now - Math.max(facePop, bw.birdPop)) / 1000) * 9.5)) * dockSize * 0.045
          : 0
      bird.root.visible = arrivalDock > 0.002
      bird.root.position.set(
        toPortX(lx) * arrivalDock,
        (toPortY(0, lz) + lift) * arrivalDock + dock.current.position.y + happyHop * (1 - rise),
        toPortZ(0, lz) * arrivalDock,
      )
      // Turn to the camera for the greeting, then resume watching the walker.
      const lookAtWalker = clamp(Math.atan2(bw.x - baseBirdLx, bw.z - birdLz + 0.55), -0.58, 0.58)
      const greet = birdTapped && now - bw.birdPop < 1000
      bw.birdFacing = reduce ? 0 : T.MathUtils.damp(bw.birdFacing, greet ? 1 : 0, 12, step)
      bird.root.rotation.set(0.026, useBaseModel ? lookAtWalker * (1 - bw.birdFacing) : -0.76, 0.04)
      bird.root.scale.setScalar(birdPortScale * arrivalDock)
      bird.update(t, rise > 0.05 ? 'fly' : bye || birdTapped ? 'wave' : 'idle')
    } else {
      if (flying && flight) {
        a.birdAway = Math.max(a.birdAway, flight.bird)
        a.birdLeaving = true
      } else if (phase === 'walk') {
        a.birdAway = reduce ? 1 : Math.min(1, a.birdAway + step / 0.45)
        a.birdLeaving = true
      } else if (phase === 'map') {
        a.birdAway = reduce ? 0 : Math.max(0, a.birdAway - step / 0.72)
        if (a.birdAway > 0) a.birdLeaving = false
      }

      const away = easeInterval(a.birdAway, 0, 1)
      const introGlide =
        !reduce && intro < 0.85 && a.birdAway < 0.05 ? 1 - easeInterval(intro, 0.04, 0.82) : 0
      const introActive = introGlide > 0.01
      const inFlight = (a.birdAway > 0.015 && a.birdAway < 0.995) || introActive
      const homeX = b.x - w / 2
      const homeY = h / 2 - b.y - b.r * 0.97 + (mobile ? 59 : 0)
      const bob = sin(t * 2.6) * (1 - away) * (1 - introGlide)
      const climbSpanY = h + b.r * 3.4
      const arcX = a.birdLeaving
        ? sin(away * PI * 0.95) * (mobile ? w * 0.16 : w * 0.13) - away * b.r * 0.85
        : -sin(away * PI * 0.85) * (mobile ? w * 0.08 : w * 0.09) - away * b.r * 1.15
      const settleHop =
        !a.birdLeaving && a.birdAway > 0.005 && a.birdAway < 0.16
          ? sin((1 - a.birdAway / 0.16) * PI) * b.r * 0.1
          : 0
      const introX = -introGlide * (b.r * 2.2)
      const introY = introGlide * (h * 0.28 + b.r * 1.4)
      const arcY = away * climbSpanY + sin(away * PI) * h * (a.birdLeaving ? 0.06 : -0.04) + settleHop

      bird.root.visible = a.birdAway < 0.995
      bird.root.position.set(homeX + arcX + introX, homeY + bob * 2 + arcY + introY, 1350)
      const turnBlend = Math.max(sin(away * PI), sin(introGlide * PI))
      const yaw = a.birdLeaving
        ? T.MathUtils.lerp(0.42, 0.92, easeInterval(away, 0, 0.4)) - 0.55 * easeInterval(away, 0.48, 1)
        : T.MathUtils.lerp(0.42, 0.88, Math.max(easeInterval(away, 0.06, 0.45), introGlide * 0.6))
      const roll = a.birdLeaving ? -0.07 - 0.16 * turnBlend : -0.07 + 0.14 * turnBlend
      const pitch = inFlight ? (a.birdLeaving ? -0.22 : 0.14) * turnBlend : 0.026
      bird.root.rotation.set(pitch, yaw, roll)
      bird.root.scale.setScalar(b.r * (1 - 0.08 * away))
      bird.update(t, inFlight ? 'fly' : (t + 2) % 12 < 3.3 ? 'wave' : 'idle')
    }

    // --- Astronauts on Base Star Port ('cover'/'depart') & Host Star Port ('arrive'/'bye') ---
    if (arrivalDock > 0.002) {
      const plazaLz = 0.26
      const deckY = toPortY(0.01, plazaLz)
      const deckZ = toPortZ(0.01, plazaLz)
      const astroScale = dockSize * 0.28
      const shade = activePort.shade
      // The bird and rocket travel outside the dock group. Project them back
      // onto its tilted deck and fade by altitude through takeoff and landing.
      const deckScale = dockSize * arrivalDock
      const relativeY = (y: number) => (y - dock.current.position.y) / deckScale
      if (bird.root.visible) {
        const z = useBaseModel ? baseBirdZ : departing ? bw.departBirdLz : arrive ? birdLz : byeBirdLz
        const x = bird.root.position.x / deckScale - portShiftX / dockSize
        const lift = Math.max(0, relativeY(bird.root.position.y) - toPortY(0, z) / dockSize)
        const weight = (1 - easeInterval(lift, 0, 0.33)) / (1 + 6 * lift)
        shade.spot(x, z, 0.245, 0.19, 0.56 * weight)
        shade.spot(x, z + 0.009, 0.134, 0.083, 0.78 * weight * weight)
      }
      if (ship.visible) {
        const lift = Math.max(0, relativeY(ship.position.y) - rocketRestY / deckScale)
        const weight = 1 - easeInterval(lift, 0, 0.5)
        const x = ship.position.x / deckScale - portShiftX / dockSize
        shade.spot(x, -0.02, 0.4, 0.34, 0.84 * weight, 0.021)
        for (const side of [-1, 1]) {
          shade.spot(x + side * 0.209, -0.02 + side * 0.065, 0.116, 0.108, 0.83 * weight, 0.021)
        }
      }

      if (cover || departing) {
        if (pilot) pilot.root.visible = false
        const hasSender = !!senderActor
        const boardProgress = dep ? dep.board : 0
        const boardGone = dep ? dep.boarded : 0

        // Free-roaming Base walking (WASD / Arrow keys / Click-to-Walk / Space jump!)
        let curLx = hasSender ? 0.14 : bw.x
        let curLz = hasSender ? plazaLz : bw.z
        let moving = false
        let travYaw = bw.yaw

        if (cover) {
          let mx =
            (input.keys.has('d') || input.keys.has('arrowright') ? 1 : 0) -
            (input.keys.has('a') || input.keys.has('arrowleft') ? 1 : 0)
          let mz =
            (input.keys.has('s') || input.keys.has('arrowdown') ? 1 : 0) -
            (input.keys.has('w') || input.keys.has('arrowup') ? 1 : 0)
          if (mx || mz) {
            bw.target = null
            const len = Math.hypot(mx, mz)
            mx /= len
            mz /= len
            moving = true
          } else if (bw.target) {
            const dx = bw.target.x - bw.x
            const dz = bw.target.z - bw.z
            const dist = Math.hypot(dx, dz)
            if (dist < 0.045) {
              bw.target = null
            } else {
              mx = dx / dist
              mz = dz / dist
              moving = true
            }
          }

          const speed = 1.15
          if (moving) {
            const [nx, nz] = clampBaseWalk(bw.x + mx * speed * step, bw.z + mz * speed * step)
            // Stop click-to-walk cleanly if blocked by an obstacle
            const movedDist = Math.hypot(nx - bw.x, nz - bw.z)
            if (bw.target && movedDist < speed * step * 0.15) bw.target = null
            bw.x = nx
            bw.z = nz
            const desiredYaw = Math.atan2(mx, mz)
            const deltaYaw = Math.atan2(sin(desiredYaw - bw.yaw), cos(desiredYaw - bw.yaw))
            bw.yaw += deltaYaw * Math.min(1, step * 11)
            bw.cycle += step * 10.5
          } else if (faceHappy) {
            const deltaYaw = Math.atan2(sin(0.06 - bw.yaw), cos(0.06 - bw.yaw))
            bw.yaw += deltaYaw * Math.min(1, step * 8)
          }
          bw.pace = T.MathUtils.damp(bw.pace, moving ? 1 : 0, 11, step)

          // Jump physics on Base plaza
          if (input.jump !== bw.lastJump && bw.jumpY <= 0.005) {
            bw.lastJump = input.jump
            bw.jumpV = 1.65
          }
          if (bw.jumpY > 0 || bw.jumpV > 0) {
            bw.jumpY += bw.jumpV * step
            bw.jumpV -= 5.8 * step
            if (bw.jumpY <= 0) {
              bw.jumpY = 0
              bw.jumpV = 0
            }
          }

          // Destination ring pulse while click-to-walk is active
          if (bw.target) {
            walkRing.visible = true
            walkRing.position.set(bw.target.x, 0.016, bw.target.z)
            const pulse = 0.88 + 0.16 * sin(t * 7.5)
            walkRing.scale.setScalar(pulse)
          } else {
            walkRing.visible = false
          }

          // Proximity detection for 3D 收集小屋 doorway & Rocket bridge
          const nearCabin = Math.hypot(bw.x - -0.58, bw.z - 0.24) < 0.44
          const nearRocket = bw.x > 1.08 && Math.abs(bw.z + 0.02) < 0.34
          const nextProx = nearCabin ? 'cabin' : nearRocket ? 'rocket' : null
          if (nextProx !== bw.proximity) {
            bw.proximity = nextProx
            onBaseProximity?.(nextProx)
          }

          curLx = bw.x
          curLz = bw.z
          travYaw = bw.yaw
        } else {
          // Departing seamlessly from your exact prior spot (Base plaza, Host Welcome, or Host Farewell bridge)!
          walkRing.visible = false
          const startX = bw.departStartX
          const startZ = bw.departStartZ
          curLx = T.MathUtils.lerp(startX, padLocalX - 0.08, boardProgress)
          curLz = T.MathUtils.lerp(startZ, -0.02, boardProgress)
          travYaw = T.MathUtils.lerp(bw.departStartYaw, 1.32, easeInterval(boardProgress, 0, 0.25))
        }

        const travX = toPortX(curLx)
        const jumpLift = cover ? bw.jumpY * dockSize * 0.72 : 0
        const travY =
          toPortY(0.01, curLz) +
          jumpLift +
          (departing ? Math.abs(sin(boardProgress * PI * 4)) * dockSize * 0.038 : 0) +
          boardProgress * dockSize * 0.12
        const travScale = astroScale * (1 - boardGone)
        traveler.root.visible = boardGone < 0.99
        traveler.root.position.set(travX, travY, toPortZ(0.01, curLz))
        traveler.root.scale.setScalar(Math.max(0.0001, travScale))
        traveler.root.rotation.set(0.075, travYaw, 0.012)

        if (!cover || moving || bw.jumpY || faceHappy || bw.target) bw.lastActive = now
        const rest = (now - Math.max(phaseStart, bw.lastActive)) / 1000
        const baseAction =
          departing && boardProgress > 0.02
            ? 'walk'
            : bw.pace > 0.12
              ? 'walk'
              : faceHappy
                ? 'cheer'
                : !reduce && rest % 20 > 16 && rest % 20 < 19
                  ? 'stargaze'
                  : 'idle'
        traveler.update(t, baseAction, {
          expression:
            !reduce && baseAction === 'idle'
              ? gestureAt('base', rest, false, false, bw.proximity === 'rocket')
              : undefined,
          balance: 0,
          pitch: 0,
          slope: 0,
          jump: cover ? clamp(bw.jumpY * 2.2, 0, 1) : 0,
          pace: departing && boardProgress > 0.02 ? 1 : bw.pace,
          cycle: departing ? t * 10 : bw.cycle,
        })
        const lift = (travY - toPortY(0.01, curLz)) / dockSize
        shade.suit(traveler.legs, curLx, curLz, travYaw, travScale / dockSize, lift)

        // Previous host seeing you off ONLY when departing from a collaborator's galaxy!
        if (senderActor) {
          const hop =
            departing && dep && dep.liftoff > 0 && dep.liftoff < 0.78
              ? Math.abs(sin(t * 7.5)) * dockSize * 0.03
              : 0
          senderActor.root.visible = true
          senderActor.root.position.set(toPortX(-0.62), deckY + hop, deckZ)
          senderActor.root.scale.setScalar(astroScale)
          senderActor.root.rotation.set(0.075, departing ? 0.62 : 0.45, 0.018)
          senderActor.update(t, 'wave')
          shade.suit(senderActor.legs, -0.62, plazaLz, senderActor.root.rotation.y, 0.28, hop / dockSize)
        }
      } else if (pilot) {
        // Distinct choreography for Welcome ('arrive') vs Farewell ('bye'):
        // - Welcome ('arrive'): Host stands close to center cheering joyfully, YOU meet them in the middle!
        // - Farewell ('bye'): Host stands back on the left plaza waving goodbye, while YOU & W-cap bird
        //   stand right by the rocket's boarding bridge turning back over your shoulder to wave goodbye!
        if (senderActor) senderActor.root.visible = false

        if (arrive && arr) {
          const hostLx = -0.52
          const travEndLx = 0.06
          pilot.root.visible = true
          pilot.root.position.set(toPortX(hostLx), deckY, deckZ)
          pilot.root.scale.setScalar(astroScale)
          pilot.root.rotation.set(0.075, 0.52, 0.018)
          // Enthusiastic welcome cheer while rocket descends & you approach, then warm alternating greet!
          const hostGreet = arr.disembark < 0.85 || t % 5.5 < 2.6 ? 'cheer' : 'wave'
          pilot.update(t, hostGreet)

          const emerged = arr.emerged
          const walkP = arr.disembark
          const walking = emerged > 0.02 && walkP < 0.99
          const curLx = T.MathUtils.lerp(HOST_PAD_X - 0.12, travEndLx, walkP)
          const curLz = T.MathUtils.lerp(-0.02, plazaLz, walkP)
          const curScale = astroScale * emerged
          traveler.root.visible = emerged > 0.02
          traveler.root.position.set(toPortX(curLx), toPortY(0.01, curLz), toPortZ(0.01, curLz))
          traveler.root.scale.setScalar(Math.max(0.0001, curScale))
          traveler.root.rotation.set(
            0.075,
            walking ? T.MathUtils.lerp(-1.28, -0.44, easeInterval(walkP, 0.72, 1)) : -0.44,
            -0.015,
          )
          traveler.update(t, walking ? 'walk' : 'waveLeft', {
            balance: 0,
            pitch: 0,
            slope: 0,
            jump: 0,
            pace: walking ? 1 : 0,
            cycle: t * 10.5,
          })
          shade.suit(pilot.legs, hostLx, plazaLz, pilot.root.rotation.y, 0.28)
          shade.suit(traveler.legs, curLx, curLz, traveler.root.rotation.y, curScale / dockSize)
        } else {
          // Host Farewell ('bye'): Host stands left seeing you off; YOU & bird pause at the boarding bridge waving back!
          const hostLx = -0.62
          const byeTravLx = 0.56
          const byeTravLz = 0.16
          pilot.root.visible = true
          pilot.root.position.set(toPortX(hostLx), deckY, deckZ)
          pilot.root.scale.setScalar(astroScale)
          pilot.root.rotation.set(0.075, 0.56, 0.018)
          pilot.update(t, 'wave')

          traveler.root.visible = true
          traveler.root.position.set(toPortX(byeTravLx), toPortY(0.01, byeTravLz), toPortZ(0.01, byeTravLz))
          traveler.root.scale.setScalar(astroScale)
          traveler.root.rotation.set(0.075, -0.76, -0.015)
          traveler.update(t, 'waveLeft')

          shade.suit(pilot.legs, hostLx, plazaLz, pilot.root.rotation.y, 0.28)
          shade.suit(traveler.legs, byeTravLx, byeTravLz, traveler.root.rotation.y, 0.28)
        }
      }
      shade.commit()
    }
  })

  return (
    <>
      <group ref={dock}>
        <primitive object={hostPort} />
        <primitive
          object={basePort.root}
          onPointerMove={(e: { stopPropagation: () => void; object: T.Object3D }) => {
            if (phase !== 'cover') return
            const hit = isDescendant(e.object, basePort.cabin)
            if (hit) e.stopPropagation()
            if (hit !== cabinHover.current) {
              cabinHover.current = hit
              document.body.style.cursor = hit ? 'pointer' : ''
            }
          }}
          onPointerOut={() => {
            if (cabinHover.current) {
              cabinHover.current = false
              document.body.style.cursor = ''
            }
          }}
          onClick={(e: { stopPropagation: () => void; object: T.Object3D; point: T.Vector3 }) => {
            if (phase !== 'cover') return
            if (isDescendant(e.object, basePort.cabin)) {
              e.stopPropagation()
              onOpenCabin?.()
              return
            }
            // Click anywhere on the Base deck floor to smoothly walk your astronaut there!
            e.stopPropagation()
            const local = basePort.root.worldToLocal(e.point.clone())
            const [tx, tz] = clampBaseWalk(local.x, local.z)
            baseWalk.current.target = { x: tx, z: tz }
          }}
        />
        {pilot && <primitive object={pilot.root} />}
        <primitive object={traveler.root} />
        {extraSender && <primitive object={extraSender.root} />}
      </group>
      <primitive
        object={bird.root}
        onClick={(e: { stopPropagation: () => void }) => {
          if (phase !== 'cover') return
          e.stopPropagation()
          baseWalk.current.birdPop = performance.now()
          onBaseBirdTap?.()
        }}
      />
      <primitive
        object={ship}
        onClick={
          phase === 'cover'
            ? (e: { stopPropagation: () => void }) => {
                e.stopPropagation()
                baseWalk.current.target = { x: 1.38, z: -0.02 }
              }
            : undefined
        }
      />
    </>
  )
}

function Scene({ data }: { data: SceneProps }) {
  const crew = useCrew(data)
  const landedShip = useModel(() => {
    const model = createShip()
    model.traverse((m) => {
      if (m instanceof T.Mesh && !m.material.transparent) {
        m.castShadow = true
        m.receiveShadow = !!m.material.isMeshStandardMaterial
      }
    })
    setShipFlame(model, 0, 0)
    return model
  }, [])
  const { gl, camera, scene } = useThree()
  useEffect(() => {
    gl.compile(landedShip, camera, scene)
  }, [gl, camera, scene, landedShip, data.low])
  useEffect(() => {
    if (!data.captureRef) return
    data.captureRef.current = () => {
      gl.render(scene, camera)
      return gl.domElement
    }
    return () => {
      if (data.captureRef) data.captureRef.current = null
    }
  }, [gl, scene, camera, data.captureRef])
  const beacon = useRef<PadBeacon>({
    ready: false,
    docked: false,
    worldPos: v(),
    worldUp: v(0, 1, 0),
    worldQuat: new T.Quaternion(),
    worldScale: 60,
  })
  const [previous, setPrevious] = useState(data.repos)
  const inPortPhase =
    data.phase === 'cover' || data.phase === 'depart' || data.phase === 'arrive' || data.phase === 'bye'
  const ids = data.repos.map((r) => r?.url).join('|')
  useEffect(() => {
    if (inPortPhase) {
      setPrevious([undefined, undefined, undefined])
      return
    }
    const timer = setTimeout(() => setPrevious(data.repos), data.reduce ? 0 : 460)
    return () => clearTimeout(timer)
  }, [ids, data.reduce, inPortPhase])
  return (
    <>
      <Lights
        span={Math.max(630, data.ui.w * 0.7, data.ui.h * 0.88)}
        low={data.low}
        mood={data.skyMood ?? 'day'}
      />
      <group visible={!data.room || data.time >= 0 || data.room.entering != null}>
        <Backdrop props={data} />
        {!inPortPhase &&
          [
            ...data.repos.map((repo, slot) => ({ repo, slot, retiring: false })),
            ...previous
              .map((repo, slot) => ({ repo, slot, retiring: true }))
              .filter(({ repo }) => !data.reduce && repo && !data.repos.some((r) => r?.url === repo.url)),
          ].map(({ repo, slot, retiring }) =>
            repo ? (
              <World
                key={repo.url}
                repo={repo}
                slot={slot}
                props={data}
                crew={crew}
                landedShip={landedShip}
                beacon={beacon}
                retiring={retiring}
              />
            ) : null,
          )}
        <Travelers props={data} beacon={beacon} />
      </group>
      {(data.phase === 'cover' || data.phase === 'walk') && (
        <Suspense fallback={null}>
          <Interior data={data} />
        </Suspense>
      )}
    </>
  )
}

const stageEvents: typeof events = (store) => {
  const defaults = events(store)
  const press = new T.Vector2()
  let dragged = false
  let ignoreClick = false
  return {
    ...defaults,
    compute(event, state, previous) {
      if (event.type === 'pointerdown') {
        press.set(event.clientX, event.clientY)
        dragged = false
      } else if (event.buttons || event.type === 'pointerup' || event.type === 'click') {
        // A drag may finish directly over the same resident where it began.
        dragged ||= Math.hypot(event.clientX - press.x, event.clientY - press.y) >= 6
      }
      ignoreClick = dragged && event.type === 'click'
      defaults.compute?.(event, state, previous)
    },
    filter(hits) {
      if (ignoreClick) return []
      const front = hits.find(({ object, point }) => {
        for (let node: T.Object3D | null = object; node; node = node.parent) {
          if (!node.visible) return false
          // The orthographic camera looks down -Z. Terrain itself isn't an event target.
          if (node.userData.planetSurface && point.z < node.matrixWorld.elements[14]) return false
        }
        return true
      })
      return front ? [front] : []
    },
  }
}

export default function Stage(props: SceneProps) {
  return (
    <Canvas
      events={stageEvents}
      frameloop={props.paused ? 'never' : 'always'}
      shadows={props.low ? false : 'soft'}
      className="stage"
      orthographic
      camera={{ position: [0, 0, 3700], near: 0.1, far: 9000, zoom: 1 }}
      dpr={props.low ? 1 : [1, 1.75]}
      gl={{
        antialias: !props.low,
        alpha: true,
        powerPreference: 'high-performance',
        toneMapping: T.NoToneMapping,
      }}
    >
      <Scene data={props} />
    </Canvas>
  )
}
