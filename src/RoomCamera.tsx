import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as T from 'three'
import { crewX, crewZ, stops, type RoomVisit } from './room'
import type { SceneProps } from './Stage'

export const roomScale = 110
const bounds = [
  [-4.2, 3.32, -2.77],
  [4.2, 3.32, -2.77],
  [-4.2, -0.44, -2.77],
  [4.2, -0.44, -2.77],
  [-4.2, -0.44, 2.65],
  [4.2, -0.44, 2.65],
  [-4.2, 1.4, 2.65],
  [4.2, 1.4, 2.65],
  [-4.2, 2.96, 0.43],
  [4.2, 2.96, 0.43],
].map(([x, y, z]) => new T.Vector3(x, y, z).multiplyScalar(roomScale))

type Props = { visit: RoomVisit; data: SceneProps; player: { x: number; z: number } }

export function RoomCamera({ visit, data, player }: Props) {
  const { w, h } = data.ui
  const { input, reduce } = data
  const camera = useMemo(() => new T.PerspectiveCamera(39, 1, 150, 3800), [])
  const state = useMemo(() => ({ yaw: 0.34, pitch: 0.46, focus: 0, scratch: new T.Vector3() }), [])
  const get = useThree((s) => s.get)
  const set = useThree((s) => s.set)
  // Use the same camera for the room's projection, floor ray casts and labels.
  // The orbit camera remains untouched while the player is indoors.
  useLayoutEffect(() => {
    const previous = get().camera
    set({ camera })
    return () => {
      // A resize indoors only updates the active perspective camera.
      if (previous instanceof T.OrthographicCamera) {
        const { width, height } = get().size
        previous.left = -width / 2
        previous.right = width / 2
        previous.top = height / 2
        previous.bottom = -height / 2
        previous.updateProjectionMatrix()
      }
      set({ camera: previous })
    }
  }, [camera, get, set])
  useFrame((_, dt) => {
    const mix = reduce ? 1 : 1 - Math.exp(-Math.min(dt, 0.06) * 6)
    state.focus += (Number(visit.closeUp) - state.focus) * mix
    const yaw = (visit.closeUp ? 0.04 : 0.34) + (input.roomYaw ?? 0) + (reduce ? 0 : player.x * 0.046)
    const pitch =
      (visit.closeUp ? 0.35 : w < h ? 0.57 : 0.46) +
      (input.roomPitch ?? 0) -
      (reduce ? 0 : player.z * 0.018)
    state.yaw += (yaw - state.yaw) * mix
    state.pitch += (pitch - state.pitch) * mix
    const distance = (w < h ? 12.1 : 10.65) * roomScale
    const depth = Math.cos(state.pitch) * distance
    camera.position.set(
      Math.sin(state.yaw) * depth,
      116 + Math.sin(state.pitch) * distance,
      Math.cos(state.yaw) * depth,
    )
    camera.lookAt(0, 116, 0)
    camera.updateMatrixWorld()
    camera.aspect = w / h
    camera.zoom = 1
    camera.updateProjectionMatrix()
    const p = state.scratch
    let left = Infinity,
      right = -Infinity,
      top = -Infinity,
      bottom = Infinity
    for (const corner of bounds) {
      p.copy(corner).project(camera)
      left = Math.min(left, p.x)
      right = Math.max(right, p.x)
      top = Math.max(top, p.y)
      bottom = Math.min(bottom, p.y)
    }
    // Reframe the group in camera space. Keep the end seats in shot when
    // orbiting, and leave headroom for nameplates and the passing star.
    if (state.focus > 0.001) {
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity
      const halfWidth = Math.max(1.88, Math.abs(crewX(0, visit.members.length)) + 0.61)
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? halfWidth : -halfWidth, i & 2 ? 2.04 : -0.29, i & 4 ? 1.73 : -0.64)
          .multiplyScalar(roomScale)
          .project(camera)
        x0 = Math.min(x0, p.x)
        x1 = Math.max(x1, p.x)
        y0 = Math.min(y0, p.y)
        y1 = Math.max(y1, p.y)
      }
      left = T.MathUtils.lerp(left, x0, state.focus)
      right = T.MathUtils.lerp(right, x1, state.focus)
      bottom = T.MathUtils.lerp(bottom, y0, state.focus)
      top = T.MathUtils.lerp(top, y1, state.focus)
    }
    const pad = h < 510 ? 92 : 138
    camera.zoom = Math.max(
      0.05,
      Math.min((2 - 32 / w) / (right - left), (2 - (2 * pad) / h) / (top - bottom)),
    )
    camera.updateProjectionMatrix()
    camera.projectionMatrix.elements[8] = (camera.zoom * (left + right)) / 2
    camera.projectionMatrix.elements[9] = (camera.zoom * (top + bottom)) / 2
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    if (visit.blocked) return
    const pin = (id: string, x: number, y: number, z: number, offset = 0, width?: number) => {
      const node = document.getElementById(id)
      if (!node) return
      p.set(x, y, z).multiplyScalar(roomScale).project(camera)
      const X = ((1 + p.x) * w) / 2,
        Y = ((1 - p.y) * h) / 2 - offset
      if (width) node.style.maxWidth = Math.max(38, Math.floor(width)) + 'px'
      node.style.transform = `translate3d(${X.toFixed(1)}px, ${Y.toFixed(1)}px, 0) translate(-50%, -50%)`
      node.style.visibility = 'visible'
    }
    for (const s of stops[visit.kind]) {
      const above = visit.kind === 'archive' || (Math.abs(player.x - s.x) < 0.99 && player.z < 0.5)
      const height = player.z < 0.5 ? 2.28 : 2.1
      pin('room-' + s.id, s.x, above ? height : 0.4, s.z + (above ? 0 : 0.53), above ? 16 : 0)
    }
    // Perspective can compress the far seats even on a wide, short screen.
    // Use the projected gap to size labels without measuring DOM layout.
    const count = visit.members.length
    let gap = visit.closeUp ? 180 : 134
    let prior = 0
    for (let i = 0; i < count; i++) {
      p.set(crewX(i, count), 0.99, crewZ).multiplyScalar(roomScale).project(camera)
      if (i) gap = Math.min(gap, (Math.abs(p.x - prior) * w) / 2 - 6)
      prior = p.x
    }
    for (let i = 0; i < count; i++) {
      pin('companion-' + i, crewX(i, count), 0.99, crewZ, visit.members[i].isHost ? 23 : 16, gap)
    }
  })
  return null
}
