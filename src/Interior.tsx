import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { createRoomModel } from './roomModel'
import { createAstronaut } from './mascots'
import { release } from './galaxy'
import { ContactShadows } from './contactShadows'
import { Companion, PassingStar } from './RoomCrew'
import { crewX, crewZ, nearbyExhibit, roomStep, stops, type Exhibit, type RoomVisit } from './room'
import { RoomCamera, roomScale } from './RoomCamera'
import { gestureAt, starPass } from './gestures'
import type { SceneProps } from './Stage'

export default function Interior({ visit, data }: { visit: RoomVisit; data: SceneProps }) {
  const { kind, members, onNear, onExhibit, blocked } = visit
  const { reduce, input } = data
  const room = useMemo(() => createRoomModel(kind), [kind])
  const hero = useMemo(() => createAstronaut(data.visitor, { visitor: true, chart: true }), [data.visitor])
  const shadows = useMemo(() => {
    const shade = new ContactShadows(16)
    for (const stop of stops[kind]) {
      shade.spot(stop.x, stop.z + 0.13, 1.32, 1.06, 0.75)
      shade.spot(stop.x, stop.z + 0.04, 0.7, 0.52, 0.74, 0.824)
    }
    shade.commit(true)
    return shade
  }, [kind])
  useEffect(() => () => release(room), [room])
  useEffect(() => () => release(hero.root), [hero])
  useEffect(() => () => release(shadows), [shadows])
  const player = useMemo(
    () => ({
      x: kind === 'archive' ? -0.91 : 0,
      z: 1.52,
      yaw: 0.24,
      cycle: 0,
      idle: 0,
      pace: 0,
      social: 0,
      attention: -1,
      hover: -1,
      pass: undefined as ReturnType<typeof starPass>,
      gloves: [] as T.Group[],
      target: null as { x: number; z: number } | null,
      near: undefined as Exhibit | undefined,
    }),
    [kind],
  )
  useLayoutEffect(() => {
    player.social = 0
    player.gloves.length = 0
    player.attention = player.hover = -1
  }, [player, members[0]?.login, members.length])
  const marker = useRef<T.Mesh>(null!)
  useFrame(({ clock }, elapsed) => {
    const t = reduce ? 0 : clock.elapsedTime
    const dt = Math.min(0.055, elapsed)
    const key = (name: string, arrow: string) => Number(input.keys.has(name) || input.keys.has(arrow))
    let dx = key('d', 'arrowright') - key('a', 'arrowleft')
    let dz = key('s', 'arrowdown') - key('w', 'arrowup')
    if (blocked || dx || dz) player.target = null
    if (blocked) dx = dz = 0
    if (player.target) {
      dx = player.target.x - player.x
      dz = player.target.z - player.z
    }
    const distance = Math.hypot(dx, dz)
    const stride = Math.min(distance, dt * 3.25)
    const step = distance < 0.015 ? 0 : stride / distance
    const next = roomStep(player.x + dx * step, player.z + dz * step, members.length)
    const advanced = Math.hypot(next.x - player.x, next.z - player.z)
    if (distance < 0.03 || advanced < stride * 0.08) player.target = null
    if (advanced > 0.001) {
      player.x = next.x
      player.z = next.z
      player.idle = 0
      player.cycle += advanced * 5.3
      const turn = Math.atan2(dx, dz) - player.yaw
      player.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (reduce ? 1 : 1 - Math.exp(-dt * 14))
    } else player.idle += dt
    player.pace = T.MathUtils.damp(player.pace, advanced > 0.001 ? 1 : 0, 16, dt)
    const near = nearbyExhibit(kind, player.x, player.z)
    if (near !== player.near) {
      player.near = near
      onNear(near)
    }
    hero.root.position.set(player.x, 0.01, player.z)
    room.animate(t, dt, near, reduce)
    room.userData.sightline.set(reduce ? 0 : -player.x * 0.007, reduce ? 0 : (player.z - 1.52) * 0.006)
    hero.root.rotation.y = player.yaw
    hero.update(t, player.pace > 0.1 ? 'walk' : 'idle', {
      balance: 0,
      pitch: -0.24,
      jump: 0,
      slope: 0,
      pace: player.pace,
      cycle: player.cycle,
      expression: reduce ? undefined : gestureAt('base', player.idle, false, false, true),
    })
    if (!blocked && !reduce) player.social += Math.min(elapsed, 0.12)
    let closest = 1.36
    let attention = -1
    for (let i = 0; i < members.length; i++) {
      const x = crewX(i, members.length)
      shadows.spot(x, crewZ, 0.43, 0.34, 0.7)
      const distance = Math.hypot(player.x - x, player.z - crewZ)
      if (distance < closest) {
        closest = distance
        attention = i
      }
    }
    const highlight = members.findIndex((member) => member.login === visit.highlighted)
    player.attention = highlight >= 0 ? highlight : player.hover >= 0 ? player.hover : attention
    player.pass = reduce ? undefined : starPass(player.social, members.length, player.attention)
    shadows.suit(hero.legs, player.x, player.z, player.yaw, 0.56)
    shadows.commit()
    marker.current.visible = !!player.target
    if (player.target) marker.current.position.set(player.target.x, 0.021, player.target.z)
  }, -2)
  return (
    <group scale={roomScale}>
      {visit.entering == null && data.time < 0 && <RoomCamera visit={visit} data={data} player={player} />}
      <primitive object={room} />
      <primitive object={shadows} />
      <primitive object={hero.root} scale={0.56} />
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.012}
        onClick={(e) => {
          if (blocked) return
          const local = e.object.worldToLocal(e.point.clone())
          player.target = roomStep(local.x, -local.y, members.length)
        }}
      >
        <planeGeometry args={[8.14, 5.15]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <mesh ref={marker} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.12, 0.155, 32]} />
        <meshBasicMaterial color="#ffe8a4" />
      </mesh>
      {stops[kind].map(({ id, x, z }) => (
        <mesh
          key={id}
          position={[x, 0.88, z]}
          rotation-y={-0.088 * x}
          onClick={() => !blocked && onExhibit(id)}
        >
          <boxGeometry args={[1.52, 1.76, 0.9]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      ))}
      {members.map((member, i) => (
        <Companion
          key={i}
          seat={i}
          count={members.length}
          member={member}
          x={crewX(i, members.length)}
          player={player}
          highlighted={visit.highlighted === member.login}
          onTravel={visit.onTravel}
          reduce={reduce}
        />
      ))}
      {members.length > 1 && !reduce && <PassingStar player={player} />}
    </group>
  )
}
