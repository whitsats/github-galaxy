import * as T from 'three'
import { fitHelmet } from './helmet'
import type { Expression } from './gestures'
import { birdFabric } from './birdFabric'
import {
  type XYZ,
  matte,
  satin,
  brass,
  collapseStatic,
  glass,
  shine,
  joint,
  part,
  egg,
  line,
  starShape,
  surface,
  bundle,
} from './mascotGeometry'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Action =
  | 'idle'
  | 'wave'
  | 'waveLeft'
  | 'walk'
  | 'point'
  | 'fly'
  | 'poseA'
  | 'poseB'
  | 'cheer'
  | 'chat'
  | 'stargaze'
type Stance = {
  balance: number
  pitch: number
  slope: number
  jump: number
  pace: number
  cycle: number
  expression?: Expression
  actionWeight?: number
  glance?: number
  pass?: { arm: number; lift: number; weight: number }
}
type Mascot = { root: T.Group; update: (t: number, action: Action, stance?: Stance) => void }
const { sin, cos, PI } = Math
const TAU = PI * 2

function randomSequence() {
  let seed = 4343
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// Keep real down at the silhouette. Its lighting follows the neighbouring
// surface so it doesn't break into flickering white specks in the corner.
function down(geo: T.BufferGeometry, rng: () => number) {
  const p = geo.getAttribute('position'),
    n = geo.getAttribute('normal'),
    c = geo.getAttribute('color')
  const points: number[] = [],
    normals: number[] = [],
    colors: number[] = []
  const normal = new T.Vector3(),
    tip = new T.Vector3(),
    side = new T.Vector3(),
    base = new T.Vector3()
  const color = new T.Color()
  for (let i = 0; i < p.count; i++) {
    if (rng() > 0.53) continue
    normal.fromBufferAttribute(n, i)
    if (Math.abs(normal.y) > 0.94 || p.getY(i) > 1.38) continue
    base.fromBufferAttribute(p, i)
    side.set(normal.z, 0, -normal.x).normalize()
    base.addScaledVector(side, (rng() - 0.5) * 0.025).addScaledVector(normal, -0.002)
    base.y -= rng() * 0.015
    const w = 0.003 + 0.006 * rng(),
      h = 0.012 + 0.013 * rng()
    tip
      .copy(base)
      .addScaledVector(normal, h * 0.51)
      .addScaledVector(side, 2 * w * (rng() - 0.5))
    tip.y -= h
    points.push(
      base.x + side.x * w,
      base.y,
      base.z + side.z * w,
      base.x - side.x * w,
      base.y,
      base.z - side.z * w,
      tip.x,
      tip.y,
      tip.z,
    )
    color.fromBufferAttribute(c, i).multiplyScalar(0.96 + rng() * 0.09)
    for (let j = 0; j < 3; j++) {
      normals.push(...normal.toArray())
      colors.push(...color.toArray())
    }
  }
  const fluff = new T.BufferGeometry()
  fluff.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  fluff.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  fluff.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  return fluff
}

function plumage(torso: T.Group) {
  const rng = randomSequence()
  // Continuous pear-shaped silhouette with fuller cheeks and a tucked-in neck.
  const profile = new T.SplineCurve(
    [
      [0, 0.216],
      [0.235, 0.24],
      [0.428, 0.312],
      [0.557, 0.436],
      [0.615, 0.61],
      [0.605, 0.762],
      [0.559, 0.915],
      [0.555, 1.047],
      [0.525, 1.15],
      [0.497, 1.3],
      [0.445, 1.43],
      [0.332, 1.54],
      [0, 1.635],
    ].map(([x, y]) => new T.Vector2(x, y)),
  )
  const bisque = new T.Color('#ffebc2'),
    yellow = new T.Color('#ffbe3d')
  const honey = new T.Color('#d57516'),
    blush = new T.Color('#f6612d')
  const body = surface(
    116,
    91,
    (u, v) => {
      const a = (u - 0.5) * TAU
      const p = profile.getPoint(v)
      return [sin(a) * p.x, p.y, cos(a) * p.x * 0.932 + 0.065 * (p.y - 0.75)]
    },
    (x, y, z, u) => {
      const a = Math.abs((u - 0.5) * TAU)
      const cheek = Math.hypot((Math.abs(x) - 0.239) / 0.231, (y - 1.057) / 0.148)
      const bib = Math.hypot(a / 1.062, (y - 0.717) / 0.421)
      const edge =
        Math.min(bib, z > 0.17 ? cheek : 2) + 0.02 * sin(51 * x + 21 * y) + 0.026 * sin(79 * x - 19 * y)
      const color = honey.clone().lerp(yellow, T.MathUtils.smoothstep(y + 0.2 * z, 0.24, 1.03))
      color.lerp(bisque, 1 - T.MathUtils.smoothstep(edge, 0.908, 1.042))
      if (z > 0.15) {
        const d = Math.hypot((Math.abs(x) - 0.319) / 0.115, (y - 1.111) / 0.066)
        color.lerp(blush, 0.77 * (1 - T.MathUtils.smoothstep(d, 0.08, 1.04)))
      }
      // Occlusion under the cap, bill and wing roots, even at distant-LOD lighting.
      const brim = T.MathUtils.smoothstep(y, 1.223, 1.472)
      const chin = Math.exp(-((x / 0.132) ** 2 + ((y - 1.041) / 0.086) ** 2)) * Math.max(0, z * 1.8)
      const wing = Math.exp(-(((a - 1.47) / 0.47) ** 2 + ((y - 0.727) / 0.259) ** 2))
      const eye =
        Math.exp(-(((Math.abs(x) - 0.208) / 0.105) ** 2 + ((y - 1.239) / 0.12) ** 2)) * Math.max(0, z * 2)
      const occlusion = 1 - 0.57 * brim - 0.39 * chin - 0.43 * wing - 0.39 * eye
      return color.multiplyScalar(occlusion * (0.983 + 0.034 * rng()))
    },
  )
  part(torso, body, null, [0, 0, 0])
  part(torso, down(body, rng), null, [0, 0, 0])
  // Tucked, scalloped edges blend into the bib along each feather's root.
  for (const [y, width, z] of [
    [0.884, 0.106, 0.54],
    [0.711, 0.069, 0.57],
    [0.624, 0.051, 0.571],
  ]) {
    for (const side of [-1, 1]) {
      const x = side * width * 0.54 + (y < 0.65 ? -0.167 : y < 0.8 ? 0.164 : 0)
      const p = z - x * x * 0.8
      egg(torso, '#e1b279', [x, y - 0.008, p], [width * 0.67, 0.021, 0.014], matte, side * 0.45)
      egg(torso, '#ffecc8', [x, y + 0.012, p + 0.002], [width * 0.71, 0.028, 0.017], matte, side * 0.45)
    }
  }
}

function cap(torso: T.Group) {
  const navy = '#253052',
    piping = '#222b48',
    navyLight = '#404c71'
  const angle = (u: number) => (u - 0.5) * TAU
  function crown(u: number, v: number, offset = 0): XYZ {
    const a = angle(u),
      b = (v * PI) / 2
    const r = (0.507 + 0.006 * cos(a * 6)) * cos(b) + offset
    return [r * sin(a), 1.436 + 0.457 * sin(b) + 0.025 * cos(a) * cos(b), 0.022 + r * cos(a)]
  }
  const rng = randomSequence()
  part(
    torso,
    surface(104, 34, crown, (_x, _y, _z, u, v) =>
      new T.Color(cos(angle(u) * 3) < -0.05 ? navy : '#344572').multiplyScalar(
        (0.85 + 0.15 * v + 0.12 * rng()) * (1 - 0.19 * ((1 - cos(angle(u) * 6)) / 2) ** 5),
      ),
    ),
    null,
    [0, 0, 0],
  )
  for (let i = 0; i < 6; i++) {
    const seam = Array.from({ length: 11 }, (_, j) => crown((i + 0.5) / 6, j * 0.099, 0.002))
    line(torso, piping, 0.006, seam, matte, false)
    // Raised thread follows the compound curvature of each panel.
    for (let j = 0; j < 9; j++) {
      const u = (i + 0.5) / 6 + 0.008,
        v = 0.063 + 0.087 * j
      const stitch = egg(torso, '#687899', crown(u, v, 0.003), [0.004, 0.018, 0.004])
      stitch.rotation.order = 'YXZ'
      stitch.rotation.set((-v * PI) / 2, angle(u), 0)
    }
    const u = (i + 1) / 6
    if (i !== 2) {
      const p = crown(u, 0.41, 0.005)
      const vent = part(torso, new T.TorusGeometry(0.021, 0.005, 6, 16), navyLight, p)
      vent.rotation.order = 'YXZ'
      vent.rotation.set(-0.6, angle(u), 0)
      egg(torso, piping, p, [0.016, 0.016, 0.016])
    }
  }
  const rim = Array.from({ length: 49 }, (_, i) => crown(i / 48, 0, 0.002))
  line(torso, piping, 0.021, rim, matte, false)
  egg(torso, piping, [0, 1.905, 0.022], [0.066, 0.037, 0.066])
  egg(torso, navyLight, [0, 1.92, 0.022], [0.055, 0.026, 0.055])
  // A double-sided, cambered baseball bill with a raised cord around its edge.
  function bill(u: number, v: number): XYZ {
    const a = (u - 0.5) * PI
    const x = 0.508 * sin(a),
      z = 0.02 + cos(a) * (0.792 - 0.291 * v)
    return [x, 1.488 - 0.068 * (x / 0.508) ** 2 - (1 - v) * 0.011, z]
  }
  part(torso, surface(46, 5, bill), navyLight, [0, 0, 0])
  part(
    torso,
    surface(46, 5, (u, v) => bill(1 - u, v)),
    piping,
    [0, -0.039, 0],
  )
  line(
    torso,
    navy,
    0.024,
    Array.from({ length: 31 }, (_, i) => bill(i / 30, 0).map((p, j) => (j === 1 ? p - 0.018 : p)) as XYZ),
    matte,
    false,
  )
  for (let i = 2; i < 38; i++) {
    const a = (i + 0.5) / 40
    egg(torso, '#8b98b6', bill(a, 0.144), [0.013, 0.004, 0.005]).rotation.y = (a - 0.5) * PI
  }
  line(
    torso,
    '#637495',
    0.004,
    Array.from({ length: 31 }, (_, i) => bill(i / 30, 0.295)),
    matte,
    false,
  )
  const w = new T.Shape()
  w.moveTo(-0.149, 0.076)
  for (const [x, y] of [
    [-0.097, 0.076],
    [-0.062, -0.021],
    [-0.024, 0.057],
    [0.024, 0.057],
    [0.062, -0.021],
    [0.097, 0.076],
    [0.149, 0.076],
    [0.087, -0.081],
    [0.037, -0.081],
    [0, 0.001],
    [-0.037, -0.081],
    [-0.087, -0.081],
  ])
    w.lineTo(x, y)
  w.closePath()
  const patch = new T.ExtrudeGeometry(w, {
    depth: 0.019,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 3,
  })
  const pos = patch.getAttribute('position')
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) - pos.getX(i) ** 2 - pos.getY(i) ** 2)
  patch.computeVertexNormals()
  part(torso, patch, '#ff9950', [0, 1.661, 0.497], matte).rotation.x = -0.46
}

