import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { LiveMiniature } from './LiveMiniature'
import { Walkers, useCrew } from './Walkers'
import { Rivers } from './Rivers'
import { riverSegments } from './streams'
import { prepareWorld, type WorldModel } from './worldBuilder'
import { archiveBase } from './planets'
import { Contact, Friends, Records } from './Habitat'
import { locals, meetAt } from './sites'
import { createPort } from './spaceport'
import { distantPlanet, glowTexture, luckyStar, release, v } from './galaxy'
import { createAstronaut, createShip, createBird } from './mascots'
import { clamp, easeInterval, flightAt, type UI, type Phase } from './layout'
import { planetScale, themeOf, type Repo } from './model'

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
  go?: number | { gate: number }
}
export type SceneProps = {
  ui: UI
  snapshot?: boolean
  greeting: number
  paused: boolean
  repos: (Repo | undefined)[]
  phase: Phase
  input: Motion
  avatar: string
  visitor?: string
  reduce: boolean
  time: number
  riverTime: number
  low: boolean
  onReady: () => void
}
const { sin, cos, PI } = Math
function useModel<TObj extends T.Object3D>(make: () => TObj, deps: any[]) {
  const m = useMemo(make, deps)
  useEffect(() => () => release(m), [m])
  return m
}
function Lights({ span, low }: { span: number; low: boolean }) {
  const { gl, scene } = useThree()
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
  return (
    <>
      <hemisphereLight args={['#fff7f2', '#d1bfea', 1.35]} />
      <directionalLight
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
      <directionalLight color="#b6ceff" position={[3, 1.6, -3]} intensity={2.35} />
    </>
  )
}
function Backdrop({ props }: { props: SceneProps }) {
  const { ui, reduce, phase, input, time } = props
  const back = useRef<T.Group>(null!)
  const amount = useRef(1)
  const { w, h, mobile } = ui
  const saturn = useModel(() => distantPlanet('#6056af', '#e7aeff'), [])
  const stars = useMemo(() => Array.from({ length: 4 }, luckyStar), [])
  useEffect(() => () => stars.forEach(release), [stars])
  useFrame(({ clock }, dt) => {
    const target = phase === 'map' && time < 0 ? 1 : 0
    amount.current =
      phase === 'flight'
        ? flightAt(performance.now() - input.start).orbit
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
        position={[w * (mobile ? -0.39 : -0.19), h * 0.328, 0]}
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
type WorldProps = {
  props: SceneProps
  repo: Repo
  slot: number
  crew: ReturnType<typeof useCrew>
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
  retiring,
  model,
  recipe,
}: WorldProps & { model: WorldModel; recipe: Repo }) {
  const { ui, phase, input, reduce, time } = props
  const main = slot === 1 && !retiring,
    pos = ui.slots[slot],
    h = ui.h,
    w = ui.w
  const { planet, undergrowth } = model
  const theme = themeOf(recipe)
  const cluster = useMemo(() => locals(recipe, planet), [planet])
  const halo = useMemo(glowTexture, [])
  useEffect(() => () => halo.dispose(), [halo])
  const ref = useRef<T.Group>(null!),
    terrain = useRef<T.Group>(null!)
  const house = useMemo(() => archiveBase(theme), [theme])
  const offset = useRef({ x: pos.x + (slot - 1) * w * 0.12, y: pos.y, r: 0, z: main ? 0 : -500 })
  const growth = useRef(1)
  const shown = useRef(false)
  const archiveRotation = useMemo(() => new T.Quaternion().setFromEuler(new T.Euler(-0.15, 0.17, 0)), [])
  const toGround = main && time < 0 && (phase === 'walk' || phase === 'flight')
  const focus = main && time >= 0
  const riverTime = focus ? time : props.riverTime
  const channels =
    main && !recipe.isEmpty && (focus || phase === 'walk') ? riverSegments(repo, riverTime) : []
  const show = !retiring && (phase === 'map' || toGround || focus)
  const right = v(1, 0, 0),
    look = v(0, 0.765, 0.644).normalize()
  const arrival = useMemo(
    () =>
      new T.Quaternion().setFromEuler(
        theme === 'forest'
          ? new T.Euler(0.349, -0.286, 0.077)
          : theme === 'ice'
            ? new T.Euler(0.209, -0.566, 0.185)
            : new T.Euler(0.165, -0.455, 0.039),
      ),
    [theme],
  )
  const motion = useRef({
    rotation: new T.Quaternion(),
    goal: null as T.Quaternion | null,
    lastReset: input.reset,
    onFoot: false,
  })
  useFrame(({ clock }, delta) => {
    const dt = clamp(delta, 0, 0.056),
      t = reduce ? 0 : clock.elapsedTime
    if (planet.userData.waterTime) planet.userData.waterTime.value = t
    const ms = performance.now() - input.start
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
    const targetY = h * 0.555 + range * look.y
    const sideFlight = !!flight && !main && !retiring
    const exit = sideFlight ? 1 - flight.orbit : show ? 0 : 1
    const targetX = ox + (w * 0.5 - ox) * advance + (slot - 1) * w * 0.16 * exit
    const targetR = sideFlight ? r * flight.orbit : show ? r + (range - r) * advance : 0
    const targetHeight = oy + (targetY - oy) * advance
    const speed = flying ? 24 : phase === 'map' && !retiring ? 10 : 8.2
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
      m.rotation.setFromEuler(
        new T.Euler(
          0.1 + 0.026 * sin(t * 0.74 + slot) + (main ? input.pitch : 0),
          0.09 * sin(t * 0.32 + slot * 4) + (main ? input.yaw : 0),
          (slot - 1) * -0.1,
        ),
      )
      if (toGround) m.rotation.slerp(arrival, advance)
    } else if (!focus) {
      if (m.lastReset !== input.reset || !m.onFoot) {
        m.goal = null
        m.rotation.copy(arrival)
        m.lastReset = input.reset
      }
      if (input.go !== undefined) {
        const go = input.go
        const target =
          typeof go === 'number'
            ? go
            : planet.userData.obstacles?.find((b: { gate?: number }) => b.gate === go.gate)?.center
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
        m.rotation.premultiply(new T.Quaternion().setFromAxisAngle(right, -dt * y * 0.62 + dy / range))
        m.rotation.premultiply(
          new T.Quaternion().setFromAxisAngle(v(0, -look.z, look.y), -dt * x * 0.62 - dx / range),
        )
        input.walk = performance.now()
        input.dir = Math.atan2(-x - (dx / range) * 30, y - (dy / range) * 30)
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
    const aim = focus ? archiveRotation : m.rotation
    const turnSpeed = manual ? 7 : focus ? 8.2 : phase === 'walk' && !m.goal ? 11 : flying ? 22 : 15
    terrain.current.quaternion.slerp(aim, reduce ? 1 : 1 - Math.exp(-dt * turnSpeed))
    if (toGround && phase === 'walk') {
      const pin = document.getElementById('archivePin')
      if (pin) {
        const pt = house.clone().multiplyScalar(1.46).applyQuaternion(terrain.current.quaternion)
        const left = off.x + pt.x * off.r,
          top = off.y - pt.y * off.r
        pin.style.display =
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
    }
    const goal = focus ? clamp((time + 1) / Math.max(repo.events.length, 1)) : 1
    growth.current += (goal - growth.current) * lerp
    terrain.current.scale.setScalar(0.78 + 0.22 * growth.current)
    const stage = clamp(growth.current * 1.45)
    planet.children.forEach((part, i) => {
      if (i >= (theme === 'forest' ? 5 : 3)) part.scale.setScalar(0.62 + stage * 0.38)
    })
  }, -1)
  return (
    <group ref={ref}>
      <mesh position={[0, 0, -1.08]}>
        <planeGeometry args={[4.15, 4.15]} />
        <meshBasicMaterial
          map={halo}
          color={theme === 'forest' ? '#56ddcd' : theme === 'ice' ? '#64b9ff' : '#ff9bce'}
          transparent
          opacity={0.32}
          depthWrite={false}
          blending={T.AdditiveBlending}
        />
      </mesh>
      <group ref={terrain}>
        <primitive object={planet} />
        {main && !props.snapshot && !focus && <LiveMiniature planet={planet} repo={recipe} />}
        {main && (
          <Walkers
            crew={crew}
            props={props}
            planet={planet}
            repo={recipe}
            target={motion.current.rotation}
          />
        )}
        {(!focus || time > 0) && <primitive object={undergrowth} />}
        {(!focus || time >= 0.35 * (repo.events.length - 1)) && (
          <Friends cluster={cluster} reduce={reduce} focus={main} />
        )}
        <Rivers planet={planet} theme={theme} channels={channels} time={riverTime} reduce={reduce} />
        {focus && <Records repo={repo} time={time} channels={channels.length} reduce={reduce} />}
      </group>
    </group>
  )
}
function Travelers({ props }: { props: SceneProps }) {
  const {
    ui: { w, h, mobile, bird: b, ship: s },
    input,
    phase,
    reduce,
    avatar,
  } = props
  const ship = useModel(createShip, [])
  const bird = useMemo(createBird, []),
    pilot = useMemo(() => createAstronaut(avatar), [avatar])
  useEffect(() => () => release(bird.root), [bird])
  useEffect(() => () => release(pilot.root), [pilot])
  const port = useModel(createPort, [])
  const appear = useRef(0)
  const orbit = useRef(1)
  const voyage = useRef({ travel: 0, craft: 1, dock: 0 })
  const dock = useRef<T.Group>(null!)
  useEffect(() => {
    appear.current = performance.now()
  }, [props.greeting])
  const shade1 = useRef<T.Group>(null!),
    shade2 = useRef<T.Group>(null!)
  useFrame(({ clock }, dt) => {
    const t = reduce ? 0 : clock.elapsedTime,
      now = performance.now(),
      elapsed = now - input.start,
      intro = (now - appear.current) / 1000
    const flying = phase === 'flight',
      bye = phase === 'bye'
    const flight = flying ? flightAt(elapsed) : null
    // When the traveler skips or reverses mid-flight, start from the pose
    // that was actually on screen. A new phase resets the wall clock.
    const q = voyage.current
    const step = reduce ? 10 : Math.min(dt, 0.06)
    q.travel = flight?.travel ?? T.MathUtils.damp(q.travel, phase === 'walk' ? 1 : 0, 11, step)
    q.craft = flight?.craft ?? T.MathUtils.damp(q.craft, phase === 'map' ? 1 : 0, 11, step)
    const f = q.travel
    orbit.current = flight
      ? flight.orbit
      : T.MathUtils.damp(orbit.current, phase === 'map' ? 1 : 0, 7, reduce ? 10 : dt)
    q.dock = bye ? (reduce ? 1 : easeInterval(elapsed, 120, 800)) : T.MathUtils.damp(q.dock, 0, 8, step)
    const arrival = q.dock
    const inPort = arrival > 0.002
    const coast = sin(t * 0.7)
    const lift = sin(f * PI)
    const radius = mobile ? Math.min(h * 0.67, w * 0.89) : h * 0.73
    const touchdown = themeOf(props.repos[1]!) === 'ice' ? 0.05 : 0.18
    ship.position.set(
      (s.x - w * 0.5) * (1 - f) + radius * touchdown * f + lift * w * (mobile ? 0.045 : 0.07),
      (h * 0.5 - s.y) * (1 - f) + coast * 5 * (1 - f) + lift * h * 0.07 - h * 0.047 * f,
      1200,
    )
    ship.rotation.set(0.13, -0.28, 0.48 + 0.04 * coast - 1.34 * f + 0.18 * lift)
    const craft = q.craft
    ship.scale.setScalar(s.r * (1 + 0.48 * lift) * craft)
    ship.visible = inPort || craft > 0.005
    const dockSize = Math.min(h * 0.35, w * 0.354)
    dock.current.visible = inPort
    dock.current.scale.setScalar(arrival)
    dock.current.position.y = (arrival - 1) * h * 0.24
    port.position.set(0, -h * 0.117, 0)
    port.rotation.x = 0.266
    port.scale.setScalar(dockSize)
    if (inPort) {
      const blend = bye ? 1 : arrival
      ship.position.x = T.MathUtils.lerp(ship.position.x, dockSize * (mobile ? 1.02 : 1.33), blend)
      ship.position.y = T.MathUtils.lerp(
        ship.position.y,
        -h * 0.117 + dockSize * 0.57 + (1 - arrival) * h * 0.14,
        blend,
      )
      ship.position.z *= 1 - blend
      ship.scale.setScalar(ship.scale.x * (1 - blend) + dockSize * 0.39 * arrival)
      ship.rotation.z = T.MathUtils.lerp(ship.rotation.z, 0.44, blend)
    }
    const bob = sin(t * 2.6)
    bird.root.visible = inPort || orbit.current > 0.005
    bird.root.position.set(b.x - w / 2, h / 2 - b.y - b.r * 0.97 + bob * 2 + (mobile ? 59 : 0), 1350)
    bird.root.rotation.set(0.026, 0.42, -0.07)
    bird.root.scale.setScalar(b.r * orbit.current)
    if (inPort) {
      const blend = bye ? 1 : arrival
      bird.root.position.x = T.MathUtils.lerp(bird.root.position.x, dockSize * 0.173 * arrival, blend)
      bird.root.position.y = T.MathUtils.lerp(
        bird.root.position.y,
        (-h * 0.117 - dockSize * 0.096) * arrival + dock.current.position.y,
        blend,
      )
      bird.root.position.z = T.MathUtils.lerp(bird.root.position.z, dockSize * 0.38 * arrival, blend)
      bird.root.scale.setScalar(bird.root.scale.x * (1 - blend) + dockSize * 0.26 * arrival)
    }
    if (!reduce && !bye && intro < 1.4) bird.root.scale.multiplyScalar(clamp((intro - 0.4) * 2.2))
    if (!reduce && bye) bird.root.scale.multiplyScalar(clamp((2850 - elapsed) / 450))
    bird.update(t, bye || (t + 2) % 12 < 3.3 ? 'wave' : 'idle')
    if (inPort) {
      pilot.root.position.set(-dockSize * 0.35, -h * 0.117 - dockSize * 0.079, dockSize * 0.3)
      pilot.root.scale.setScalar(dockSize * 0.316)
      pilot.root.rotation.set(0.077, 0.28, 0.021)
      shade1.current.position.copy(pilot.root.position)
      shade1.current.position.z -= 0.004 * dockSize
      shade2.current.position.set(dockSize * 0.173, -h * 0.117 - dockSize * 0.096, dockSize * 0.38)
      shade2.current.position.z -= 0.004 * dockSize
      shade1.current.scale.setScalar(pilot.root.scale.x * 2.25)
      shade2.current.scale.setScalar(bye ? (bird.root.scale.x * 2.28) / arrival : 0)
      pilot.update(t, 'wave')
    }
  })
  return (
    <>
      <group ref={dock}>
        <group ref={shade1}>
          <Contact size={1} />
        </group>
        <group ref={shade2}>
          <Contact size={1} />
        </group>
        <primitive object={port} />
        <primitive object={pilot.root} />
      </group>
      <primitive object={bird.root} />
      <primitive object={ship} />
    </>
  )
}
function Scene({ data }: { data: SceneProps }) {
  const crew = useCrew(data)
  const [previous, setPrevious] = useState(data.repos)
  const ids = data.repos.map((r) => r?.url).join('|')
  useEffect(() => {
    const timer = setTimeout(() => setPrevious(data.repos), data.reduce ? 0 : 460)
    return () => clearTimeout(timer)
  }, [ids, data.reduce])
  return (
    <>
      <Lights span={Math.max(630, data.ui.w * 0.7, data.ui.h * 0.88)} low={data.low} />
      <Backdrop props={data} />
      {[
        ...data.repos.map((repo, slot) => ({ repo, slot, retiring: false })),
        ...previous
          .map((repo, slot) => ({ repo, slot, retiring: true }))
          .filter(({ repo }) => !data.reduce && repo && !data.repos.some((r) => r?.url === repo.url)),
      ].map(({ repo, slot, retiring }) =>
        repo ? (
          <World key={repo.url} repo={repo} slot={slot} props={data} crew={crew} retiring={retiring} />
        ) : null,
      )}
      <Travelers props={data} />
    </>
  )
}
export default function Stage(props: SceneProps) {
  return (
    <Canvas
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
