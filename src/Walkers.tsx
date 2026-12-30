import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useEffect, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { createAstronaut } from './mascots'
import { release, v } from './galaxy'
import { terrainProbe, walkerSpot } from './footing'
import { ContactShadows } from './contactShadows'
import { SnowTrail } from './snow'
import { gestureAt } from './gestures'
import { clamp, easeInterval, flightAt } from './layout'
import { themeOf, type Repo } from './model'
import { allObstacles, dryEnough, type LandingPad } from './sites'
import {
  CREW_GAP,
  isClearOnSphere,
  resolveOnSphere,
  stepOnSphere,
  walkerRadius,
  type SlideMemory,
} from './collision'
import type { SceneProps } from './Stage'
import { sound } from './sound'

const UP = v(0, 1, 0)
const STEP_DUST_GEO = new T.SphereGeometry(0.11, 8, 8)
const STEP_DIRS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI * 2) / 8 + 0.18
  return [Math.cos(a), Math.sin(a)] as const
})
const PHOTO_LEFT = v(-0.092, 0.72, Math.sqrt(1 - 0.092 * 0.092 - 0.72 * 0.72))
const PHOTO_RIGHT = v(0.092, 0.72, Math.sqrt(1 - 0.092 * 0.092 - 0.72 * 0.72))
const photoCenterQ = new T.Quaternion()
const photoBaseInv = new T.Quaternion()
const photoTmp = v()
// Calibrated stride frequency (~2.2 full cycles/s at full walking speed) with frame-rate independent cap.
const STRIDE_PER_RAD = 23
const MAX_CYCLE_RATE = 15.5
const TRAIL_STEP = 0.036
const TRAIL_LIMIT = 28

type TrailState = {
  explorer: T.Vector3
  points: T.Vector3[]
  lastMoveMs: number
  reset: number
}

// Sample a point `backDist` arc radians behind the explorer along its recent breadcrumb path.
function sampleTrail(trail: TrailState, backDist: number, out: T.Vector3): boolean {
  const pts = trail.points
  if (pts.length < 2) return false
  let acc = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const seg = a.distanceTo(b)
    if (acc + seg >= backDist && seg > 1e-5) {
      const t = (backDist - acc) / seg
      out.copy(a).lerp(b, clamp(t)).normalize()
      return true
    }
    acc += seg
  }
  out.copy(pts[pts.length - 1]).normalize()
  return true
}

function useAstronaut(avatar: string | undefined, pilot: boolean) {
  const actor = useMemo(() => {
    const model = createAstronaut(avatar, { visitor: !pilot })
    model.root.traverse((m) => {
      if (m instanceof T.Mesh && !m.material.transparent) {
        m.castShadow = true
        m.receiveShadow = !!m.material.isMeshStandardMaterial
      }
    })
    return model
  }, [avatar, pilot])
  useEffect(() => () => release(actor.root), [actor])
  return actor
}

export function useCrew(props: SceneProps) {
  const traveler = useAstronaut(props.visitor, false)
  const pilot = useAstronaut(props.avatar, true)
  const { gl, camera, scene } = useThree()
  useEffect(() => {
    // Submit the visor, portrait and suit shaders while the planet is being
    // prepared. They share the real lighting and environment of the stage.
    gl.compile(traveler.root, camera, scene)
    gl.compile(pilot.root, camera, scene)
  }, [gl, camera, scene, traveler, pilot, props.low])
  return { traveler, pilot }
}

