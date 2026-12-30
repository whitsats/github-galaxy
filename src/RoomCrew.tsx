import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import type { Contributor } from './api'
import { createAstronaut } from './mascots'
import { glowTexture, release } from './galaxy'
import { crewZ } from './room'
import { crewCue, easeGesture, type starPass } from './gestures'
import { starShape } from './mascotGeometry'

const trims = ['#42d3bf', '#ff9c46', '#af91ef']

type CompanionProps = {
  member: Contributor
  seat: number
  count: number
  x: number
  player: {
    x: number
    z: number
    attention: number
    hover: number
    social: number
    pass: ReturnType<typeof starPass>
    gloves: T.Group[]
  }
  highlighted: boolean
  onTravel: (login: string) => void
  reduce: boolean
}

export function Companion({
  member,
  seat,
  count,
  x,
  player,
  highlighted,
  onTravel,
  reduce,
}: CompanionProps) {
  const astronaut = useMemo(
    () => createAstronaut(undefined, { trim: trims[seat], swappable: true }),
    [seat],
  )
  useLayoutEffect(() => astronaut.setPortrait(member.avatarUrl), [astronaut, member.avatarUrl])
  useEffect(() => () => release(astronaut.root), [astronaut])
  const greeting = useRef<number | null>(null)
  useLayoutEffect(() => {
    greeting.current = null
  }, [member.login, count])
  useFrame((_, dt) => {
    const actor = astronaut.root
    if (reduce) {
      actor.rotation.y = -x * 0.075
      astronaut.update(0, 'idle')
      return
    }
    const t = player.social
    const cue = crewCue(t, seat, count, player.attention)
    const focused = player.attention === seat
    const dx = player.x - x
    if (focused) {
      greeting.current ??= t
      cue.turn =
        highlighted || player.hover === seat ? 0.23 : Math.atan2(dx, Math.max(player.z - crewZ, 0.3))
      cue.action = dx > 0 ? 'wave' : 'waveLeft'
      cue.weight = easeGesture(t - greeting.current, 1.68)
    } else greeting.current = null
    const { pass } = player
    const receive =
      pass && (seat === pass.left || seat === pass.right)
        ? {
            arm: seat === pass.left ? 1 : 0,
            lift: seat === pass.left ? pass.leftLift : pass.rightLift,
            weight: pass.weight,
          }
        : undefined
    if (pass && receive) {
      player.gloves[seat] = astronaut.elbows[receive.arm]
      cue.action = 'idle'
      cue.weight = pass.weight
      cue.nod = (0.22 - pass.arc * 0.82) * pass.weight
    }
    const facing = cue.turn - x * 0.075
    actor.rotation.y += (facing - actor.rotation.y) * (1 - Math.exp(-dt * 7))
    astronaut.update(t + seat * 1.27, cue.action, {
      pitch: 0.04 - cue.nod,
      balance: -0.066 * cue.turn,
      slope: 0,
      jump: 0,
      pace: 0,
      cycle: 0,
      actionWeight: cue.weight,
      glance: focused ? 0 : cue.turn * 0.32,
      pass: receive,
    })
  }, -1)
  return (
    <group position={[x, 0.01, crewZ]} scale={0.435}>
      <primitive object={astronaut.root} />
      <mesh
        position={[0, 1.04, 0]}
        onPointerOver={() => {
          player.hover = seat
        }}
        onPointerOut={() => {
          if (player.hover === seat) player.hover = -1
        }}
        onClick={(event) => {
          event.stopPropagation()
          onTravel(member.login)
        }}
      >
        <boxGeometry args={[1.45, 2.15, 1]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  )
}

// The path starts and ends at the animated mittens. Sample the joints
// after the crew update so a turn or a camera drag cannot detach the star.
export function PassingStar({ player }: { player: CompanionProps['player'] }) {
  const star = useRef<T.Group>(null!)
  const other = useMemo(() => new T.Vector3(), [])
  const shape = useMemo(() => starShape(0.118, 5, 0.51), [])
  useFrame(({ camera }) => {
    const obj = star.current
    const { pass, gloves } = player
    obj.visible = !!pass
    if (!pass || !obj.parent) return
    const { left, right, travel, arc, weight } = pass
    const from = gloves[right].localToWorld(obj.position.set(0, -0.278, 0.07))
    const to = gloves[left].localToWorld(other.set(0, -0.278, 0.07))
    obj.parent.worldToLocal(from.lerp(to, travel))
    obj.position.y += 0.07 + 0.56 * arc
    obj.scale.setScalar(weight * (1 + arc * 0.12))
    obj.quaternion.copy(camera.quaternion)
    obj.rotateY(Math.sin(travel * Math.PI * 2) * 0.6)
    obj.rotateZ(travel * Math.PI * 2 - 0.16)
  })
  return (
    <group ref={star} visible={false}>
      <mesh>
        <extrudeGeometry
          args={[shape, { depth: 0.034, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 }]}
        />
        <meshStandardMaterial color="#ffcb45" emissive="#ff9612" emissiveIntensity={0.85} />
      </mesh>
      <sprite scale={0.58}>
        <spriteMaterial
          map={glowTexture()}
          color="#ffbc48"
          blending={T.AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </sprite>
    </group>
  )
}
