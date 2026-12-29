import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { useMarker } from './useMarker'
import { sitesAt } from './streams'
import { Kit } from './planetKit'
import { release, v } from './galaxy'
import { themeOf, type Repo, type Theme, type Entry } from './model'

// Keep the upper hemisphere clear for the archive and resident animals. These
// small outcrops sit either side of the river, or on the lower ocean shelf.
const sites: Record<Theme, [number, number, number][]> = {
  forest: [
    [-0.759, -0.385, 1],
    [-0.49, -0.314, 1],
    [-0.206, -0.384, 1],
    [-0.068, -0.694, 1],
    [0.315, -0.558, 1],
    [0.426, -0.277, 1],
  ],
  ice: [
    [-0.712, -0.299, 0.963],
    [-0.467, -0.35, 0.963],
    [-0.236, -0.18, 1.016],
    [-0.055, -0.614, 0.963],
    [0.22, -0.443, 0.963],
    [0.5, -0.318, 0.963],
  ],
  peach: [
    [-0.656, -0.287, 1.016],
    [-0.416, -0.509, 0.959],
    [-0.16, -0.388, 0.959],
    [0.04, -0.635, 0.959],
    [0.312, -0.422, 0.959],
    [0.54, -0.293, 0.959],
  ],
}
const basalt = '#5e4665',
  gold = '#ffac2d',
  snow = '#fff9e9'
const seams = [
  ['#b55741', '#f18a43', '#ffc465', '#fff3b9'],
  ['#644290', '#a271cc', '#f3b5d5', '#fff7e1'],
  ['#146c94', '#2aacc8', '#7ce1da', '#e0ffeb'],
]

function flag(k: Kit, base: number, color: string) {
  k.drum('#79442e', [0, base + 0.056, 0], 0.006, 0.009, 0.131)
  k.ball(gold, [0, base + 0.124, 0], 0.012)
  const s = new T.Shape()
  s.moveTo(0, 0)
  s.quadraticCurveTo(0.062, 0.01, 0.1, -0.012)
  s.lineTo(0.069, -0.04)
  s.lineTo(0.091, -0.065)
  s.quadraticCurveTo(0.042, -0.05, 0, -0.061)
  s.closePath()
  k.add(
    new T.ExtrudeGeometry(s, {
      depth: 0.006,
      curveSegments: 6,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 2,
    }),
    color,
    [0.004, base + 0.106, 0],
  )
}

function crystals(k: Kit, y: number, color: string) {
  for (const [x, h, r, angle] of [
    [-0.036, 0.066, 0.021, 0.29],
    [0.002, 0.103, 0.027, -0.04],
    [0.022, 0.071, 0.018, -0.45],
  ]) {
    const shift = (d: number) => new T.Vector3(x - Math.sin(angle) * d, y + Math.cos(angle) * d, 0.006)
    const body = shift(h * 0.39),
      tip = shift(h * 0.895)
    k.add(new T.CylinderGeometry(r, r * 0.81, h * 0.82, 6), color, [body.x, body.y, body.z], undefined, [
      0,
      0,
      angle,
    ])
    k.add(new T.ConeGeometry(r, h * 0.23, 6), snow, [tip.x, tip.y, tip.z], undefined, [0, 0, angle])
  }
}

function miniature(k: Kit, e: Entry, i: number) {
  if (e.kind === 'commit') {
    // Successive layers taper into a rounded rock face with a crystal vein.
    const palette = seams[i % seams.length]
    const layers = 3 + (i % 2)
    for (let j = 0; j < layers; j++) {
      const width = 0.079 - 0.009 * j
      k.ball(
        palette[j],
        [0.011 * Math.sin(i + j), 0.018 + j * 0.029, 0.004],
        width,
        0.029,
        width * 0.78,
        'clay',
        0.098 * Math.cos(i + j),
      )
    }
    crystals(k, 0.029 * layers, palette[1])
    k.ball(palette[1], [0.063, 0.024, 0.027], 0.031, 0.024, 0.029)
    k.ball(palette[2], [-0.056, 0.015, 0.047], 0.022, 0.013, 0.016)
  } else if (e.kind === 'milestone') {
    k.drum('#816997', [0, 0.052, 0], 0.031, 0.105, 0.12, 'clay', 8)
    k.drum(snow, [0, 0.124, 0], 0.011, 0.052, 0.082, 'clay', 8)
    if (e.state === '已关闭') flag(k, 0.145, gold)
    else
      for (const x of [-0.043, 0, 0.043])
        k.ball('#f7fffa', [x, 0.147 - 0.4 * Math.abs(x), 0.037], 0.047, 0.039, 0.041)
  } else if (e.kind === 'issue') {
    const c = e.state === '已关闭' ? '#2db6ac' : '#f14345'
    k.drum('#885236', [0, 0.049, 0], 0.014, 0.019, 0.117)
    k.box(basalt, [0, 0.091, 0], [0.133, 0.022, 0.092], 0.009)
    k.box(c, [0, 0.134, 0], [0.127, 0.08, 0.093], 0.024)
    k.box(snow, [0, 0.133, 0.046], [0.076, 0.045, 0.012], 0.006)
    for (const side of [-1, 1])
      k.box(c, [0.016 * side, 0.14, 0.053], [0.041, 0.006, 0.006], 0.002, side * 0.51)
    k.box(basalt, [0.065, 0.158, 0], [0.009, 0.081, 0.009], 0.003)
    k.box(gold, [0.082, 0.194, 0], [0.04, 0.026, 0.009], 0.004)
  } else if (e.kind === 'release') {
    const roof = e.state === '预发布' ? '#7f65c2' : '#e34a44'
    k.drum(snow, [0, 0.077, 0], 0.041, 0.061, 0.151)
    k.drum(roof, [0, 0.065, 0], 0.057, 0.062, 0.032)
    k.drum(basalt, [0, 0.146, 0], 0.07, 0.068, 0.025)
    k.drum('#ffde69', [0, 0.179, 0], 0.048, 0.048, 0.057, 'lamp')
    k.drum(roof, [0, 0.22, 0], 0.008, 0.072, 0.05)
    k.ball(gold, [0, 0.25, 0], 0.014)
    for (const x of [-0.037, 0, 0.037]) k.box(basalt, [x, 0.176, 0.039], [0.008, 0.056, 0.011], 0.002)
  } else {
    k.drum('#864d32', [0, 0.045, 0], 0.007, 0.01, 0.111)
    for (const s of [-1, 1])
      k.ball(s > 0 ? '#73dd51' : '#2db865', [s * 0.031, 0.098, 0], 0.026, 0.064, 0.025, 'clay', -0.77 * s)
    k.ball(gold, [0, 0.155, 0], 0.02)
  }
}