function Walker({
  actor,
  props,
  theme,
  repoUrl,
  planet,
  pad,
  probe,
  tracks,
  target,
  trail,
  crewPos,
  pilot = false,
}: {
  actor: ReturnType<typeof useAstronaut>
  props: SceneProps
  theme: ReturnType<typeof themeOf>
  repoUrl: string
  planet: T.Group
  pad: LandingPad
  target: T.Quaternion
  trail: TrailState
  probe: ReturnType<typeof terrainProbe>
  tracks?: SnowTrail
  crewPos?: MutableRefObject<{ explorer: T.Vector3; pilot: T.Vector3; ready: boolean }>
  pilot?: boolean
}) {
  const ripples = useRef<T.Group>(null!)
  const splash = useRef<T.Group>(null!)
  const splashMat = useMemo(
    () => new T.MeshBasicMaterial({ color: '#fff3d6', transparent: true, opacity: 0, depthWrite: false }),
    [],
  )
  useEffect(() => () => splashMat.dispose(), [splashMat])
  const feet = useRef<T.Group>(null!)
  const shade = useMemo(() => new ContactShadows(3), [])
  useEffect(() => () => release(shade), [shade])
  const state = useMemo(
    () => ({
      normal: v(),
      x: v(),
      z: v(),
      goal: v(),
      sideSpot: v(),
      followSpot: v(),
      poseSpot: v(),
      wasPosing: false,
      wasAirborne: false,
      splashAt: -10000,
      splashWet: false,
      splashScale: 1,
      hatch: v(),
      check: v(),
      delta: v(),
      velSmooth: v(),
      side: v(),
      world: v(),
      fallback: v(),
      shipProxy: { center: v(), radius: 0 },
      inv: new T.Quaternion(),
      heading: new T.Quaternion(),
      frame: new T.Matrix4(),
      bearing: pilot ? -0.48 : 0.24,
      cycle: 0,
      walking: 0,
      reset: -1,
      initialized: false,
      lastPhase: 'map' as SceneProps['phase'],
      slide: { sign: 0, flipLock: 0 } as SlideMemory,
    }),
    [repoUrl],
  )

  useFrame(({ clock }, dt) => {
    if (props.room) {
      if (props.time >= 0) feet.current.visible = false
      return
    }
    const { input, reduce, ui, phase, phaseStart, time, poseMode } = props
    const {
      normal,
      x,
      z,
      goal,
      sideSpot,
      followSpot,
      poseSpot,
      hatch,
      check,
      delta,
      velSmooth,
      side,
      world,
      fallback,
      shipProxy,
      inv,
      heading,
      frame,
    } = state
    const now = performance.now(),
      t = reduce ? 0 : clock.elapsedTime
    const elapsed = Math.min(Math.max(dt, 0.001), 0.056)
    const rest = (now - Math.max(phaseStart, trail.lastMoveMs, input.jump + 650)) / 1000
    const cycleSec = rest % 20
    const arriving = phase === 'flight' && !reduce
    const active = phase === 'walk' && time < 0

    if (!arriving && !active) {
      feet.current.visible = false
      state.initialized = false
      state.walking = 0
      velSmooth.set(0, 0, 0)
      state.lastPhase = phase
      return
    }

    const flight = arriving ? flightAt(now - phaseStart) : null
    // Both Host (pilot) and Explorer (!pilot) ride the rocket down together, stay inside until touchdown,
    // then emerge cleanly from the landed rocket doorway one right after the other!
    const exit = flight ? (pilot ? flight.pilotExit : flight.visitorExit) : 1
    if (arriving && exit <= 0.001) {
      feet.current.visible = false
      state.initialized = false
      state.walking = 0
      velSmooth.set(0, 0, 0)
      state.lastPhase = phase
      return
    }

    feet.current.visible = true
    const terrain = planet.parent!
    const visitorScale = ui.mobile ? 0.111 : 0.098
    const scale = visitorScale * (pilot ? 0.91 : 1)
    const bodyR = walkerRadius(scale)
    // Use true full-helmet separation between the two astronauts so they can never merge/overlap,
    // while keeping individual static-obstacle bodyR agile for bridges and narrow aisles.
    const companionDist = visitorScale * 1.56 + CREW_GAP

    inv.copy(!active || pilot ? terrain.quaternion : target).invert()
    walkerSpot(theme, pilot, sideSpot).applyQuaternion(inv).normalize()
    fallback.set(1, 0, 0).applyQuaternion(inv).normalize()

    const obstaclesWithShip = allObstacles(planet, true)
    const obstaclesNoShip = allObstacles(planet, false)
    const companion = pilot && trail.explorer.lengthSq() > 0.5 ? trail.explorer : undefined

    // Determine target goal:
    // - Explorer always tracks the walking spot (frozen during poseMode so orbiting the camera keeps them planted).
    // - Pilot steps neatly beside the explorer in poseMode, follows single-file while walking, and steps side-by-side when stopped in open space.
    // A portrait must anchor both feet to the planet even when movement is instant.
    // Otherwise the camera and pilot keep rotating each other on every frame.
    if (pilot && active && (!reduce || poseMode)) {
      if (poseMode && companion) {
        if (!state.wasPosing) {
          // Mirror the explorer's exact latitude on the leveled photo sphere:
          // Explorer stands at PHOTO_LEFT (-0.092, 0.72), Pilot stands at exact symmetric PHOTO_RIGHT (+0.092, 0.72).
          walkerSpot(theme, false, photoTmp)
          photoCenterQ.setFromUnitVectors(photoTmp, PHOTO_LEFT)
          photoBaseInv.copy(photoCenterQ).multiply(target).invert()
          poseSpot.copy(PHOTO_RIGHT).applyQuaternion(photoBaseInv).normalize()
        }
        goal.copy(poseSpot)
      } else {
        const hasTrail = sampleTrail(trail, companionDist + 0.036, followSpot)
        const explorerRecentlyMoved = now - trail.lastMoveMs < 550
        const sideOpen = isClearOnSphere(
          sideSpot,
          obstaclesWithShip,
          bodyR,
          companion,
          companionDist,
          0.022,
        )
        if (hasTrail && (explorerRecentlyMoved || !sideOpen)) {
          goal.copy(followSpot)
        } else {
          goal.copy(sideSpot)
        }
      }
    } else if (!pilot && active && poseMode && state.initialized) {
      // Keep explorer planted on the exact spot while the photo camera orbits around them.
      goal.copy(normal)
    } else {
      goal.copy(sideSpot)
    }
    state.wasPosing = !!poseMode

    // Always resolve the standing goal against every obstacle (including critters & landed ship).
    resolveOnSphere(goal, obstaclesWithShip, bodyR, fallback, companion, companionDist)

    let stepDist = 0
    let walkDrive = 0
    let desiredHeading = pilot ? -0.48 : 0.24
    const didReset = input.reset !== state.reset

    if (arriving) {
      // Both Host (pilot, first) and Explorer (!pilot, second) step cleanly out of the landed rocket doorway.
      delta.copy(goal).sub(pad.dir)
      delta.addScaledVector(pad.dir, -delta.dot(pad.dir))
      if (delta.lengthSq() < 1e-8) delta.copy(fallback)
      delta.normalize()
      side.crossVectors(pad.dir, delta).normalize()
      const rimStep = pad.radius * 0.72 + bodyR * 0.28
      const laneOffset = (pilot ? 0.028 : -0.028) * (1 - exit)
      hatch.copy(pad.dir).addScaledVector(delta, rimStep).addScaledVector(side, laneOffset).normalize()

      const prevX = normal.x,
        prevY = normal.y,
        prevZ = normal.z
      const shipClear = easeInterval(exit, 0.08, 0.48)
      shipProxy.center.copy(pad.dir)
      shipProxy.radius = pad.radius * shipClear
      const exitObstacles = shipClear > 0.01 ? [...obstaclesNoShip, shipProxy] : obstaclesNoShip

      normal.copy(hatch).lerp(goal, exit).normalize()
      resolveOnSphere(normal, exitObstacles, bodyR, fallback)
      if (!pilot) {
        trail.explorer.copy(normal)
        trail.points.length = 0
        trail.points.push(normal.clone())
      }

      const firstExitFrame = !state.initialized
      if (!firstExitFrame) {
        stepDist = Math.hypot(normal.x - prevX, normal.y - prevY, normal.z - prevZ)
      }
      state.initialized = true
      state.reset = input.reset

      if (crewPos) {
        if (pilot) {
          crewPos.current.pilot.copy(normal)
          crewPos.current.ready = true
        } else {
          crewPos.current.explorer.copy(normal)
        }
      }

      inv.copy(terrain.quaternion).invert()
      world.copy(normal).applyQuaternion(terrain.quaternion)
      z.set(1, 0, 0).cross(world).normalize().applyQuaternion(inv)
      x.crossVectors(normal, z).normalize()
      delta.copy(goal).sub(hatch)
      delta.addScaledVector(normal, -delta.dot(normal))
      const walkBearing = delta.lengthSq() > 1e-8 ? Math.atan2(delta.dot(x), delta.dot(z)) : desiredHeading
      if (firstExitFrame) state.bearing = walkBearing
      const turnToFront = easeInterval(exit, 0.78, 1)
      const diff = Math.atan2(
        Math.sin(desiredHeading - walkBearing),
        Math.cos(desiredHeading - walkBearing),
      )
      desiredHeading = walkBearing + diff * turnToFront
      walkDrive = exit < 0.96 ? clamp(Math.sin(clamp(exit / 0.96) * Math.PI) * 1.35, 0, 1) : 0
    } else {
      // Free roaming on foot with bounded tangent-sliding obstacle avoidance (never teleports or trembles).
      const snap = !state.initialized || didReset || reduce
      const prevX = normal.x,
        prevY = normal.y,
        prevZ = normal.z
      if (snap) {
        normal.copy(goal)
        state.initialized = true
        state.walking = 0
        state.slide.sign = 0
        state.slide.flipLock = 0
        velSmooth.set(0, 0, 0)
      } else {
        const alpha = 1 - Math.exp(-elapsed * (pilot ? 10 : 22))
        const maxArc = Math.min(0.09, elapsed * (pilot ? 1.65 : 1.95))
        stepOnSphere(
          normal,
          goal,
          alpha,
          obstaclesWithShip,
          bodyR,
          fallback,
          companion,
          companionDist,
          normal,
          maxArc,
          state.slide,
        )
        // Hard anti-overlap yield: if the explorer backs straight into the pilot,
        // the pilot smoothly steps clear around the explorer (never merging into one figure).
        if (pilot && companion) {
          const pairGapNow = normal.distanceTo(companion)
          if (pairGapNow < companionDist - 0.002) {
            delta.copy(normal).sub(companion)
            delta.addScaledVector(companion, -delta.dot(companion))
            if (delta.lengthSq() < 1e-8)
              delta.copy(fallback).addScaledVector(companion, -fallback.dot(companion))
            delta.normalize()
            const angle = 2 * Math.asin(Math.min(0.999, (companionDist + 0.006) * 0.5))
            check
              .copy(companion)
              .multiplyScalar(Math.cos(angle))
              .addScaledVector(delta, Math.sin(angle))
              .normalize()
            resolveOnSphere(check, obstaclesWithShip, bodyR, fallback, companion, companionDist)
            const yieldArc = Math.min(elapsed * 2.4, normal.distanceTo(check))
            if (yieldArc > 1e-4) {
              normal.lerp(check, clamp(yieldArc / Math.max(1e-4, normal.distanceTo(check)))).normalize()
              resolveOnSphere(normal, obstaclesWithShip, bodyR, fallback, companion, companionDist, 4)
            }
          }
        }
        stepDist = Math.hypot(normal.x - prevX, normal.y - prevY, normal.z - prevZ)
      }
      state.reset = input.reset

      // Record explorer breadcrumb trail for single-file companion following.
      if (!pilot) {
        trail.explorer.copy(normal)
        if (snap || trail.reset !== input.reset || !trail.points.length) {
          trail.points.length = 0
          trail.points.push(normal.clone())
          trail.reset = input.reset
        } else if (normal.distanceTo(trail.points[0]) >= TRAIL_STEP) {
          trail.points.unshift(normal.clone())
          if (trail.points.length > TRAIL_LIMIT) trail.points.pop()
        }
        if (!snap && stepDist / elapsed > 0.12 && stepDist > 0.0014) {
          trail.lastMoveMs = now
        }
      }

      if (pilot && crewPos) {
        crewPos.current.pilot.copy(normal)
        crewPos.current.ready = true
      } else if (!pilot && crewPos) {
        crewPos.current.explorer.copy(normal)
      }

      inv.copy(terrain.quaternion).invert()
      world.copy(normal).applyQuaternion(terrain.quaternion)
      z.set(1, 0, 0).cross(world).normalize().applyQuaternion(inv)
      x.crossVectors(normal, z).normalize()

      // Smooth velocity & ignore micro-nudges so hitting a corner settles calmly instead of trembling.
      const instSpeed = snap ? 0 : stepDist / elapsed
      if (instSpeed > 0.08 && stepDist > 0.0012) {
        delta.set(normal.x - prevX, normal.y - prevY, normal.z - prevZ).divideScalar(elapsed)
        delta.addScaledVector(normal, -delta.dot(normal))
        velSmooth.lerp(delta, 1 - Math.exp(-elapsed * 14))
      } else {
        velSmooth.multiplyScalar(Math.exp(-elapsed * 18))
      }
      const smoothSpeed = velSmooth.length()
      walkDrive = snap || stepDist <= 0.0012 ? 0 : clamp((smoothSpeed - 0.085) / 0.34)
      if (poseMode) {
        // Face straight into the orbiting photo camera with a subtle warm inward duo lean.
        desiredHeading = pilot ? -0.16 : 0.16
      } else if (walkDrive > 0.15 && smoothSpeed > 0.09) {
        desiredHeading = Math.atan2(velSmooth.dot(x), velSmooth.dot(z))
      } else if (!snap && !reduce && now - trail.lastMoveMs > 1800) {
        // During idle chats between the two astronauts, turn gently to look at each other.
        if (cycleSec >= 7 && cycleSec < 10) {
          desiredHeading = pilot ? -0.78 : 0.72
        } else if (stepDist <= 0.0012) {
          desiredHeading = state.walking > 0.05 ? state.bearing : desiredHeading
        }
      } else if (stepDist <= 0.0012 && !snap) {
        // Hold current facing calmly when blocked against an obstacle rather than flickering back to greeting pose.
        desiredHeading = state.walking > 0.05 ? state.bearing : desiredHeading
      }
    }

    state.lastPhase = phase

    const u = clamp((now - input.jump) / 650)
    const jump = pilot || arriving ? 0 : 4 * u * (1 - u)
    const airborne = jump > 0.06
    const targetWalk = airborne ? 0 : walkDrive
    state.walking += (targetWalk - state.walking) * (reduce ? 1 : 1 - Math.exp(-elapsed * 14))

    const stride = Math.floor(state.cycle / Math.PI + 0.5)
    if (!reduce && !airborne && stepDist > 0.0012) {
      state.cycle += Math.min(stepDist * STRIDE_PER_RAD, elapsed * MAX_CYCLE_RATE)
    }

    const headingLerp = reduce ? 1 : 1 - Math.exp(-elapsed * (arriving ? 14 : 9.5))
    state.bearing +=
      Math.atan2(Math.sin(desiredHeading - state.bearing), Math.cos(desiredHeading - state.bearing)) *
      headingLerp

    heading.setFromAxisAngle(UP, state.bearing)
    const group = feet.current
    group.quaternion.setFromRotationMatrix(frame.makeBasis(x, normal, z)).multiply(heading)
    const doorwayScale = arriving ? T.MathUtils.lerp(0.86, 1, easeInterval(exit, 0, 0.14)) : 1
    group.scale.setScalar(scale * doorwayScale)

    // The left and right boot can land at different elevations on a bank.
    function support(side: number) {
      check
        .set(0.19 * side, 0, 0.055 - 0.052 * side)
        .multiplyScalar(scale)
        .applyQuaternion(group.quaternion)
        .add(normal)
        .normalize()
      return probe(check) * check.dot(normal)
    }
    const left = support(-1),
      right = support(1),
      base = (left + right) * 0.5
    const slope = clamp((right - left) / scale, -0.22, 0.22)
    group.position.copy(normal).multiplyScalar(base - 0.0009)

    const wet = theme === 'peach' ? 0 : 1 - T.MathUtils.smoothstep(base, 0.969, 0.983)
    // Trigger takeoff / landing dust & water splash particles + grounded sound effects.
    if (!pilot && !reduce) {
      if (!state.wasAirborne && airborne) {
        state.splashAt = now
        state.splashWet = wet > 0.35
        state.splashScale = 0.72
        sound.playJump()
      } else if (state.wasAirborne && !airborne) {
        state.splashAt = now
        state.splashWet = wet > 0.35
        state.splashScale = 1.15
        sound.playLand(wet > 0.35)
      }
    }
    state.wasAirborne = airborne

    if (splash.current) {
      const su = (now - state.splashAt) / 480
      const activeSplash = !pilot && !reduce && su >= 0 && su < 1
      splash.current.visible = activeSplash
      if (activeSplash) {
        splashMat.color.set(state.splashWet ? '#b2f7ff' : '#fff3d6')
        splashMat.opacity = (1 - su) * (1 - su) * 0.82
        const reach = (0.28 + su * (state.splashWet ? 0.95 : 0.78)) * state.splashScale
        const arch = Math.sin(su * Math.PI) * (state.splashWet ? 0.68 : 0.32) * state.splashScale
        const bead = Math.max(0.001, (1 - su * 0.7) * (state.splashWet ? 0.85 : 1.05))
        splash.current.children.forEach((p, i) => {
          const [dx, dz] = STEP_DIRS[i]
          p.position.set(dx * reach, 0.06 + arch * (0.7 + (i % 2) * 0.35), dz * reach)
          p.scale.setScalar(bead)
        })
      }
    }

    actor.root.position.y = jump * (reduce ? 0.4 : 1.33) - wet * 0.13 * (1 - jump)
    shade.visible = wet < 0.5
    ripples.current.visible = wet > 0.04
    if (ripples.current.visible) {
      for (const [i, ring] of ripples.current.children.entries()) {
        const p = (t * 0.84 + i * 0.5) % 1
        ring.scale.setScalar(0.34 + p * 0.47)
        ;(ring as T.Mesh<T.RingGeometry, T.MeshBasicMaterial>).material.opacity =
          wet * (1 - p) * 0.85 * (1 - jump)
      }
    }

    const walking = !poseMode && state.walking > 0.08
    const idleLong = active && !walking && !reduce && !jump && rest > 1.6
    let action: Parameters<typeof actor.update>[1] = 'idle'
    if (poseMode) {
      action = pilot ? 'poseB' : 'poseA'
    } else if (walking) {
      action = 'walk'
    } else if (pilot && !reduce && (arriving || now - phaseStart < 1750)) {
      action = 'wave'
    } else if (idleLong) {
      if (cycleSec >= 7 && cycleSec < 10) {
        action = pilot && cycleSec < 8.4 ? 'point' : 'chat'
      } else if (cycleSec >= 16 && cycleSec < 19) {
        action = Math.floor(rest / 20) % 2 ? (pilot ? 'wave' : 'cheer') : 'stargaze'
      }
    }

    actor.update(t, action, {
      expression:
        action === 'idle' && idleLong
          ? gestureAt(theme, rest, pilot, wet > 0.1 || !dryEnough(theme, normal, 0.08))
          : action === 'walk' && theme === 'ice' && !reduce && active && !jump
            ? { gesture: 'balance', weight: state.walking }
            : undefined,
      pitch: Math.asin(clamp(world.z)) * Math.cos(state.bearing),
      slope,
      jump,
      balance: poseMode ? 0 : pilot ? 0.145 : -0.025,
      pace: reduce ? 0 : state.walking,
      cycle: state.cycle,
    })
    // A leg plants when its swing changes from positive to zero.
    const planted = stride !== Math.floor(state.cycle / Math.PI + 0.5)
    if (tracks && planted && walking && jump === 0 && dryEnough(theme, normal)) {
      tracks.step(group, actor.legs[stride % 2 ? 0 : 1], probe, t)
    }
    if (shade.visible) {
      shade.rotation.z = Math.atan(slope / 0.38)
      shade.suit(actor.legs, 0, 0, 0, 1, actor.root.position.y, slope)
      shade.commit()
    }
  })

  return (
    <group ref={feet}>
      <primitive object={shade} position-y={0.009} />
      <group ref={ripples} position-y={0.024}>
        {[0, 1].map((i) => (
          <mesh key={i} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.966, 1, 48]} />
            <meshBasicMaterial color="#eaffff" transparent depthWrite={false} />
          </mesh>
        ))}
      </group>
      <group ref={splash} visible={false}>
        {STEP_DIRS.map((_, i) => (
          <mesh key={i} geometry={STEP_DUST_GEO} material={splashMat} />
        ))}
      </group>
      <primitive object={actor.root} />
    </group>
  )
}

