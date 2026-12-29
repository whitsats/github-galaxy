import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useEffect, useRef } from 'react'
import * as T from 'three'
import { createAstronaut } from './mascots'
import { release, v } from './galaxy'
import { terrainProbe, walkerSpot } from './footing'
import { Contact } from './Habitat'
import { clamp, flightAt } from './layout'
import { themeOf, type Repo } from './model'
import type { SceneProps } from './Stage'

const UP = v(0, 1, 0)

function useAstronaut(avatar: string | undefined, pilot: boolean) {
  const actor = useMemo(() => {
    const model = createAstronaut(avatar, !pilot)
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
  planet,
  probe,
  target,
  explorer,
  pilot = false,
}: {
  actor: ReturnType<typeof useAstronaut>
  props: SceneProps
  theme: ReturnType<typeof themeOf>
  planet: T.Group
  target: T.Quaternion
  explorer: T.Vector3
  probe: ReturnType<typeof terrainProbe>
  pilot?: boolean
}) {
  const ripples = useRef<T.Group>(null!)
  const feet = useRef<T.Group>(null!),
    shade = useRef<T.Group>(null!)
  const state = useMemo(
    () => ({
      normal: v(),
      x: v(),
      z: v(),
      goal: v(),
      check: v(),
      world: v(),
      previous: v(),
      frame: new T.Matrix4(),
      inv: new T.Quaternion(),
      heading: new T.Quaternion(),
      bearing: pilot ? -0.48 : 0.25,
      travel: 0,
      walking: 0,
      reset: -1,
      amount: 0,
    }),
    [planet],
  )
  useFrame(({ clock }, dt) => {
    const { input, reduce, ui } = props
    const { normal, x, z, goal, check, world, inv, heading, frame, previous } = state
    const now = performance.now(),
      t = reduce ? 0 : clock.elapsedTime
    const elapsed = Math.min(dt, 0.075)
    const arriving = props.phase === 'flight'
    const active = props.phase === 'walk' && props.time < 0
    const amount = arriving ? flightAt(now - input.start).crew : active ? 1 : 0
    state.amount += (amount - state.amount) * (reduce || arriving ? 1 : 1 - Math.exp(-elapsed * 14))
    feet.current.visible = state.amount > 0.002
    if (!feet.current.visible) {
      state.reset = -1
      return
    }
    const terrain = planet.parent!
    // Camera follows the explorer. The guide walks to catch up and actually
    // keeps its last ground position between steps.
    inv.copy(!active || pilot ? terrain.quaternion : target).invert()
    walkerSpot(theme, pilot, goal).applyQuaternion(inv)
    // Use the bases of the actual trees, towers and crystals as round
    // footprints. Steering moves the character around these, independent of the camera.
    for (let pass = 0; pass < 3; pass++) {
      let shifted = false
      for (const { center, radius } of planet.userData.obstacles ?? []) {
        const min = radius + 0.055
        if (center.distanceToSquared(goal) < min * min) {
          check.copy(goal).sub(center)
          if (check.lengthSq() < 1e-8) check.set(1, 0, 0).applyQuaternion(inv)
          goal
            .copy(center)
            .addScaledVector(check.normalize(), min + 0.003)
            .normalize()
          shifted = true
        }
      }
      if (pilot && goal.distanceToSquared(explorer) < 0.172 ** 2) {
        check.copy(goal).sub(explorer)
        if (check.lengthSq() < 1e-7) check.set(1, 0, 0).applyQuaternion(inv)
        goal.copy(explorer).addScaledVector(check.normalize(), 0.177).normalize()
        shifted = true
      }
      if (!shifted) break
    }
    const reset = input.reset !== state.reset
    if (reset || reduce) normal.copy(goal)
    else normal.lerp(goal, 1 - Math.exp(-elapsed * (pilot ? 9 : 25))).normalize()
    if (!pilot) explorer.copy(normal)
    const distance = reset ? 0 : previous.distanceTo(normal)
    state.reset = input.reset
    state.travel += Math.min(0.085, distance)
    previous.copy(normal)
    state.walking += (Number(distance > 0.0008) - state.walking) * (1 - Math.exp(-elapsed * 16))
    const headingGoal = state.walking > 0.19 ? input.dir : pilot ? -0.48 : 0.24
    state.bearing +=
      Math.atan2(Math.sin(headingGoal - state.bearing), Math.cos(headingGoal - state.bearing)) *
      (reduce ? 1 : 1 - Math.exp(-elapsed * 10))
    inv.copy(terrain.quaternion).invert()
    world.copy(normal).applyQuaternion(terrain.quaternion)
    z.set(1, 0, 0).cross(world).normalize().applyQuaternion(inv)
    x.crossVectors(normal, z).normalize()
    heading.setFromAxisAngle(UP, state.bearing)
    const group = feet.current
    group.quaternion.setFromRotationMatrix(frame.makeBasis(x, normal, z)).multiply(heading)
    const scale = (ui.mobile ? 0.111 : 0.098) * (pilot ? 0.91 : 1)
    group.scale.setScalar(scale * state.amount)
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
    const u = clamp((now - input.jump) / 650)
    const jump = pilot ? 0 : 4 * u * (1 - u)
    const wet = theme === 'peach' ? 0 : 1 - T.MathUtils.smoothstep(base, 0.969, 0.983)
    const touchdown = arriving ? Math.sin(Math.PI * amount) * 0.48 : 0
    actor.root.position.y = touchdown + jump * (reduce ? 0.4 : 1.33) - wet * 0.13 * (1 - jump)
    shade.current.visible = wet < 0.5
    ripples.current.visible = wet > 0.04
    if (ripples.current.visible) {
      for (const [i, ring] of ripples.current.children.entries()) {
        const p = (t * 0.84 + i * 0.5) % 1
        ring.scale.setScalar(0.34 + p * 0.47)
        ;(ring as T.Mesh<T.RingGeometry, T.MeshBasicMaterial>).material.opacity =
          wet * (1 - p) * 0.85 * (1 - jump)
      }
    }
    const walking = state.walking > 0.08
    const greeting = pilot && !walking && !reduce && (now - input.start < 1750 || t % 17 > 15.1)
    const action = walking
      ? 'walk'
      : greeting
        ? 'wave'
        : pilot && !reduce && t % 13 > 11.4
          ? 'point'
          : 'idle'
    actor.update(t, action, {
      pitch: Math.asin(clamp(world.z)) * Math.cos(state.bearing),
      slope,
      jump,
      balance: pilot ? 0.145 : -0.025,
      pace: reduce ? 0 : state.walking,
      cycle: state.travel * 70,
    })
    shade.current.position.y = 0.018
    shade.current.rotation.z = Math.atan(slope / 0.38)
    shade.current.scale.set(1 - jump * 0.46, 1, 1 - jump * 0.46)
  })
  return (
    <group ref={feet}>
      <group ref={shade}>
        <Contact plane size={1.43} opacity={0.64} />
        <group position={[-0.19, 0.003, 0.107]}>
          <Contact plane size={0.54} opacity={0.79} />
        </group>
        <group position={[0.19, 0.003, 0.003]}>
          <Contact plane size={0.54} opacity={0.79} />
        </group>
      </group>
      <group ref={ripples} position-y={0.024}>
        {[0, 1].map((i) => (
          <mesh key={i} rotation-x={-Math.PI / 2}>
            <ringGeometry args={[0.966, 1, 48]} />
            <meshBasicMaterial color="#eaffff" transparent depthWrite={false} />
          </mesh>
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
  repo,
  target,
}: {
  props: SceneProps
  planet: T.Group
  repo: Repo
  crew: ReturnType<typeof useCrew>
  target: T.Quaternion
}) {
  const explorer = useMemo(() => v(), [planet])
  const probe = useMemo(() => terrainProbe(planet, themeOf(repo), !!repo.isEmpty), [planet])
  return (
    <>
      <Walker
        actor={crew.traveler}
        props={props}
        theme={themeOf(repo)}
        planet={planet}
        probe={probe}
        target={target}
        explorer={explorer}
      />
      <Walker
        actor={crew.pilot}
        props={props}
        theme={themeOf(repo)}
        planet={planet}
        probe={probe}
        target={target}
        explorer={explorer}
        pilot
      />
    </>
  )
}