function makeSite(theme: Theme, slot: number, e: Entry, i: number, empty: boolean) {
  const k = new Kit(i + 1)
  const [x, y, r] = sites[theme][slot],
    normal = v(x, y, Math.sqrt(1 - x * x - y * y))
  const center = normal.clone().multiplyScalar(empty ? 1 : r)
  const radial = new T.Quaternion().setFromUnitVectors(v(0, 1, 0), normal)
  k.frame.makeRotationFromQuaternion(radial)
  k.shadow(0.15)
  k.ball(basalt, [0, 0.006, 0], 0.115, 0.04, 0.098)
  k.ball(
    theme === 'ice' ? snow : theme === 'forest' ? '#f4bf66' : '#fff2c5',
    [0, 0.027, 0],
    0.102,
    0.031,
    0.086,
  )
  // Rise from the foot of the marker tilted towards the observer. The foot
  // itself stays tangent to the planet even on the steeper lower hemisphere.
  const axis = normal
    .clone()
    .multiplyScalar(0.66)
    .add(v(0, 0.82, 0))
    .normalize()
  const rotation = new T.Quaternion().setFromUnitVectors(v(0, 1, 0), axis)
  k.frame.makeRotationFromQuaternion(rotation).setPosition(normal.clone().multiplyScalar(0.05))
  miniature(k, e, i)
  const g = k.finish(new T.Group())
  g.position.copy(center)
  g.traverse((m) => {
    if (m instanceof T.Mesh && m.material.isMeshStandardMaterial) m.castShadow = m.receiveShadow = true
  })
  return g
}

function Site({
  repo,
  slot,
  index,
  current,
  reduce,
}: {
  repo: Repo
  slot: number
  index: number
  current: boolean
  reduce: boolean
}) {
  const theme = themeOf(repo),
    entry = repo.events[index]
  const model = useMemo(
    () => makeSite(theme, slot, entry, index, !!repo.isEmpty),
    [theme, slot, entry, index, repo.isEmpty],
  )
  useMarker('site-' + slot, model, 0.064)
  const beacon = useRef<T.Group>(null!)
  const born = useRef(0)
  useEffect(() => () => release(model), [model])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (!born.current) born.current = t
    const age = reduce ? 1 : Math.min(1, (t - born.current) * 3.8)
    const appear = 0.65 + 0.35 * (1 - (1 - age) ** 3)
    model.scale.setScalar(appear * (current ? 1.12 : 0.77))
    if (!current || !beacon.current) return
    const pulse = reduce ? 0 : Math.sin(t * 3.2)
    beacon.current.scale.setScalar(0.143 + 0.008 * pulse)
    beacon.current.rotation.z = reduce ? 0 : t * 0.35
  })
  return (
    <group>
      <primitive object={model} />
      {current && (
        <group position={model.position.clone().multiplyScalar(1.11)} ref={beacon} scale={0.145}>
          <mesh>
            <torusGeometry args={[1, 0.043, 6, 48]} />
            <meshBasicMaterial color="#ffeb89" />
          </mesh>
          <mesh position={[0, 1, 0]} rotation-z={Math.PI / 4}>
            <octahedronGeometry args={[0.205]} />
            <meshBasicMaterial color="#fff6b7" />
          </mesh>
        </group>
      )}
    </group>
  )
}

export function Records({
  repo,
  time,
  channels,
  reduce,
}: {
  repo: Repo
  time: number
  channels: number
  reduce: boolean
}) {
  return sitesAt(repo.events, time, channels).map(({ slot, index }) => (
    <Site key={slot} repo={repo} slot={slot} index={index} current={index === time} reduce={reduce} />
  ))
}