export function Walkers({
  crew,
  props,
  planet,
  pad,
  repo,
  target,
  crewPos,
}: {
  props: SceneProps
  planet: T.Group
  pad: LandingPad
  repo: Repo
  crew: ReturnType<typeof useCrew>
  target: T.Quaternion
  crewPos?: MutableRefObject<{ explorer: T.Vector3; pilot: T.Vector3; ready: boolean }>
}) {
  const trail = useMemo<TrailState>(
    () => ({ explorer: v(), points: [], lastMoveMs: -10000, reset: -1 }),
    [planet],
  )
  const theme = themeOf(repo)
  const probe = useMemo(() => terrainProbe(planet, theme, !!repo.isEmpty), [planet])
  const tracks = useMemo(
    () => (theme === 'ice' && !repo.isEmpty ? new SnowTrail() : undefined),
    [planet, theme, repo.isEmpty],
  )
  useEffect(
    () => () => {
      if (tracks) {
        tracks.dispose()
        release(tracks)
      }
    },
    [tracks],
  )
  useFrame(({ clock }) => {
    const walking = props.phase === 'walk' && props.time < 0
    tracks?.updateTrail(clock.elapsedTime, !props.reduce && (walking || props.phase === 'flight'))
  })
  return (
    <>
      {tracks && <primitive object={tracks} />}
      <Walker
        actor={crew.traveler}
        tracks={tracks}
        props={props}
        theme={theme}
        repoUrl={repo.url}
        planet={planet}
        pad={pad}
        probe={probe}
        target={target}
        trail={trail}
        crewPos={crewPos}
      />
      <Walker
        actor={crew.pilot}
        tracks={tracks}
        props={props}
        theme={theme}
        repoUrl={repo.url}
        planet={planet}
        pad={pad}
        probe={probe}
        target={target}
        trail={trail}
        crewPos={crewPos}
        pilot
      />
    </>
  )
}