function birdFace(torso: T.Group) {
  const eyes: T.Group[] = []
  for (const s of [-1, 1]) {
    const eye = joint(torso, 0.208 * s, 1.234, 0.463)
    eye.rotation.y = 0.33 * s
    eyes.push(eye)
    egg(eye, '#b3612c', [0, -0.007, -0.011], [0.084, 0.1, 0.041])
    egg(eye, '#422536', [0, 0, 0], [0.075, 0.092, 0.048], glass)
    egg(eye, '#211726', [0, 0.014, 0.024], [0.062, 0.072, 0.034], glass)
    egg(eye, '#fff9e3', [-0.019, 0.034, 0.056], [0.02, 0.023, 0.008], shine)
    egg(eye, '#ffda9d', [0.026, -0.037, 0.043], [0.01, 0.009, 0.005], shine)
    line(torso, '#502b29', 0.019, [
      [0.146 * s, 1.33, 0.467],
      [0.215 * s, 1.356, 0.432],
      [0.27 * s, 1.381, 0.392],
    ])
  }
  egg(torso, '#e66819', [0, 1.049, 0.57], [0.107, 0.058, 0.092], satin)
  egg(torso, '#9c451e', [0, 1.079, 0.573], [0.129, 0.025, 0.108])
  const beak = new T.SphereGeometry(1, 32, 20)
  const pos = beak.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    pos.setXYZ(i, 0.145 * x * (1 - 0.33 * y), Math.max(y * 0.097, y * 0.025), 0.128 * z - y * 0.022)
  }
  beak.computeVertexNormals()
  part(torso, beak, '#ff9022', [0, 1.106, 0.577], satin)
  for (const s of [-1, 1])
    egg(torso, '#be5420', [s * 0.052, 1.178, 0.607], [0.012, 0.007, 0.018], matte, 0.23 * s)
  egg(torso, '#ffd783', [-0.061, 1.147, 0.66], [0.024, 0.009, 0.009], satin, 0.39)
  return eyes
}

export function createBird(): Mascot {
  const root = new T.Group()
  const bird = joint(root)
  bird.scale.setScalar(2 / 1.946)
  const torso = joint(bird)
  plumage(torso)
  cap(torso)
  const eyes = birdFace(torso)
  const wings: T.Group[] = [],
    legs: T.Group[] = []
  for (const s of [-1, 1]) {
    const wing = joint(torso, 0.484 * s, 0.902, 0.064)
    wings.push(wing)
    egg(wing, '#ffbf3c', [0.102 * s, -0.181, -0.035], [0.146, 0.249, 0.271]).rotation.x = 0.48
    for (let j = 0; j < 3; j++) {
      const feather = egg(
        wing,
        ['#f4a12c', '#f6ac32', '#ffbf40'][j],
        [(0.124 + j * 0.012) * s, -0.327 + j * 0.046, -0.068 - j * 0.132],
        [0.102, 0.104, 0.242],
      )
      feather.rotation.x = -0.605 + j * 0.169
      egg(
        wing,
        '#ffcb55',
        [(0.195 + j * 0.006) * s, -0.307 + j * 0.041, -0.064 - j * 0.105],
        [0.043, 0.072, 0.169],
      ).rotation.x = -0.67
    }
    for (let j = 0; j < 3; j++) {
      const spot = egg(
        wing,
        '#ffe07d',
        [0.238 * s, -0.142 - 0.044 * (j % 2), -0.085 + 0.06 * j],
        [0.009, 0.015, 0.027],
      )
      spot.rotation.x = 0.6
    }
    const leg = joint(bird, 0.217 * s, 0.269, 0.032)
    legs.push(leg)
    const orange = '#ec791b'
    line(leg, orange, 0.042, [
      [0, 0.011, -0.063],
      [0, -0.132, -0.059],
      [0, -0.204, 0.006],
    ])
    egg(leg, orange, [0, -0.21, 0.008], [0.086, 0.046, 0.076])
    for (const j of [-1, 0, 1]) {
      line(
        leg,
        '#ff9423',
        0.027,
        [
          [j * 0.033, -0.211, 0.02],
          [j * 0.079, -0.213, 0.08],
          [j * 0.114, -0.229, 0.185 - Math.abs(j) * 0.075],
        ],
        satin,
      )
    }
  }
  for (let j = -1; j <= 1; j++) {
    const tail = egg(
      torso,
      j === 0 ? '#ffcd47' : '#f6a72f',
      [j * 0.12, 0.624, -0.677],
      [0.127, 0.096, 0.367 - Math.abs(j) * 0.05],
    )
    tail.rotation.set(0.65, -j * 0.388, 0)
  }
  // Keep glossy eyes, beak and feet separate. Assign the nap to soft
  // pieces before batching so all torso fabrics stay in one draw.
  const fabric = birdFabric()
  for (const node of [torso, ...wings]) {
    for (const part of node.children) {
      if (part instanceof T.Mesh && part.material === matte) part.material = fabric
    }
  }
  bundle(root)
  return {
    root,
    update(t, action) {
      const flying = action === 'fly'
      const step = action === 'walk' ? sin(9 * t) : 0
      const breath = sin(t * 2.55)
      const flap = flying ? sin(t * 22) : 0
      torso.position.y = flying ? 0.055 * cos(t * 22) : 0.009 * breath + 0.045 * Math.abs(step)
      torso.rotation.x = flying ? 0.16 + 0.05 * flap : 0
      torso.rotation.z = flying
        ? 0.04 * sin(t * 11)
        : -0.025 * sin(t * 2.03) + (action === 'wave' ? 0.06 : 0) + step * 0.05
      torso.rotation.y = flying ? 0 : 0.055 * sin(t * 1.34) + step * 0.09
      const blink = 1 - 0.935 * Math.exp(-(((t % 4.7) - 3.7) ** 2) / 0.004)
      eyes.forEach((eye) => (eye.scale.y = blink))
      wings.forEach((wing, i) => {
        const s = i === 0 ? -1 : 1
        if (flying) {
          wing.rotation.z = s * (1.02 + 0.78 * flap)
          wing.rotation.x = 0.22 + 0.24 * cos(t * 22)
          wing.rotation.y = -s * 0.24
          legs[i].rotation.x = 0.72 + 0.08 * flap
          legs[i].position.y = 0.295
          return
        }
        wing.rotation.z = s * (0.13 + 0.065 * breath)
        wing.rotation.x = -step * s * 0.63
        wing.rotation.y = 0
        if (i === 1 && action === 'wave') {
          wing.rotation.z = 1.98 + 0.269 * sin(t * 9)
          wing.rotation.x = 0.45
          wing.rotation.y = -0.74
        } else if (i === 1 && action === 'point') {
          wing.rotation.z = 1.386
          wing.rotation.x = 0.13
          wing.rotation.y = -0.61
        }
        legs[i].rotation.x = s * step * 0.55
        legs[i].position.y = 0.269 + 0.072 * Math.max(0, s * step)
      })
    },
  }
}

function circle(
  parent: T.Group,
  r: number,
  thickness: number,
  center: XYZ,
  color: string,
  material = satin,
) {
  return part(
    parent,
    new T.TorusGeometry(r, thickness, thickness < 0.02 ? 6 : 10, 40),
    color,
    center,
    material,
  )
}

// A curved blue horizon beneath the moving specular reflection. Baked into the
// lens vertices so even the small flight model needs no extra transparent pass.
function portholeLens(win: T.Group, side: number) {
  const lens = egg(win, '#17457c', [0, 0, 0.07], [0.184, 0.184, 0.104], glass)
  const { position, color } = lens.geometry.attributes
  const tint = new T.Color()
  const blue = new T.Color('#329ed6')
  const edge = new T.Color('#53d7ea')
  for (let i = 0; i < position.count; i++) {
    const height = (side * position.getX(i)) / 0.184
    const depth = Math.abs(position.getZ(i)) / 0.104
    const sky = T.MathUtils.smoothstep(height + 0.45 * depth, 0.36, 0.79)
    tint
      .fromBufferAttribute(color, i)
      .lerp(blue, sky)
      .lerp(edge, (1 - depth) ** 2)
    color.setXYZ(i, tint.r, tint.g, tint.b)
  }
}

export function createShip() {
  const ship = new T.Group()
  const red = '#ff6148',
    gold = '#ffad39',
    slate = '#354c75',
    ivory = '#fff2cf'
  // The fuselage narrows toward its nose. The bands follow the same profile.
  const hull = new T.SplineCurve(
    [
      [-0.77, 0],
      [-0.765, 0.22],
      [-0.561, 0.308],
      [-0.224, 0.398],
      [0.141, 0.424],
      [0.465, 0.379],
      [0.716, 0.278],
      [0.915, 0.14],
      [0.989, 0.054],
      [1, 0],
    ].map(([x, y]) => new T.Vector2(x, y)),
  )
  const profile = surface(
    48,
    116,
    (u, v) => {
      const p = hull.getPoint(v)
      return [p.x, p.y * cos(u * TAU), p.y * sin(u * TAU)]
    },
    (x, y, z) => {
      const color = new T.Color(x > 0.672 ? red : x < -0.523 ? slate : x < -0.478 ? gold : ivory)
      const nearPorthole = Math.hypot(x - 0.092, y)
      const ambient =
        1 -
        0.43 * (1 - T.MathUtils.smoothstep(nearPorthole, 0.218, 0.322)) -
        0.14 * T.MathUtils.smoothstep(-y, 0, 0.36)
      return color.multiplyScalar(ambient)
    },
  )
  part(ship, profile, null, [0, 0, 0], satin)
  for (const s of [-1, 1]) {
    // The sweep of the pilot wings follows the hull on both sides of the nose.
    const badge = new T.ShapeGeometry(starShape(0.097))
    part(ship, badge, '#e64232', [0.502, 0, s * 0.374], satin).rotation.y = s === 1 ? 0.29 : PI - 0.29
    for (const side of [-1, 1]) {
      for (const [start, width, span, color] of [
        [0.573, 0.014, 0.62, slate],
        [0.554, 0.01, 0.4, gold],
      ] as const) {
        const wing = surface(10, 2, (u, v) => {
          const t = side === 1 ? u : 1 - u
          const a = (s * PI) / 2 + side * (0.235 + span * t)
          const p = hull.getPoint(start + width * v + 0.011 * t)
          return [p.x, (p.y + 0.004) * cos(a), (p.y + 0.004) * sin(a)]
        })
        part(ship, wing, color, [0, 0, 0], satin)
      }
      // Recessed cooling slots just above the fin roots.
      for (let j = 0; j < 3; j++) {
        const a = (s * PI) / 2 + side * (0.61 + 0.15 * j)
        const slot = egg(ship, slate, [-0.27, 0.388 * cos(a), 0.388 * sin(a)], [0.047, 0.012, 0.019], satin)
        slot.rotation.set(a, 0, 0.19, 'XYZ')
      }
    }
    const win = joint(ship, 0.092, 0, 0.382 * s)
    win.rotation.y = s === 1 ? 0 : PI
    egg(win, slate, [0, 0, 0.013], [0.258, 0.258, 0.079], satin)
    circle(win, 0.215, 0.039, [0, 0, 0.083], '#ffc256', brass)
    portholeLens(win, s)
    circle(win, 0.181, 0.011, [0, 0, 0.098], slate)
    line(
      win,
      '#44add9',
      0.009,
      [
        [-0.095, -0.092, 0.143],
        [-0.032, -0.131, 0.145],
        [0.046, -0.123, 0.146],
        [0.116, -0.068, 0.146],
      ],
      satin,
    )
    egg(win, '#8be5ff', [-0.063, 0.084, 0.151], [0.059, 0.023, 0.012], shine).rotation.z = 0.635
    egg(win, '#c8f7ff', [0.008, 0.113, 0.149], [0.017, 0.017, 0.014], shine)
    for (let j = 0; j < 6; j++) {
      egg(
        win,
        '#ffe7a4',
        [0.211 * sin((TAU * j) / 6), 0.211 * cos((TAU * j) / 6), 0.12],
        [0.017, 0.017, 0.011],
        satin,
      )
    }
    const fin = new T.Shape()
    fin.moveTo(-0.26, 0.37)
    fin.bezierCurveTo(-0.32, 0.568, -0.71, 0.711, -0.922, 0.632)
    fin.bezierCurveTo(-0.985, 0.611, -0.693, 0.49, -0.646, 0.264)
    fin.lineTo(-0.26, 0.37)
    const extrude = new T.ExtrudeGeometry(fin, {
      depth: 0.092,
      bevelThickness: 0.05,
      bevelSize: 0.036,
      bevelSegments: 4,
    })
    part(ship, extrude, red, [0, 0, -0.046 * s], satin).rotation.x = s === 1 ? 0 : PI
    for (const side of [-1, 1]) {
      line(
        ship,
        '#ffa77d',
        0.013,
        [
          [-0.79, 0.637 * s, 0.091 * side],
          [-0.655, 0.638 * s, 0.091 * side],
          [-0.52, 0.606 * s, 0.091 * side],
        ],
        satin,
      )
      egg(ship, '#d84436', [-0.515, s * 0.366, side * 0.099], [0.069, 0.034, 0.012], satin, 0.18 * s)
    }
    const rudder = new T.SphereGeometry(1, 24, 20).scale(0.353, 0.079, 0.093)
    part(ship, rudder, red, [-0.625, 0, 0.292 * s], satin)
  }
  for (let i = 0; i < 14; i++) {
    const a = (TAU * i) / 14
    const rib = egg(ship, '#516c94', [-0.789, 0.244 * cos(a), 0.244 * sin(a)], [0.068, 0.019, 0.025], satin)
    rib.rotation.x = a
  }
  circle(ship, 0.361, 0.009, [-0.369, 0, 0], '#dd9765').rotation.y = PI / 2
  circle(ship, 0.287, 0.014, [-0.642, 0, 0], '#759cc1').rotation.y = PI / 2
  circle(ship, 0.29, 0.033, [-0.61, 0, 0], ivory).rotation.y = PI / 2
  circle(ship, 0.299, 0.022, [0.67, 0, 0], '#ffc256', brass).rotation.y = PI / 2
  part(ship, new T.CylinderGeometry(0.234, 0.269, 0.139, 36), slate, [-0.808, 0, 0], satin).rotation.z =
    -PI / 2
  circle(ship, 0.236, 0.044, [-0.882, 0, 0], '#7f93b7').rotation.y = PI / 2
  collapseStatic(ship)
  const flame = surface(
    32,
    30,
    (u, v) => {
      const r = 0.188 * (1 - v ** 1.5) * (1 + 0.055 * cos(8 * PI * v))
      return [-0.89 - 0.72 * v, r * cos(u * TAU), -r * sin(u * TAU)]
    },
    (x, y) =>
      new T.Color('#fffde3').lerp(
        new T.Color('#ff7528'),
        T.MathUtils.smoothstep(-x + Math.abs(y) * 2, 0.98, 1.62),
      ),
  )
  // Keep the thruster plume separate from the static hull bundle so touchdown can shut it off.
  const plume = joint(ship, -0.89, 0, 0)
  flame.translate(0.89, 0, 0)
  part(plume, flame, null, [0, 0, 0], shine)
  ship.userData.flame = plume
  return ship
}

function lifeSupport(body: T.Group, blue: string, trim: string) {
  part(body, new RoundedBoxGeometry(0.66, 0.594, 0.377, 3, 0.117), blue, [0, 0.035, -0.277], satin)
  part(body, new RoundedBoxGeometry(0.588, 0.355, 0.08, 2, 0.04), trim, [0, 0.084, -0.456], satin)
  part(body, new RoundedBoxGeometry(0.49, 0.244, 0.04, 2, 0.02), '#213554', [0, 0.084, -0.49], satin)
  part(body, new T.ShapeGeometry(starShape(0.087)), '#fff0be', [0.123, 0.084, -0.512], satin).rotation.y =
    PI
  for (let i = 0; i < 3; i++) {
    const light = new RoundedBoxGeometry(0.047, 0.115, 0.018, 1, 0.009)
    part(body, light, i === 2 ? '#526a85' : '#6fffea', [-0.055 - 0.066 * i, 0.084, -0.512], satin)
  }
  for (const x of [-0.114, 0, 0.114]) {
    part(body, new RoundedBoxGeometry(0.086, 0.025, 0.025, 1, 0.01), '#182943', [x, -0.145, -0.46], satin)
  }
}

type SuitOptions = { visitor?: boolean; chart?: boolean; trim?: string; swappable?: boolean }
export function createAstronaut(
  avatarUrl?: string,
  options: SuitOptions = {},
): Mascot & {
  legs: T.Group[]
  elbows: T.Group[]
  setPortrait: ReturnType<typeof fitHelmet>['setPortrait']
} {
  const root = new T.Group()
  const ivory = '#fff3db',
    blue = '#384e76',
    accent = options.trim ?? (options.visitor ? '#32c7bc' : '#ff9135')
  const body = joint(root, 0, 0.69)
  const helmet = joint(body, 0, 0.685, 0)
  const chart = options.chart ? joint(body, 0, -0.06, 0.445) : null
  if (chart) {
    part(chart, new RoundedBoxGeometry(0.49, 0.265, 0.045, 2, 0.019), blue, [0, 0, 0], satin)
    part(chart, new T.BoxGeometry(0.44, 0.218, 0.01), '#176884', [0, 0, 0.023], shine)
    const points: XYZ[] = [
      [-0.174, -0.037, 0.03],
      [-0.071, 0.046, 0.03],
      [0.058, -0.047, 0.03],
      [0.151, 0.055, 0.03],
    ]
    line(chart, '#61d7df', 0.007, points, shine, false)
    for (const p of points) egg(chart, '#fff5ad', p, [0.023, 0.023, 0.01], shine)
    chart.rotation.x = 0.55
    chart.visible = false
  }
  lifeSupport(body, blue, accent)
  egg(body, ivory, [0, -0.056, 0], [0.352, 0.422, 0.291], matte)
  egg(body, blue, [0, -0.2, 0], [0.347, 0.088, 0.285])
  part(body, new RoundedBoxGeometry(0.142, 0.079, 0.036, 2, 0.019), accent, [0, -0.21, 0.286], satin)
  part(body, new RoundedBoxGeometry(0.074, 0.036, 0.016, 2, 0.005), ivory, [0, -0.21, 0.306], satin)
  for (const s of [-1, 1]) {
    line(
      body,
      '#c2bfd2',
      0.018,
      [
        [s * 0.246, 0.134, 0.165],
        [s * 0.272, -0.047, 0.178],
        [s * 0.244, -0.146, 0.188],
      ],
      satin,
    )
    part(body, new RoundedBoxGeometry(0.08, 0.083, 0.056, 2, 0.02), ivory, [s * 0.229, -0.18, 0.222], satin)
    part(
      body,
      new RoundedBoxGeometry(0.113, 0.237, 0.123, 3, 0.051),
      accent,
      [s * 0.319, 0.034, -0.25],
      satin,
    )
  }
  const collar = circle(body, 0.286, 0.052, [0, 0.174, 0], accent)
  collar.rotation.x = PI / 2
  part(body, new RoundedBoxGeometry(0.347, 0.229, 0.065, 4, 0.044), blue, [0, 0.036, 0.282], satin)
  for (const s of [-1, 1]) {
    line(
      body,
      ivory,
      0.012,
      [
        [s * 0.067, 0.081, 0.32],
        [s * 0.12, 0.033, 0.32],
        [s * 0.067, -0.01, 0.32],
      ],
      satin,
    )
  }
  line(
    body,
    accent,
    0.013,
    [
      [-0.022, -0.024, 0.32],
      [0.022, 0.098, 0.32],
    ],
    satin,
  )
  const { eyes, setPortrait } = fitHelmet(helmet, accent, !!avatarUrl || !!options.swappable)
  if (avatarUrl) setPortrait(avatarUrl)
  const trim = Array.from({ length: 49 }, (_, i): XYZ => {
    const a = (i * TAU) / 48
    return [0.598 * cos(a), 0.571 * sin(a), -0.146]
  })
  line(helmet, '#bcbac3', 0.011, trim, satin, false)
  for (const s of [-1, 1]) {
    egg(helmet, blue, [0.58 * s, -0.042, 0], [0.091, 0.207, 0.217], satin)
    egg(helmet, accent, [0.626 * s, -0.042, 0], [0.077, 0.16, 0.164], satin)
    egg(helmet, ivory, [0.666 * s, -0.042, 0], [0.048, 0.083, 0.09], satin)
    egg(helmet, blue, [0.707 * s, -0.042, 0], [0.015, 0.048, 0.048], satin)
    egg(helmet, '#7cffff', [0.721 * s, -0.042, 0], [0.009, 0.024, 0.024], shine)
  }
  line(
    helmet,
    blue,
    0.022,
    [
      [0.571, 0.092, 0],
      [0.618, 0.389, 0],
      [0.633, 0.497, 0],
    ],
    satin,
  )
  egg(helmet, accent, [0.636, 0.509, 0], [0.072, 0.072, 0.072], satin)
  egg(helmet, '#fff197', [0.618, 0.535, 0.063], [0.025, 0.026, 0.014], shine)
  const arms: T.Group[] = [],
    elbows: T.Group[] = [],
    legs: T.Group[] = []
  for (const s of [-1, 1]) {
    const arm = joint(body, 0.298 * s, 0.104, 0.008)
    arms.push(arm)
    egg(arm, ivory, [0, -0.154, 0], [0.134, 0.22, 0.134], matte)
    egg(arm, accent, [0, -0.055, 0], [0.14, 0.06, 0.14], matte)
    const elbow = joint(arm, 0, -0.217, 0.003)
    elbows.push(elbow)
    egg(elbow, blue, [0, -0.017, 0], [0.137, 0.027, 0.141], matte)
    egg(elbow, accent, [0, -0.064, 0], [0.137, 0.077, 0.137], matte)
    egg(elbow, blue, [0, -0.186, 0], [0.132, 0.152, 0.127], matte)
    egg(elbow, blue, [-0.081 * s, -0.149, 0.078], [0.071, 0.088, 0.076], matte)
    const leg = joint(root, 0.188 * s, 0.411, 0.012 - 0.052 * s)
    legs.push(leg)
    egg(leg, ivory, [0, -0.12, 0], [0.142, 0.199, 0.138], satin)
    egg(leg, accent, [0, -0.218, 0], [0.15, 0.063, 0.15], satin)
    part(leg, new RoundedBoxGeometry(0.278, 0.185, 0.384, 4, 0.076), blue, [0, -0.306, 0.053], satin)
    part(leg, new RoundedBoxGeometry(0.283, 0.064, 0.396, 2, 0.026), '#243552', [0, -0.376, 0.053], satin)
    part(leg, new RoundedBoxGeometry(0.209, 0.036, 0.029, 2, 0.011), ivory, [0, -0.319, 0.242], satin)
  }
  bundle(root)
  return {
    root,
    legs,
    elbows,
    setPortrait,
    update(t, action, stance) {
      const { balance = 0, jump = 0, pace = 0, pitch = 0, slope = 0, cycle = 0 } = stance || {}
      const step = pace * sin(cycle),
        breath = sin(t * 2.1)
      const cheerHop = action === 'cheer' ? Math.max(0, sin(t * 7.2)) ** 2 * 0.12 : 0
      const blend = stance?.actionWeight ?? 1
      const posing = action === 'poseA' || action === 'poseB'
      const { gesture, weight = 0 } = stance?.expression ?? {}
      if (chart) {
        chart.visible = gesture === 'chart' && weight > 0.35
        if (chart.visible) chart.scale.setScalar(Math.min(1, (weight - 0.35) * 2))
      }
      body.position.set(
        (posing ? 0 : -0.03) + 0.021 * breath + 0.034 * step,
        0.69 + Math.abs(step) * 0.042 + breath * 0.012 + 0.036 * jump + cheerHop,
        0.006,
      )
      body.rotation.set(
        -0.136 * pitch + 0.105 * pace + (action === 'stargaze' ? -0.09 * blend : 0),
        -step * 0.13 + (action === 'chat' ? sin(t * 2.4) * 0.07 * blend : 0),
        posing ? 0.014 * breath : 0.035 + balance * (1 - pace) + 0.022 * breath + step * 0.06,
      )
      // Tilt from the neck, keeping the visor clear of the jacket.
      const gazeLift =
        action === 'stargaze'
          ? -0.34
          : action === 'chat'
            ? sin(t * 5.2) * 0.09 - 0.04
            : action === 'cheer'
              ? -0.14 + sin(t * 7.2) * 0.06
              : posing
                ? -0.04
                : 0
      let lift = -0.55 * pitch - 0.026 * breath + gazeLift * blend
      let look = 0
      if (gesture === 'inspect' || gesture === 'lean') {
        const crouch = gesture === 'inspect'
        body.position.y -= weight * (crouch ? 0.125 : 0.048)
        body.rotation.x += weight * (crouch ? 0.32 : 0.22)
        body.rotation.z += weight * (crouch ? -0.15 : 0.11)
        lift += weight * (0.28 + 0.045 * breath)
        look = weight * (crouch ? 0.32 : -0.31) + weight * 0.13 * sin(t * 2)
      } else if (gesture === 'catch' || gesture === 'follow') {
        lift -= weight * (0.32 + 0.09 * sin(t * 1.9))
        look = weight * (gesture === 'catch' ? 0.4 : 0.53 * sin(t * 1.45))
        body.rotation.z -= weight * (gesture === 'catch' ? 0.13 : 0.11 * sin(t * 1.45))
      } else if (gesture === 'warm' || gesture === 'brush' || gesture === 'chart') {
        lift += weight * (gesture === 'chart' ? 0.29 : 0.18)
        look = weight * (gesture === 'brush' ? -0.42 : 0.1 * sin(t * 2.1))
        if (gesture === 'warm') body.rotation.z += weight * 0.025 * sin(t * 19)
      } else if (gesture === 'stretch') {
        lift -= weight * 0.23
        body.rotation.z += weight * 0.19 * sin(t * 1.8)
      } else if (gesture === 'balance') {
        body.rotation.z += step * 0.055 * weight
        lift += 0.1 * weight
      }
      helmet.position.set(0, 0.185 + 0.5 * cos(lift), 0.5 * sin(lift))
      const headYaw =
        action === 'poseA'
          ? 0.06 + 0.03 * sin(t * 1.4)
          : action === 'poseB'
            ? -0.06 + 0.03 * sin(t * 1.4)
            : action === 'chat'
              ? 0.16 * sin(t * 1.9)
              : 0.12 * sin(t * 1.13) - step * 0.055
      const headRoll =
        action === 'poseA'
          ? -0.045
          : action === 'poseB'
            ? 0.045
            : action === 'wave'
              ? 0.102
              : action === 'waveLeft'
                ? -0.098
                : action === 'cheer'
                  ? 0.11 * sin(t * 4.5)
                  : action === 'stargaze'
                    ? 0.09 * sin(t * 1.1)
                    : -0.044 * sin(t * 1.77) + balance * 0.42 * (1 - pace)
      helmet.rotation.set(
        lift,
        T.MathUtils.lerp(0.12 * sin(t * 1.13), headYaw, blend) + look + (stance?.glance ?? 0),
        T.MathUtils.lerp(-0.044 * sin(t * 1.77), headRoll, blend),
        'YXZ',
      )
      eyes.scale.y = 1 - 0.91 * Math.exp(-(((t % 4.6) - 3.4) ** 2) / 0.004)
      arms.forEach((arm, i) => {
        const s = i === 0 ? -1 : 1
        arm.rotation.z = s * (0.337 + 0.044 * breath + 0.82 * jump)
        arm.rotation.y = 0
        arm.rotation.x = step * s * 0.72 - 0.096 + 0.12 * s
        elbows[i].rotation.x = -0.285 - 0.11 * s - 0.082 * breath - 0.25 * pace
        elbows[i].rotation.z = -s * 0.118
        const restZ = arm.rotation.z,
          restX = arm.rotation.x
        const elbowZ = elbows[i].rotation.z,
          elbowX = elbows[i].rotation.x
        const pass = stance?.pass
        if (pass && i === pass.arm) {
          arm.rotation.z = s * (1.27 + pass.lift * 0.61)
          arm.rotation.y = -s * 0.73 * pass.weight
          arm.rotation.x = -0.32
          elbows[i].rotation.z = s * (0.15 + 0.22 * pass.lift)
          elbows[i].rotation.x = -0.4
        } else if (action === 'poseA') {
          if (i === 1) {
            // Right arm raised in a friendly, steady photo wave
            arm.rotation.z = 2.02 + 0.15 * sin(t * 4.2)
            arm.rotation.x = -0.22
            elbows[i].rotation.z = 0.26
            elbows[i].rotation.x = -0.32
          } else {
            // Left arm jaunty hip-rest stance
            arm.rotation.z = -0.78
            arm.rotation.x = -0.16
            elbows[i].rotation.z = 0.72
            elbows[i].rotation.x = -0.45
          }
        } else if (action === 'poseB') {
          if (i === 0) {
            // Left arm raised high mirroring explorer for a balanced duo photo silhouette
            arm.rotation.z = -2.06 - 0.14 * sin(t * 4.2 + 0.7)
            arm.rotation.x = -0.22
            elbows[i].rotation.z = -0.26
            elbows[i].rotation.x = -0.32
          } else {
            // Right arm cheerful open gesture
            arm.rotation.z = 1.15 + 0.08 * sin(t * 2.4)
            arm.rotation.x = -0.34
            elbows[i].rotation.z = 0.18
            elbows[i].rotation.x = -0.38
          }
        } else if (action === 'cheer') {
          arm.rotation.z = s * (2.05 + 0.22 * sin(t * 8 + i))
          arm.rotation.x = -0.28
          elbows[i].rotation.z = s * 0.22
        } else if (action === 'chat') {
          if (i === 1) {
            arm.rotation.z = 1.18 + 0.18 * sin(t * 4.8)
            arm.rotation.x = -0.42
            elbows[i].rotation.x = -0.52
          } else {
            arm.rotation.z = -0.52
            arm.rotation.x = -0.24
          }
        } else if (action === 'stargaze') {
          arm.rotation.z = s * 0.42
          arm.rotation.x = -0.18
          if (i === 0) {
            arm.rotation.z = -1.22
            arm.rotation.x = -0.58
          }
        } else if (i === 1 && action === 'wave') {
          arm.rotation.z = 1.95 + 0.276 * sin(t * 9)
          arm.rotation.x = -0.24
          elbows[i].rotation.z = 0.29
        } else if (i === 0 && action === 'waveLeft') {
          arm.rotation.z = -1.95 - 0.276 * sin(t * 9 + 0.4)
          arm.rotation.x = -0.24
          elbows[i].rotation.z = -0.29
        } else if (i === 0 && action === 'point') {
          arm.rotation.z = -1.39
          arm.rotation.x = -0.31
        }
        // Bring a greeting in front of the visor when seen in profile.
        if (
          stance?.glance !== undefined &&
          ((action === 'wave' && i === 1) || (action === 'waveLeft' && i === 0))
        ) {
          arm.rotation.y = -s * 0.85 * blend
          arm.rotation.z = s * (1.53 + 0.33 * sin(t * 8))
          elbows[i].rotation.z = s * (0.24 + 0.29 * sin(t * 8 - 0.54))
        }
        if (blend !== 1) {
          arm.rotation.z = T.MathUtils.lerp(restZ, arm.rotation.z, blend)
          arm.rotation.x = T.MathUtils.lerp(restX, arm.rotation.x, blend)
          elbows[i].rotation.z = T.MathUtils.lerp(elbowZ, elbows[i].rotation.z, blend)
          elbows[i].rotation.x = T.MathUtils.lerp(elbowX, elbows[i].rotation.x, blend)
        }
        // Blend the shoulders and elbows independently of foot planting.
        if (gesture) {
          const reach = (spread: number, forward: number, bend: number, inward = 0) => {
            const lerp = T.MathUtils.lerp
            arm.rotation.z = lerp(arm.rotation.z, spread * s, weight)
            arm.rotation.x = lerp(arm.rotation.x, -forward, weight)
            elbows[i].rotation.x = lerp(elbows[i].rotation.x, -bend, weight)
            elbows[i].rotation.z = lerp(elbows[i].rotation.z, -s * inward, weight)
          }
          switch (gesture) {
            case 'warm':
              reach(-0.35, 1.14 + s * 0.15 * sin(t * 14), 0.61, 0.58)
              break
            case 'brush':
              if (i) reach(-0.63, 1.15, 0.13 + 0.35 * sin(t * 8), 0.94)
              else reach(0.04, 0.82, 0.52, 0.47)
              break
            case 'chart':
              reach(0.03, 0.98, 0.94 + 0.08 * sin(t * 5), 0.42)
              break
            case 'stretch':
              reach(2.02 + 0.12 * breath, 0.19, 0.28)
              break
            case 'inspect':
              if (i) reach(0.49, 0.55 + 0.15 * breath, 0.27)
              else reach(0.8, -0.48, 0.17)
              break
            case 'lean':
              reach(0.5, -0.58, 0.24)
              break
            case 'catch':
              if (i) reach(1.53 + 0.22 * breath, 0.61, 1.08)
              else reach(0.72, -0.27, 0.08)
              break
            case 'follow':
              reach(0.91 + 0.21 * s * breath, -0.33, 0.25)
              break
            case 'balance':
              reach(0.89 + 0.13 * s * step, 0.22 - s * step * 0.3, 0.35)
              break
          }
        }
        const leg = legs[i]
        // Boot soles stay planted through the support phase of the stride.
        const swing = pace * Math.max(0, s * cos(cycle))
        leg.rotation.y = (posing ? 0.2 : 0.16) * s
        leg.rotation.x = -s * step * 0.24 - s * jump * 0.41
        leg.position.z = 0.012 - 0.052 * s + s * step * 0.129
        leg.position.y = 0.41 + s * slope * 0.5 + 0.102 * swing + 0.092 * jump * (1 + s * 0.38)
      })
    },
  }
}
