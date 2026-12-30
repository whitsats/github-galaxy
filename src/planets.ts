import * as T from 'three'
import { ecoTag, Kit, random } from './planetKit'
import type { Regions } from './regions'
import { languageToy, languageToyRadius } from './languageToys'
import { bootPrint } from './snow'

type Theme = 'forest' | 'ice' | 'peach'
const { sin, cos, sqrt, PI } = Math
const tau = 2 * PI
const snow = '#fffaf5',
  gold = '#ffb536',
  red = '#f45649',
  wood = '#8b4d36',
  cream = '#fff1c8'

// The body is a continuous set of lathe profiles. Each meridian shifts independently
// so both the meandering river and the rolled edges of the frosting have real depth.
type Band = [offset: number, radius: number, color: string]
export function riverWidth(a: number) {
  return 0.098 + 0.021 * sin(4 * a) + 0.018 * cos(3 * a + 0.45) ** 2
}
export function edge(theme: Theme, a: number) {
  if (theme === 'forest') return -0.11 - 0.24 * sin(3 * a + 0.5) + 0.073 * cos(6 * a - 1.2)
  if (theme === 'ice') return 0.04 + 0.14 * sin(4 * a - 0.7) - 0.22 * cos(2 * a) + 0.033 * cos(14 * a)
  return -0.07 + 0.1 * sin(3 * a + 0.6) - 0.15 * cos(8 * a) - 0.052 * cos(16 * a)
}
export function surface(theme: Theme, a: number, b: number): T.Vector3 {
  const p = sin(b),
    q = cos(b) * sin(a)
  return new T.Vector3(theme === 'forest' ? p : q, theme === 'forest' ? q : p, cos(b) * cos(a))
}

export function surfaceGrain(grain: () => number) {
  const noise = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < noise.length; i += 4) {
    noise[i] = noise[i + 1] = noise[i + 2] = 217 + grain() * 38
    noise[i + 3] = 255
  }
  const bumpMap = new T.DataTexture(noise, 128, 128, T.RGBAFormat)
  bumpMap.wrapS = bumpMap.wrapT = T.RepeatWrapping
  bumpMap.repeat.set(5, 2.5)
  bumpMap.generateMipmaps = true
  bumpMap.minFilter = T.LinearMipmapLinearFilter
  bumpMap.magFilter = T.LinearFilter
  bumpMap.needsUpdate = true

  return bumpMap
}

function reliefAt(p: T.Vector3) {
  return sin(7 * p.x + 6 * p.y) * cos(9 * p.z - 4 * p.y) + 0.35 * cos(12 * p.x + 19 * p.y + p.z)
}

function landscape(theme: Theme, seed: number, regions?: Regions) {
  const group = new T.Group()
  const forest = theme === 'forest',
    ice = theme === 'ice'
  const grain = random(seed)
  const bumpMap = surfaceGrain(grain)
  function band(profile: Band[], side: number, wet = false) {
    const pos: number[] = [],
      index: number[] = [],
      uv: number[] = [],
      colors: number[] = []
    const cols = 192
    const moss = new T.Color('#167467'),
      lime = new T.Color('#dff366')
    const rows = profile.map(([b, r, c]) => [b, r, new T.Color(c)] as const)
    for (let i = 0; i <= cols; i++) {
      const a = (tau * i) / cols
      const start = edge(theme, a)
      const width = forest ? riverWidth(a) : 1
      for (let j = 0; j < rows.length; j++) {
        const [offset, r, color] = rows[j]!
        const rim = start + side * width * rows[0]![0]
        const b = side
          ? T.MathUtils.lerp(rim, (side * PI) / 2, j / (rows.length - 1))
          : start + offset * width
        const p = surface(theme, a, b)
        const relief = reliefAt(p)
        const speckle = sin(18 * p.y - 16 * p.x + 5 * p.z) * cos(20 * p.x + 9 * p.z)
        const variation = wet ? 0.055 * relief : 0.086 * relief + 0.038 * speckle + 0.037 * (grain() - 0.5)
        p.multiplyScalar(r + (side ? 0.006 * relief * Math.min(1, j / 3) : 0))
        pos.push(p.x, p.y, p.z)
        const c = color.clone()
        if (!forest || !wet) regions?.tint(p, c, side, offset)
        c.multiplyScalar(1 + variation)
        if (side && forest) {
          c.lerp(moss, Math.max(0, -p.y) * 0.49)
          c.lerp(lime, Math.max(0, p.y) * 0.19)
        }
        colors.push(c.r, c.g, c.b)
        uv.push(i / cols, b / PI + 0.5)
        if (i && j) {
          const h = i * rows.length + j,
            g = h - rows.length
          if (forest === side < 0) index.push(g - 1, h - 1, g, h - 1, h, g)
          else index.push(g - 1, g, h - 1, h - 1, g, h)
        }
      }
    }
    const body = new T.BufferGeometry()
    body.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    body.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    body.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    body.setIndex(index)
    body.userData.columns = cols
    body.computeVertexNormals()
    const normals = body.getAttribute('normal')
    for (let j = 0; j < rows.length; j++) {
      const i = cols * rows.length + j
      const n = new T.Vector3()
        .fromBufferAttribute(normals, j)
        .add(new T.Vector3().fromBufferAttribute(normals, i))
        .normalize()
      normals.setXYZ(j, n.x, n.y, n.z)
      normals.setXYZ(i, n.x, n.y, n.z)
    }
    const mat = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: wet ? 0.25 : 0.85,
      map: wet ? null : bumpMap,
      bumpMap,
      bumpScale: wet ? 0.002 : 0.009,
    })
    group.add(new T.Mesh(body, mat))
  }
  function cap(side: number, offset: number, radius: number, c: string, end: string, wet = false) {
    const rows = Array.from(
      { length: 37 },
      (_, i): Band => [offset, radius, '#' + new T.Color(c).lerp(new T.Color(end), i / 36).getHexString()],
    )
    band(rows, side, wet)
  }
  if (forest) {
    for (const sign of [-1, 1]) cap(sign, 1.55, 1, '#91d84b', '#43b25a')
    band(
      [
        [-1.55, 1, '#91d84b'],
        [-1.32, 1.003, '#b1e660'],
        [-1.17, 0.994, '#abcf4f'],
        [-1.11, 0.982, '#d4ae58'],
        [-1.02, 0.973, '#ffe8a5'],
        [-0.96, 0.96, '#9b7d44'],
        [-0.91, 0.933, '#7b624e'],
      ],
      0,
    )
    band(
      [
        [0.91, 0.933, '#7b624e'],
        [0.96, 0.96, '#9b7d44'],
        [1.02, 0.973, '#ffe8a5'],
        [1.11, 0.982, '#d4ae58'],
        [1.17, 0.994, '#abcf4f'],
        [1.32, 1.003, '#b1e660'],
        [1.55, 1, '#91d84b'],
      ],
      0,
    )
    band(
      [
        [-1.01, 0.96, '#5dded2'],
        [-0.89, 0.964, '#83fdf0'],
        [-0.64, 0.966, '#45dcea'],
        [0, 0.968, '#19ade6'],
        [0.6, 0.966, '#2acced'],
        [0.92, 0.964, '#9ffbea'],
        [1.01, 0.96, '#5dded2'],
      ],
      0,
      true,
    )
  } else if (ice) {
    cap(-1, -0.14, 0.962, '#5cd7f6', '#3871d3', true)
    band(
      [
        [-0.14, 0.962, '#5cd7f6'],
        [-0.06, 0.964, '#8feefe'],
        [-0.04, 0.967, '#cbffff'],
        [-0.03, 0.969, '#448dca'],
        [-0.022, 0.994, '#68d0f9'],
        [-0.018, 1.007, '#bcecff'],
        [0.009, 1.02, '#effaff'],
        [0.04, 1.022, '#ffffff'],
        [0.078, 1.016, '#e1f6ff'],
      ],
      0,
    )
    cap(1, 0.078, 1.016, '#c2e6ff', '#d0e8ff')
  } else {
    cap(-1, -0.255, 0.959, '#f27489', '#f38f87')
    band(
      [
        [-0.255, 0.959, '#f27489'],
        [-0.207, 0.963, '#fd8d97'],
        [-0.189, 0.966, '#ffbe9f'],
        [-0.168, 0.962, '#fff2c5'],
        [-0.145, 0.962, '#ffcea5'],
        [-0.109, 0.956, '#d65172'],
        [-0.063, 0.956, '#c93d64'],
        [-0.05, 0.986, '#f588a7'],
        [-0.041, 1.012, '#ffb4bf'],
        [-0.016, 1.027, '#ffced5'],
        [0.024, 1.032, '#fff2e2'],
        [0.067, 1.019, '#ffa9bc'],
        [0.096, 1.016, '#ffa1b9'],
      ],
      0,
    )
    cap(1, 0.096, 1.016, '#ffa1b9', '#ffdbbf')
  }
  if (!forest) group.children.splice(1, 0, group.children.pop()!)
  return group
}

function flag(k: Kit, x: number, y: number, z: number, c: string) {
  k.drum(wood, [x, y + 0.107, z], 0.008, 0.01, 0.235)
  k.drum('#ab5331', [x, y + 0.019, z], 0.019, 0.027, 0.049)
  k.ring(gold, [x, y + 0.221, z], 0.011, 0.005)
  k.ball(gold, [x, y + 0.235, z], 0.021, 0.021, 0.021, 'ceramic')
  const shape = new T.Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(0.054, 0.014, 0.102, -0.036, 0.162, -0.019)
  shape.lineTo(0.127, -0.062)
  shape.lineTo(0.152, -0.096)
  shape.bezierCurveTo(0.1, -0.118, 0.07, -0.075, 0, -0.089)
  shape.closePath()
  k.add(
    new T.ExtrudeGeometry(shape, {
      depth: 0.003,
      curveSegments: 10,
      bevelSegments: 2,
      bevelThickness: 0.003,
      bevelSize: 0.003,
    }),
    c,
    [x + 0.01, y + 0.207, z],
  )
  k.box(cream, [x + 0.022, y + 0.161, z + 0.007], [0.008, 0.093, 0.005], 0.002)
  for (let j = 0; j < 4; j++) {
    const a = j * PI * 0.5
    k.box(
      snow,
      [x + 0.078 + 0.012 * sin(a), y + 0.157 + 0.012 * cos(a), z + 0.009],
      [0.01, 0.026, 0.006],
      0.003,
      -a,
      'lamp',
    )
  }
}

// Draw curved rails, vines and brass piping directly into the static mesh batch.
type XYZ = [number, number, number]
function cord(k: Kit, color: string, r: number, points: XYZ[], steps = 12) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  k.add(new T.TubeGeometry(path, steps, r, 7), color, [0, 0, 0])
}

function turned(k: Kit, color: string, profile: [number, number][], x = 0, z = 0) {
  const g = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    52,
  )
  k.add(g, color, [x, 0, z], undefined, undefined, 'ceramic')
}

export function archiveBase(theme: Theme) {
  const [x, y] = theme === 'forest' ? [-0.206, 0.947] : theme === 'ice' ? [0.128, 0.947] : [-0.072, 0.946]
  return new T.Vector3(x, y, sqrt(1 - x * x - y * y)).multiplyScalar(theme === 'forest' ? 1 : 1.016)
}

// Use one placement for the baked facade, the hinge and the interactive doorway.
function placeArchive(k: Kit, theme: Theme, shade = true) {
  const [size, radius, twist, pitch] = {
    forest: [0.94, 0.335, -0.04, -0.12],
    ice: [0.91, 0.324, 0, -0.08],
    peach: [0.933, 0.32, 0, -0.089],
  }[theme]
  k.at(archiveBase(theme), size, shade ? radius : 0, twist, pitch)
}

export function archiveDoor(theme: Theme) {
  const k = new Kit(1)
  placeArchive(k, theme, false)
  const center = new T.Vector3(0, 0.136, 0.221).applyMatrix4(k.frame)
  const hinge = k.frame.multiply(new T.Matrix4().makeTranslation(-0.052, 0, 0.219))
  return { center, hinge, inverse: hinge.clone().invert() }
}

function telescope(k: Kit) {
  // Tilt the tube toward the sky and out of the dome, with a gold-rimmed lens.
  k.drum('#254079', [0, 0.442, 0], 0.09, 0.123, 0.067)
  k.ball(cream, [0, 0.491, 0], 0.081)
  const axis = new T.Vector3(0.82, 0.47, 0.42).normalize()
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis)
  const center = new T.Vector3(0, 0.533, 0)
  function barrel(offset: number, top: number, bottom: number, len: number, c: string) {
    const g = new T.CylinderGeometry(top, bottom, len, 24).applyQuaternion(q)
    const p = center.clone().addScaledVector(axis, offset)
    k.add(g, c, [p.x, p.y, p.z], undefined, undefined, 'ceramic')
  }
  barrel(-0.125, 0.038, 0.033, 0.131, '#183061')
  barrel(-0.17, 0.049, 0.049, 0.026, gold)
  barrel(0.046, 0.09, 0.055, 0.276, '#225cba')
  barrel(0.049, 0.078, 0.079, 0.027, cream)
  barrel(0.185, 0.102, 0.104, 0.063, gold)
  barrel(0.217, 0.079, 0.079, 0.012, '#14518d')
  barrel(0.226, 0.058, 0.059, 0.011, '#75eeff')
  k.ball('#eeffff', [0.206, 0.671, 0.092], 0.018)
}

function windmill(k: Kit) {
  const colors = ['#f64c69', '#48d3c3', '#fc8d57', '#45b9de']
  k.drum('#f75b71', [0, 0.375, 0], 0.056, 0.261, 0.246, 'ceramic', 26)
  k.ring('#ffe6c3', [0, 0.346, 0], 0.182, 0.015)
  k.ball(gold, [0, 0.506, 0], 0.058)
  k.ball('#8f2852', [0, 0.401, 0.165], 0.077, 0.063, 0.136)
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + 0.624
    k.box(cream, [sin(a) * 0.173, 0.401 + cos(a) * 0.173, 0.275], [0.088, 0.277, 0.027], 0.011, -a)
    k.box(
      colors[i],
      [sin(a) * 0.218, 0.401 + cos(a) * 0.218, 0.293],
      [0.073, 0.162, 0.027],
      0.012,
      -a,
      'ceramic',
    )
    k.box(cream, [sin(a) * 0.231, 0.401 + cos(a) * 0.231, 0.31], [0.074, 0.022, 0.019], 0.007, -a)
  }
  k.ball('#da4f37', [0, 0.401, 0.295], 0.067)
  k.ball('#ffcf55', [0, 0.401, 0.346], 0.042)
}

function windowBox(k: Kit, theme: Theme, side: number) {
  const box = theme === 'ice' ? '#3869a8' : theme === 'peach' ? '#e4576e' : '#a6502d'
  k.box(box, [0, 0.066, 0.225], [0.106, 0.029, 0.041], 0.006)
  k.box('#ffc068', [0, 0.079, 0.225], [0.114, 0.009, 0.047], 0.004)
  if (theme === 'ice') {
    for (const x of [-0.037, -0.012, 0.024, 0.042]) {
      k.ball(snow, [x, 0.084, 0.229], 0.021, 0.013, 0.021)
    }
    return
  }
  for (let j = -1; j <= 1; j++) {
    const x = j * 0.032,
      y = 0.095 + (j === -side ? 0.006 : 0)
    for (const s of [-1, 1])
      k.ball(
        s === 1 ? '#409953' : '#81bb43',
        [x + s * 0.008, y - 0.006, 0.238],
        0.007,
        0.013,
        0.008,
        'clay',
        -s * 0.64,
      )
    const petals = j === 0 ? '#fff8db' : j * side === 1 ? '#ff6374' : '#ff9c2f'
    for (let n = 0; n < 5; n++) {
      const a = (tau * n) / 5 + 0.4 * j
      k.ball(petals, [x + 0.008 * cos(a), y + 0.009 + 0.008 * sin(a), 0.241], 0.006, 0.006, 0.005)
    }
    k.ball(gold, [x, y + 0.009, 0.246], 0.005)
  }
}

function entrance(k: Kit, trim: string, theme: Theme) {
  const parent = k.frame.clone()
  // Continuous arch above a planked door and a brass knob.
  for (const [w, h, z, c] of [
    [0.064, 0.17, 0.169, '#77392c'],
    [0.052, 0.17, 0.188, '#ad5731'],
  ] as const) {
    const shape = new T.Shape()
    shape.moveTo(-w, 0.04)
    shape.lineTo(w, 0.04)
    shape.lineTo(w, h)
    shape.absarc(0, h, w, 0, PI, false)
    shape.closePath()
    const g = new T.ExtrudeGeometry(shape, {
      depth: 0.027,
      curveSegments: 16,
      bevelSize: 0.003,
      bevelThickness: 0.004,
      bevelSegments: 3,
    })
    if (w === 0.052) {
      k.add(new T.ShapeGeometry(shape), '#fff1b0', [0, 0, 0.214], undefined, undefined, 'lamp')
      k.tag = ecoTag.door
    }
    k.add(g, c, [0, 0, z])
  }
  for (const x of [-0.03, -0.01, 0.01, 0.03]) {
    k.box('#80391c', [x, 0.129, 0.219], [0.0025, 0.153, 0.0025], 0.001)
    cord(
      k,
      '#c77941',
      0.0013,
      [
        [x + 0.008, 0.059, 0.22],
        [x + 0.008, 0.104, 0.22],
        [x + 0.005, 0.121, 0.22],
        [x + 0.009, 0.141, 0.22],
        [x + 0.007, 0.165, 0.22],
      ],
      7,
    )
  }
  for (const y of [0.078, 0.148]) {
    k.box('#5e3024', [-0.04, y, 0.222], [0.034, 0.009, 0.005], 0.002)
    k.ball('#ffc064', [-0.029, y, 0.225], 0.003)
  }
  k.ball('#773920', [0, 0.183, 0.223], 0.027, 0.027, 0.008)
  k.ring('#f59d34', [0, 0.183, 0.23], 0.022, 0.004, true)
  k.ball('#ffe08b', [0, 0.183, 0.23], 0.018, 0.018, 0.005, 'lamp')
  k.box('#904532', [0, 0.183, 0.236], [0.034, 0.004, 0.003], 0.001)
  k.box('#904532', [0, 0.183, 0.236], [0.004, 0.034, 0.003], 0.001)
  k.ball('#723124', [0.032, 0.121, 0.218], 0.017, 0.017, 0.009)
  k.ball(gold, [0.032, 0.122, 0.226], 0.013, 0.013, 0.011, 'ceramic')
  k.ball(cream, [0.028, 0.128, 0.235], 0.004)
  k.tag = 0
  for (const side of [-1, 1]) {
    k.frame.copy(parent).multiply(new T.Matrix4().makeRotationY(side * 0.727))
    const casing = theme === 'ice' ? '#386093' : theme === 'forest' ? '#8d342d' : '#a62f55'
    k.box(casing, [0, 0.149, 0.189], [0.125, 0.134, 0.036], 0.016)
    k.box(trim, [0, 0.149, 0.199], [0.115, 0.126, 0.028], 0.012)
    k.box('#713528', [0, 0.147, 0.208], [0.098, 0.109, 0.013], 0.008)
    for (const dx of [-1, 1])
      for (const dy of [-1, 1]) {
        const x = 0.023 * dx,
          y = 0.149 + 0.024 * dy
        k.box('#ec8b39', [x, y, 0.214], [0.041, 0.046, 0.006], 0.003, 0, 'lamp')
        k.box(
          dy > 0 ? '#ffe397' : '#ffbd63',
          [x, y - 0.002, 0.216],
          [0.035, 0.037, 0.005],
          0.002,
          0,
          'lamp',
        )
        k.box(
          dy > 0 ? '#fff5c3' : '#ffe9a4',
          [x - 0.003, y, 0.219],
          [0.006, 0.031, 0.001],
          0,
          -0.48,
          'lamp',
        )
        k.box('#fff6cc', [x + 0.006, y + 0.004, 0.219], [0.002, 0.019, 0.001], 0, -0.48, 'lamp')
      }
    k.box(wood, [0, 0.148, 0.22], [0.097, 0.007, 0.012], 0.003)
    k.box(wood, [0, 0.147, 0.22], [0.008, 0.104, 0.012], 0.003)
    k.box('#da8842', [0, 0.151, 0.226], [0.093, 0.0025, 0.002])
    k.ball(gold, [0, 0.148, 0.228], 0.006, 0.006, 0.003, 'ceramic')
    for (const s of [-1, 1]) {
      k.box(casing, [s * 0.055, 0.151, 0.213], [0.01, 0.117, 0.012], 0.004)
      for (const y of [0.109, 0.19]) k.ball(gold, [s * 0.054, y, 0.22], 0.0035)
    }
    k.box(casing, [0, 0.205, 0.21], [0.134, 0.014, 0.046], 0.005)
    k.box('#f5af54', [0, 0.205, 0.232], [0.121, 0.005, 0.006], 0.002, 0, 'ceramic')
    k.box(cream, [0, 0.083, 0.201], [0.127, 0.018, 0.055], 0.008)
    if (theme === 'ice') {
      k.ball(snow, [0, 0.215, 0.212], 0.069, 0.009, 0.023)
      k.ball(snow, [0.034 * side, 0.215, 0.219], 0.027, 0.015, 0.018)
    }
    windowBox(k, theme, side)
  }
  // Bent iron bracket and a brass porch lamp beside the arch.
  k.frame.copy(parent).multiply(new T.Matrix4().makeRotationY(-0.414))
  cord(k, '#653a30', 0.004, [
    [0, 0.178, 0.193],
    [0, 0.195, 0.226],
    [0, 0.186, 0.24],
    [0, 0.17, 0.24],
  ])
  k.drum('#69382f', [0, 0.169, 0.24], 0.006, 0.022, 0.017)
  k.drum('#ffb343', [0, 0.161, 0.24], 0.02, 0.02, 0.005, 'ceramic')
  k.ball('#ffe9a1', [0, 0.145, 0.24], 0.015, 0.018, 0.015, 'lamp')
  k.drum('#744332', [0, 0.129, 0.24], 0.015, 0.01, 0.006)
  k.ball(gold, [0, 0.124, 0.24], 0.006)
  // Three facets of the back wall remain visible from the far side.
  for (const a of [2.16, PI, tau - 2.16]) {
    k.frame.copy(parent).multiply(new T.Matrix4().makeRotationY(a))
    k.ring('#693332', [0, 0.144, 0.19], 0.053, 0.011, true)
    k.ring(trim, [0, 0.144, 0.195], 0.05, 0.008, true)
    k.ring(gold, [0, 0.144, 0.2], 0.044, 0.003, true)
    k.ball('#ffd37c', [0, 0.144, 0.194], 0.043, 0.043, 0.008, 'lamp')
    k.ball('#fff4c2', [-0.015, 0.165, 0.202], 0.004, 0.015, 0.0015, 'lamp', -0.61)
    k.box(wood, [0, 0.088, 0.193], [0.089, 0.011, 0.041], 0.005)
    k.box(wood, [0, 0.144, 0.202], [0.092, 0.008, 0.007], 0.003)
    k.box(wood, [0, 0.144, 0.202], [0.008, 0.092, 0.007], 0.003)
  }
  k.frame.copy(parent)
  // Each tread rests on a solid riser sunk into the curved surface.
  for (let j = 0; j < 4; j++) {
    const top = 0.045 - 0.035 * j,
      z = 0.232 + 0.028 * j,
      w = 0.144 + 0.012 * j
    k.box('#874629', [0, (top - 0.161) / 2, z], [w - 0.013, top + 0.14, 0.044], 0.004)
    k.box(j % 2 ? '#d89158' : '#cf7b46', [0, top - 0.007, z], [w, 0.016, 0.048], 0.006)
    k.box('#efac66', [0, top - 0.005, z + 0.022], [w - 0.006, 0.009, 0.005], 0.002)
    cord(
      k,
      '#c0763c',
      0.0016,
      [
        [-w * 0.4, top + 0.001, z + 0.003],
        [-0.032, top + 0.001, z + 0.006],
        [0.014, top + 0.001, z + 0.004],
        [w * 0.41, top + 0.001, z + 0.007],
      ],
      6,
    )
    for (const side of [-1, 1])
      k.ball('#95482b', [side * (w / 2 - 0.012), top + 0.0005, z + 0.012], 0.003, 0.002, 0.003)
  }
  for (const s of [-1, 1]) {
    for (const j of [0, 3]) {
      const x = s * (0.078 + 0.006 * j),
        y = 0.046 - 0.035 * j,
        z = 0.23 + 0.028 * j
      // Sink each post into the sloping bank without raising its finial.
      const extra = j === 0 ? 0.048 : 0.018
      k.drum('#793821', [x, y + 0.006 - extra / 2, z], 0.011, 0.013, 0.151 + extra)
      k.drum('#e99b46', [x, y + 0.062, z], 0.0125, 0.0125, 0.012, 'ceramic')
      k.ball('#efa54c', [x, y + 0.079, z], 0.016, 0.016, 0.016, 'ceramic')
    }
    cord(k, wood, 0.009, [
      [s * 0.078, 0.114, 0.23],
      [s * 0.083, 0.076, 0.258],
      [s * 0.091, 0.03, 0.286],
      [s * 0.096, 0.009, 0.314],
    ])
  }
  const foot = new T.Vector3(0, -0.08, 0.316).applyMatrix4(parent).normalize()
  k.at(foot.multiplyScalar(theme === 'forest' ? 1 : 1.016), 1, 0.184)
  k.frame.copy(parent)
  k.blockAt([0, 0, 0.272], 0.128)
  k.close = true
}

function cottage(k: Kit, theme: Theme) {
  k.block(0.262)
  const pink = theme === 'peach',
    ice = theme === 'ice'
  const roof = ice ? '#366fc8' : pink ? '#da3964' : '#e7453d'
  const trim = ice ? '#253f77' : pink ? '#973048' : '#952f24'
  const siding = ice ? '#ffae37' : cream
  turned(k, '#783e2e', [
    [0, -0.12],
    [0.207, -0.12],
    [0.222, -0.103],
    [0.222, 0.029],
    [0.218, 0.04],
    [0.203, 0.047],
    [0, 0.047],
  ])
  const foundation = k.frame.clone()
  for (let j = 0; j < 17; j++) {
    k.frame.copy(foundation).multiply(new T.Matrix4().makeRotationY((j * tau) / 17))
    k.box(['#aa6345', '#bd7150', '#995238'][j % 3], [0, 0.004, 0.219], [0.076, 0.061, 0.021], 0.009)
  }
  k.frame.copy(foundation)
  k.ring('#c47943', [0, 0.04, 0], 0.217, 0.011)
  k.ring('#713926', [0, -0.026, 0], 0.22, 0.009)
  k.drum(siding, [0, 0.155, 0], 0.194, 0.199, 0.241, 'ceramic', 28)
  k.ring(cream, [0, 0.053, 0], 0.192, 0.021)
  // A continuous lip rolls from the porcelain underside into the roof.
  k.ring(trim, [0, 0.237, 0], 0.201, 0.018)
  turned(k, ice ? snow : '#ffdba1', [
    [0.19, 0.228],
    [0.219, 0.229],
    [0.259, 0.239],
    [0.272, 0.248],
    [0.266, 0.269],
    [0.19, 0.271],
  ])
  for (let j = 0; j < 32; j++) {
    const a = (tau * j) / 32
    k.frame.copy(foundation).multiply(new T.Matrix4().makeRotationY(a))
    k.ball(ice ? '#b8f5ff' : '#fff6ce', [0, 0.237, 0.236], 0.014, 0.008, 0.032)
  }
  k.frame.copy(foundation)
  if (!pink) {
    const cap: Array<[number, number]> = [
      [0.249, 0.243],
      [0.269, 0.246],
      [0.278, 0.252],
      [0.281, 0.261],
      [0.281, 0.27],
    ]
    for (let i = 0; i <= 22; i++) {
      const a = (i * PI) / 44
      cap.push([0.279 * cos(a), 0.276 + 0.177 * sin(a)])
    }
    turned(k, roof, cap)
    if (ice) {
      k.ring('#95e7ff', [0, 0.282, 0], 0.277, 0.009)
      k.ring('#f7c260', [0, 0.311, 0], 0.271, 0.004)
    } else {
      k.ring('#bf3520', [0, 0.248, 0], 0.266, 0.006)
    }
  } else {
    k.ring('#e44361', [0, 0.264, 0], 0.248, 0.021)
    for (let j = 0; j < 20; j++) {
      const a = (tau * j) / 20
      k.ball(
        j % 2 ? '#fff0c7' : '#ff9c9c',
        [sin(a) * 0.253, 0.251, cos(a) * 0.253],
        0.034,
        0.022,
        0.034,
        'ceramic',
      )
    }
  }
  entrance(k, trim, theme)
  if (pink) {
    windmill(k)
    return
  }
  k.add(new T.CylinderGeometry(0.067, 0.064, 0.101, 36), trim, [0, 0.343, 0.228], undefined, [PI / 2, 0, 0])
  k.ring(trim, [0, 0.343, 0.276], 0.063, 0.011, true)
  k.ring('#ffbf53', [0, 0.343, 0.281], 0.058, 0.009, true)
  k.ring(cream, [0, 0.343, 0.283], 0.05, 0.004, true)
  k.ball('#28213c', [0, 0.343, 0.277], 0.052, 0.052, 0.009, 'glass')
  for (const s of [-1, 1]) {
    for (const d of [-1, 1])
      k.box(
        '#fffae4',
        [s * 0.022, 0.343 + d * 0.01, 0.288],
        [0.03, 0.008, 0.008],
        0.004,
        -s * d * 0.72,
        'lamp',
      )
  }
  k.box('#ffbd51', [0, 0.343, 0.288], [0.006, 0.043, 0.006], 0.002, -0.29, 'lamp')
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) * tau) / 9,
      r = i % 2 ? 0.016 : 0.024
    k.ball(ice ? '#80e3fd' : '#ffecbd', [sin(a) * 0.202, 0.395, cos(a) * 0.202], r, r * 0.62, r)
    if (!ice && i !== 0 && i !== 8) {
      k.ball(cream, [sin(a + 0.145) * 0.243, 0.362, cos(a + 0.145) * 0.243], 0.012, 0.011, 0.012)
    }
  }
  k.ball(trim, [0, 0.442, 0], 0.08, 0.032, 0.08)
  if (ice) {
    telescope(k)
  } else {
    flag(k, 0, 0.452, 0, '#ffae25')
    k.drum('#ab442e', [-0.138, 0.405, -0.033], 0.043, 0.039, 0.112)
    k.ring(trim, [-0.138, 0.43, -0.033], 0.044, 0.005)
    k.ring('#cc6746', [-0.138, 0.444, -0.033], 0.044, 0.004)
    k.drum(cream, [-0.138, 0.461, -0.033], 0.052, 0.052, 0.033)
    k.ring(cream, [-0.138, 0.476, -0.033], 0.047, 0.007)
    k.drum('#593048', [-0.138, 0.478, -0.033], 0.038, 0.038, 0.003)
    k.tag = ecoTag.smoke
    k.ball('#f0e3ff', [-0.14, 0.514, -0.033], 0.021, 0.024, 0.022)
    k.tag = ecoTag.smoke + 1
    k.ball('#f7eeff', [-0.164, 0.572, -0.033], 0.038, 0.032, 0.035)
    k.tag = ecoTag.smoke + 2
    k.ball('#f7eeff', [-0.204, 0.584, -0.033], 0.026, 0.023, 0.023)
    k.tag = 0
  }
}

function pineTier(width: number, phase: number, detail: boolean) {
  const profile = [
    [0, 0],
    [0.67, -0.06],
    [0.91, -0.052],
    [0.99, -0.02],
    [1, 0.036],
    [0.965, 0.1],
    [0.84, 0.188],
    [0.625, 0.36],
    [0.24, 0.808],
    [0.115, 0.945],
    [0.062, 0.978],
    [0, 0.989],
  ]
  const geo = new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(x * width, y * 0.154)),
    detail ? 28 : 16,
  )
  const p = geo.getAttribute('position')
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      y = p.getY(j),
      z = p.getZ(j)
    const a = Math.atan2(x, z)
    const wave = ((sin(6 * a + phase) + 0.43 * cos(3 * a)) * Math.hypot(x, z)) / width
    p.setXYZ(j, x * (1 + 0.033 * wave), y + 0.008 * wave, z * (1 + 0.033 * wave))
  }
  geo.computeVertexNormals()
  return geo
}

// Shrink or skip a prop cleanly if a different repository's language mix assigns
// a wider landmark next to an existing obstacle.
function fitFrame(k: Kit, neededRadius: number, minScale = 0.62) {
  const room = k.clearRadius(0.005)
  if (room >= neededRadius) return true
  const ratio = room / neededRadius
  if (ratio < minScale) return false
  k.frame.scale(new T.Vector3(ratio, ratio, ratio))
  return true
}

// Every site samples the same warped region as the terrain beneath it.
function habitat(k: Kit, shape: Theme, i: number, kind: 'tree' | 'spire' | 'candy' = 'tree') {
  const patch = k.regions?.at(k.frame)
  const biome = patch?.biome || shape
  const key = patch?.name
  const point = new T.Vector3().setFromMatrixPosition(k.frame)
  const visible = point.z > -0.025
  const prominent = visible && point.y > 0.19
  // Spread the tall landmarks apart so the treeline stays readable in orbit.
  if (key) {
    const special =
      key === 'HTML'
        ? i % 3 !== 1
        : key === 'JavaScript'
          ? i % 4 === 0 && kind === 'tree' && shape !== 'ice'
          : key === 'Python'
            ? i % 6 === 2
            : key === 'CSS' || key === 'Ruby' || key === 'Java'
              ? i % 3 !== 1
              : false
    if (special && kind !== 'candy' && (prominent || !visible || i % 3 === 0)) {
      const prior = k.frame.clone()
      if (key === 'JavaScript') k.frame.scale(new T.Vector3(0.85, 0.94, 0.85))
      k.frame.multiply(new T.Matrix4().makeRotationY(-point.x * 0.46))
      const toyR = languageToyRadius(key)
      if (toyR && fitFrame(k, toyR, 0.68) && languageToy(k, key, i)) return
      k.frame.copy(prior)
    }
  }
  if (biome === 'ice' && (kind === 'spire' || (shape !== 'ice' && i % 3 === 0))) {
    if (fitFrame(k, 0.185, 0.62)) return crystal(k)
  }
  if (kind === 'spire' && biome === 'peach') {
    const toyR = languageToyRadius(key || '')
    if (toyR && fitFrame(k, toyR, 0.68) && languageToy(k, key || '', i)) return
  }
  if (biome === 'peach' && (kind === 'candy' || (shape === 'forest' && i % 6 === 1 && point.y > 0.1))) {
    if (fitFrame(k, 0.132, 0.62)) return sweet(k)
  }
  if (!fitFrame(k, 0.15, 0.58)) return
  tree(k, biome, i)
}
function tree(k: Kit, theme: Theme, i: number) {
  k.block(0.15)
  const pink = theme === 'peach',
    ice = theme === 'ice'
  const palette = pink
    ? ['#fc6088', '#f73c66', '#ff997b', '#ff5780']
    : ['#2ab269', '#a0d23b', '#12896a', '#82c53b', '#2eba71']
  const patch = k.regions?.at(k.frame)
  const crown = new T.Color(palette[i % palette.length])
  if (patch?.name && patch.name !== 'Python') {
    crown.copy(patch.canopy).offsetHSL(0.043 * sin(i * 5), 0, 0.064 * cos(i * 3))
  } else if (patch?.name) crown.lerp(patch.canopy, patch.native ? 0.43 : 0.08)
  const hue = '#' + crown.getHexString()
  const berry = patch?.name ? patch.fruit : pink ? '#ffc9c4' : '#ffc042'
  k.drum(wood, [0, 0.071, 0], 0.019, 0.027, 0.184)
  if (k.close) {
    k.drum('#653c31', [0, 0.013, 0], 0.028, 0.047, 0.055)
    for (const side of [-1, 1]) {
      cord(
        k,
        wood,
        0.011,
        [
          [0, 0.067, 0.011],
          [side * 0.036, 0.095, 0.022],
          [side * 0.062, 0.153, 0.021],
        ],
        5,
      )
    }
  }
  k.tag = ecoTag.canopy
  if (ice || (!pink && i % 5 === 2)) {
    for (let j = 0; j < 3; j++) {
      const width = 0.118 - 0.021 * j
      const y = 0.163 + 0.087 * j
      const phase = j * 0.72 + i
      const pine = new T.Color(ice ? '#167d91' : ['#0e8250', '#10945a', '#2bac62'][j])
      if (patch?.name) pine.lerp(patch.canopy, 0.25)
      k.add(pineTier(width, phase, k.close), '#' + pine.getHexString(), [0, y - 0.072, 0])
      if (ice) {
        if (k.close) k.add(pineTier(width * 0.914, phase, k.close), snow, [0, y - 0.041, 0])
        else k.drum('#e9faff', [0, y + 0.041, 0], 0.013, width * 0.83, 0.145)
        k.ball('#e9faff', [0, y - 0.038, 0], width * 0.92, 0.022, width * 0.92)
      }
      if (j === 2) k.ball(ice ? snow : '#50c377', [0, y + (ice ? 0.107 : 0.078), 0], 0.011, 0.016, 0.011)
    }
  } else {
    const h = i % 3 === 0 ? 0.22 : 0.163
    k.ball(hue, [0, 0.106 + h * 0.77, 0], 0.124, h, 0.125)
    if (k.close) {
      // A pair of sprouting leaves breaks up the rounded outline.
      const tip = 0.106 + h * 1.77
      k.ball(pink ? '#ffb397' : '#abda61', [-0.023, tip + 0.006, 0.007], 0.014, 0.038, 0.015, 'clay', 0.84)
      k.ball(pink ? '#ff8594' : '#78b632', [0.014, tip + 0.009, 0.013], 0.012, 0.029, 0.012, 'clay', -0.62)
      const leaf = pink ? '#ffb9b8' : new T.Color(hue).lerp(new T.Color('#dde56e'), 0.21)
      const color = typeof leaf === 'string' ? leaf : '#' + leaf.getHexString()
      for (const s of [-1, 1]) {
        k.ball(color, [s * 0.057, 0.104 + h * 1.326, 0.092], 0.013, 0.031, 0.012, 'clay', -0.59 * s)
        k.ball(color, [s * 0.082, 0.096 + h * 1.285, 0.092], 0.009, 0.021, 0.01, 'clay', -0.39 * s)
      }
    }
    if (i % 3 !== 0 || pink) {
      k.ball(hue, [-0.077, 0.187, 0.016], 0.091, 0.094, 0.095)
      k.ball(hue, [0.066, 0.213, 0.023], 0.085, 0.104, 0.094)
    }
    if (pink || i % 3 === 1 || patch?.name === 'PHP') {
      for (let j = 0; j < 3; j++) {
        const x = [0.031, -0.074, 0.075][j],
          y = [0.294, 0.233, 0.196][j]
        if (patch?.name === 'PHP') {
          // Cascading violet blossoms beneath the canopy.
          for (let bud = 0; bud < 4; bud++) {
            k.ball(
              bud % 2 ? '#b267e0' : berry,
              [x, y - 0.029 * bud, 0.117],
              0.024 - bud * 0.004,
              0.022,
              0.02,
              'ceramic',
            )
          }
        } else if (patch?.name === 'Ruby') {
          k.add(
            new T.OctahedronGeometry(0.034),
            berry,
            [x, y, 0.114],
            [0.8, 1.15, 0.8],
            [0, j, 0.19],
            'glass',
          )
        } else k.ball(berry, [x, y, 0.111], 0.023, 0.024, 0.023, 'ceramic')
        if (k.close) {
          k.ball(pink ? '#fff8ca' : '#fff6bc', [x - 0.007, y + 0.011, 0.129], 0.005, 0.007, 0.004)
          k.ball(
            pink ? '#ffa9b3' : '#559c35',
            [x + 0.009, y + 0.023, 0.116],
            0.007,
            0.014,
            0.009,
            'clay',
            -0.96,
          )
        }
      }
    }
    k.ball(
      pink ? '#ffc1b0' : '#d9f579',
      [-0.061, 0.108 + h * 1.45, 0.066],
      0.015,
      0.029,
      0.012,
      'clay',
      -0.46,
    )
  }
  k.tag = 0
}

function bridge(k: Kit) {
  k.at(surface('forest', 0.45, edge('forest', 0.45)), 1, 0, -0.12)
  for (let j = -4; j <= 4; j++) {
    k.box(
      j % 2 ? '#df8c47' : '#f9bd6f',
      [0.05 * j, 0.082 - j * j * 0.0047, 0],
      [0.048, 0.045, 0.245],
      0.009,
      -j * 0.17,
    )
  }
  for (const z of [-0.124, 0.124]) {
    for (const x of [-0.19, 0.19]) {
      k.drum(wood, [x, 0.039, z], 0.02, 0.022, 0.184)
      k.ball(gold, [x, 0.128, z], 0.026, 0.018, 0.026)
      k.blockAt([x, 0, Math.sign(z) * 0.158], 0.016)
    }
    k.blockAt([0, 0, Math.sign(z) * 0.16], 0.014)
    k.add(
      new T.TubeGeometry(
        new T.QuadraticBezierCurve3(
          new T.Vector3(-0.19, 0.108, z),
          new T.Vector3(0, 0.217, z),
          new T.Vector3(0.19, 0.108, z),
        ),
        12,
        0.011,
        6,
      ),
      wood,
      [0, 0, 0],
    )
  }
}

function flowers(k: Kit, tint: string, daisy = false) {
  if (daisy) {
    for (let j = 0; j < 5; j++) {
      const a = (tau * j) / 5
      k.ball(tint, [sin(a) * 0.026, 0.022, cos(a) * 0.026], 0.018, 0.013, 0.018)
    }
    k.ball(gold, [0, 0.032, 0], 0.018)
  } else {
    k.ball(tint, [0, 0.023, 0], 0.024)
    k.ball('#ffca4d', [-0.042, 0.013, 0.019], 0.016)
    k.ball(cream, [0.043, 0.018, 0.033], 0.022)
  }
}

function forestDiorama(k: Kit) {
  placeArchive(k, 'forest')
  cottage(k, 'forest')
  bridge(k)
  const grove = [
    [-0.72, 0.694, 0.9],
    [-0.56, 0.814, 0.74],
    [-0.83, 0.48, 0.64],
    [-0.969, 0.178, 0.64],
    [-0.961, -0.28, 0.9],
    [-0.775, -0.645, 0.63],
    [-0.55, -0.796, 0.61],
    [0.514, 0.857, 0.59],
    [0.635, 0.78, 0.85],
    [0.79, 0.595, 0.63],
    [0.92, 0.338, 0.86],
    [0.963, -0.195, 0.91],
    [0.896, -0.36, 0.61],
    [0.566, -0.811, 0.7],
    [0.29, 0.31, 0.71],
    [0.513, 0.189, 0.75],
    [0.687, 0.31, 0.51],
    [-0.618, 0.114, 0.84],
    [-0.73, -0.007, 0.62],
    [-0.611, -0.152, 0.48],
    [0.534, -0.42, 0.77],
    [0.651, -0.477, 0.55],
    [-0.293, -0.591, 0.62],
    [-0.413, -0.47, 0.5],
  ]
  grove.forEach(([x, y, s], i) => {
    k.place(x, y, s, 0.247)
    if (k.close) {
      k.shadow(0.074)
      k.ball('#68c941', [-0.037, 0.017, 0.015], 0.023, 0.042, 0.021, 'clay', 0.67)
      k.ball('#bedd52', [0.042, 0.02, 0.013], 0.021, 0.045, 0.02, 'clay', -0.59)
    }
    habitat(k, 'forest', i)
  })
  const trail = [
    [-0.204, 0.888],
    [-0.29, 0.852],
    [-0.398, 0.806],
    [-0.493, 0.719],
    [-0.554, 0.595],
    [-0.583, 0.469],
    [-0.03, 0.437],
    [0.056, 0.359],
    [0.085, 0.247],
    [0.064, 0.132],
    [0.074, 0.023],
    [0.155, -0.084],
    [0.278, -0.15],
    [0.41, -0.148],
    [0.528, -0.103],
  ]
  for (const [x, y] of trail) {
    k.place(x, y, 1)
    const brick = k.regions?.at(k.frame)?.name === 'HTML'
    if (brick) {
      k.box('#a45533', [0, 0.006, 0], [0.111, 0.025, 0.083], 0.012)
      k.box('#ffab66', [0, 0.017, 0], [0.109, 0.018, 0.082], 0.009)
    } else {
      k.ball('#c39e60', [0, 0.001, 0], 0.066, 0.012, 0.052)
      k.ball('#f9dc9a', [0, 0.009, 0], 0.063, 0.013, 0.05)
    }
  }
  k.place(0.666, -0.072, 1, 0.147, 1, -0.19, -1.07)
  k.block(0.158)
  k.box(wood, [0, 0.059, 0], [0.037, 0.17, 0.035])
  k.box('#ac6538', [0, 0.159, 0], [0.295, 0.156, 0.052], 0.026)
  k.box('#e8a95e', [0, 0.165, 0.024], [0.274, 0.13, 0.029], 0.024)
  for (const i of [-1, 1]) {
    k.box(wood, [0.072 * i, 0.183, 0.043], [0.061, 0.016, 0.018], 0.01, -0.67 * i)
    k.box(wood, [0.072 * i, 0.146, 0.043], [0.061, 0.016, 0.018], 0.01, 0.67 * i)
  }
  k.box(wood, [0, 0.165, 0.043], [0.014, 0.094, 0.018], 0.007, -0.34)
  for (const [j, [x, y]] of [
    [-0.44, -0.209],
    [0.183, 0.619],
    [-0.602, 0.276],
    [0.387, -0.32],
    [-0.271, -0.745],
    [0.59, 0.493],
    [0.416, -0.619],
    [-0.089, -0.576],
    [0.844, 0.099],
    [0.029, -0.219],
    [-0.805, 0.406],
    [-0.718, -0.313],
  ].entries()) {
    k.place(x, y, 1.18, 0.071)
    flowers(k, j % 3 ? cream : red, j % 2 === 0)
  }
  for (let i = 0; i < 34; i++) {
    const a = ((i + k.rnd()) * tau) / 34
    k.at(
      surface('forest', a, edge('forest', a) + (k.rnd() - 0.5) * 0.118).multiplyScalar(0.969),
      1,
      0,
      0.25 * sin(6 * a),
    )
    k.ball('#c8fffc', [0, 0.001, 0], 0.006, 0.007, 0.018 + 0.033 * k.rnd(), 'lamp')
  }
}

// Hard edges need distinct normals on each facet. Reuse the same pair of
// unit meshes for every crystal, including the smaller ones along the coast.
const crystalBody = new T.CylinderGeometry(0.85, 1, 1, 6).toNonIndexed()
const crystalTip = new T.ConeGeometry(0.85, 1.5, 6, 1, true).toNonIndexed()
crystalBody.computeVertexNormals()
crystalTip.computeVertexNormals()

function crystal(k: Kit) {
  k.block(0.185)
  const patch = k.regions?.at(k.frame)
  k.tag = ecoTag.crystal
  for (const [x, y, angle, r, h, c] of [
    [0, 0, 0.04, 0.107, 0.407, '#44abef'],
    [-0.082, 0, 0.39, 0.073, 0.248, '#45d4fb'],
    [0.072, 0, -0.31, 0.062, 0.218, '#729aff'],
  ] as const) {
    const body = new T.Color(c)
    if (patch?.name) body.lerp(patch.canopy, 0.74)
    k.add(
      crystalBody,
      '#' + body.getHexString(),
      [x - sin(angle) * h * 0.47, y + cos(angle) * h * 0.47, 0],
      [r, h, r],
      [0, 0, angle],
      'glass',
    )
    k.add(
      crystalTip,
      patch?.name ? patch.fruit : '#b5fbff',
      [x - sin(angle) * (h * 0.97 + r * 0.75), y + cos(angle) * (h * 0.97 + r * 0.75), 0],
      [r, r, r],
      [0, 0, angle],
      'glass',
    )
  }
  k.tag = 0
}

function iceDiorama(k: Kit) {
  placeArchive(k, 'ice')
  cottage(k, 'ice')
  // A short, staggered approach to the steps. Measure strides along the
  // sphere so they don't stretch into a row of bumps near the pole.
  const tread = bootPrint()
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? -1 : 1
    const angle = 0.67 + i * 0.087 + 0.006 * sin(4 * i)
    const x = 0.124 + 0.048 * sin(i * 0.58) + side * 0.024
    const p = new T.Vector3(x, cos(angle) * sqrt(1 - x * x), sin(angle) * sqrt(1 - x * x))
    const yaw = PI + 0.31 * cos(i * 0.58) + side * 0.12
    k.at(p.multiplyScalar(1.0184 + 0.006 * reliefAt(p)), 0.11, 0, yaw)
    k.add(tread, '#ffffff', [0, 0, 0], undefined, undefined, 'shadow')
  }
  tread.dispose()
  const spires = [
    [-0.496, 0.872, 1.22],
    [-0.285, 0.892, 0.67],
    [0.758, 0.636, 0.87],
    [-0.95, 0.273, 0.62],
    [0.459, -0.657, 0.61],
    [-0.644, -0.475, 0.48],
    [-0.15, 0.209, 0.53],
  ]
  for (const [x, y, s] of spires) {
    k.place(x, y, s, 0.268, y < 0 ? 0.963 : 1.016)
    if (y < 0) k.ball(snow, [0, 0.01, 0], 0.248, 0.059, 0.181)
    habitat(k, 'ice', Math.round(Math.abs(x * 100)), 'spire')
  }
  const pines = [
    [-0.725, 0.683, 0.91],
    [-0.884, 0.447, 0.68],
    [-0.755, 0.371, 0.66],
    [0.466, 0.806, 0.82],
    [0.586, 0.764, 0.63],
    [0.898, 0.405, 0.72],
    [0.775, 0.194, 0.67],
    [-0.568, 0.378, 0.88],
    [-0.34, 0.335, 0.69],
    [0.268, 0.358, 0.91],
    [0.472, 0.215, 0.58],
    [0.729, -0.509, 0.75],
    [-0.25, -0.827, 0.57],
  ]
  for (const [x, y, s] of pines) {
    k.place(x, y, s, 0.219, y < 0 ? 0.966 : 1.016)
    if (y < 0) k.ball(snow, [0, 0, 0], 0.222, 0.046, 0.134)
    habitat(k, 'ice', Math.round(Math.abs(x * 100)))
  }
  for (const [x, y, s] of [
    [-0.215, -0.437, 0.9],
    [-0.39, -0.631, 0.49],
    [0.145, -0.704, 0.61],
    [0.875, -0.193, 0.7],
    [-0.86, -0.362, 0.64],
  ]) {
    k.place(x, y, s, 0.196, 0.963, 0.09)
    k.block(0.152)
    k.drum('#7bcaff', [0, 0.007, 0], 0.144, 0.134, 0.05, 'clay', 7)
    k.ball(snow, [0, 0.031, 0], 0.148, 0.022, 0.143)
  }
  for (const [x, y] of [
    [-0.467, 0.031],
    [0.652, 0.114],
    [0.164, 0.073],
    [-0.116, 0.54],
    [-0.694, 0.203],
  ]) {
    k.place(x, y, 0.88, 0.121, 1.016)
    k.block(0.105)
    for (let i = -1; i <= 1; i++)
      k.ball(i === 0 ? '#749aca' : '#a2c4de', [i * 0.047, 0.004, 0], 0.041, i === 0 ? 0.055 : 0.04, 0.049)
  }
  for (let i = 0; i < 54; i++) {
    const a = ((i + k.rnd()) * tau) / 54
    const b = edge('ice', a) - 0.129 - k.rnd() * 0.91
    k.at(surface('ice', a, b).multiplyScalar(0.965), 1)
    k.ball('#caffff', [0, 0.002, 0], 0.018 + 0.064 * k.rnd(), 0.004, 0.007, 'lamp')
  }
}

function sweet(k: Kit) {
  k.block(0.132)
  k.drum(cream, [0, 0.142, 0], 0.018, 0.019, 0.297)
  k.ball('#fffaee', [0, 0.367, 0], 0.134, 0.134, 0.068, 'ceramic')
  const path: T.Vector3[] = []
  for (let i = 0; i < 64; i++) {
    const a = i * 0.215,
      r = 0.008 + i * 0.00178
    path.push(new T.Vector3(sin(a) * r, 0.367 + cos(a) * r, 0.066 * sqrt(1 - (r / 0.137) ** 2)))
  }
  const glaze = k.regions?.at(k.frame)
  k.add(
    new T.TubeGeometry(new T.CatmullRomCurve3(path), 48, 0.014, 6),
    glaze?.name ? '#' + glaze.canopy.getHexString() : '#f84969',
    [0, 0, 0],
  )
}

function peachDiorama(k: Kit) {
  placeArchive(k, 'peach')
  cottage(k, 'peach')
  for (let i = 0; i < 6; i++) {
    k.place(-0.121 + 0.201 * sin(i * 0.582), 0.825 - 0.076 * i, 1, 0, 1.016)
    k.ball(i % 2 === 0 ? '#8f4a3a' : '#b46946', [0, 0.009, 0], 0.052, 0.015, 0.042)
    k.ball('#ffebc3', [0, 0.014, 0], 0.042, 0.016, 0.036)
  }
  for (const [x, y, s] of [
    [-0.606, 0.812, 0.936],
    [0.664, 0.734, 0.93],
    [0.938, 0.206, 0.7],
    [-0.86, 0.196, 0.592],
  ]) {
    k.place(x, y, s, 0.132, 1.016, 0, -0.25)
    habitat(k, 'peach', Math.round(Math.abs(x * 100)), 'candy')
  }
  const grove = [
    [-0.383, 0.906, 0.7],
    [0.363, 0.903, 0.83],
    [-0.757, 0.602, 0.92],
    [-0.885, 0.461, 0.7],
    [0.835, 0.469, 1],
    [0.663, 0.423, 0.66],
    [-0.311, 0.279, 0.87],
    [-0.496, 0.281, 0.66],
    [0.109, 0.312, 0.93],
    [0.375, 0.225, 0.592],
  ]
  grove.forEach(([x, y, s], i) => {
    k.place(x, y, s, 0.243, 1.016)
    habitat(k, 'peach', i)
  })
  for (const [x, y, s] of [
    [-0.779, -0.535, 0.928],
    [0.63, -0.656, 0.972],
    [-0.338, -0.758, 0.824],
    [0.221, -0.666, 0.653],
  ]) {
    k.place(x, y, s, 0.164, 0.96, 0.07)
    const flavor = k.regions?.at(k.frame)?.name
    k.block(flavor === 'JavaScript' ? 0.162 : flavor === 'Ruby' ? 0.156 : 0.152)
    if (flavor === 'Ruby') {
      const jewel = new T.LatheGeometry(
        [
          [0, -0.037],
          [0.136, 0.098],
          [0.136, 0.115],
          [0.078, 0.181],
          [0, 0.181],
        ].map(([r, h]) => new T.Vector2(r, h)),
        8,
      ).toNonIndexed()
      jewel.computeVertexNormals()
      k.add(jewel, '#e10048', [0, 0, 0], [1, 1, 1], [0.34, 0, 0.14], 'glass')
    } else if (flavor === 'JavaScript') {
      k.ball('#ffd72b', [0, 0.065, 0], 0.151, 0.108, 0.109, 'ceramic', -0.32)
      k.ball('#fbb72a', [0.137, 0.019, 0.009], 0.026, 0.022, 0.021)
    } else if (flavor === 'Java') {
      for (const s of [-1, 1])
        k.ball('#88462b', [s * 0.061, 0.061, 0], 0.066, 0.157, 0.079, 'ceramic', -0.17)
      cord(k, '#492929', 0.012, [
        [0.016, -0.015, 0.045],
        [-0.007, 0.065, 0.041],
        [0.02, 0.16, 0.032],
      ])
    } else k.ball('#f6405f', [0, 0.065, 0], 0.124, 0.124, 0.124, 'glass')
    k.add(
      new T.TubeGeometry(
        new T.QuadraticBezierCurve3(
          new T.Vector3(0, 0.159, 0),
          new T.Vector3(0, 0.252, 0),
          new T.Vector3(0.083, 0.282, 0),
        ),
        8,
        0.012,
        6,
      ),
      wood,
      [0, 0, 0],
    )
    k.ball('#56c47d', [-0.056, 0.239, 0], 0.089, 0.038, 0.044, 'clay', -0.319)
    if (flavor !== 'Java') k.ball('#ffe7d8', [-0.06, 0.099, 0.099], 0.016, 0.024, 0.018)
  }
  for (const [x, y] of [
    [-0.668, 0.133],
    [0.41, 0.097],
    [-0.522, 0.529],
    [0.21, 0.677],
    [0.494, 0.55],
    [-0.051, 0.204],
    [-0.19, -0.007],
  ]) {
    k.place(x, y, 1.4, 0.075, 1.017)
    flowers(k, cream, true)
  }
  const candy = ['#ffd348', '#67e9ef', '#ffedd6', '#f54570', '#c8f786']
  for (let i = 0; i < 111; i++) {
    const a = ((i + k.rnd()) * tau) / 111
    const upper = i % 2 === 0
    const b = edge('peach', a) + (upper ? 0.12 + k.rnd() * 0.665 : -0.289 - k.rnd() * 0.85)
    k.at(surface('peach', a, b).multiplyScalar(upper ? 1.017 : 0.963), 1, 0, PI * k.rnd())
    k.ball(candy[i % candy.length], [0, 0.009, 0], 0.014, 0.016, i % 3 === 1 ? 0.015 : 0.041, 'ceramic')
  }
}

function details(k: Kit, theme: Theme) {
  // Plants on the far side become visible while orbiting a world.
  for (let i = 0; i < 12; i++) {
    const size = 0.55 + 0.36 * k.rnd()
    let placed = false
    for (let attempt = 0; attempt < 18 && !placed; attempt++) {
      const a = PI * (0.62 + 0.76 * k.rnd())
      const b = edge(theme, a) + (theme === 'forest' && i % 2 === 0 ? -1 : 1) * (0.245 + 0.67 * k.rnd())
      const dir = surface(theme, a, b)
      const clear = k.obstacles.every((ob) => dir.distanceTo(ob.center) >= ob.radius + 0.18 * size + 0.04)
      if (!clear) continue
      k.at(dir.multiplyScalar(theme === 'forest' ? 1 : 1.016), size, 0.211)
      habitat(k, theme, i)
      placed = true
    }
  }
  if (theme !== 'forest') return
  for (let i = 0; i < 66; i++) {
    const a = k.rnd() * tau,
      b = edge(theme, a) + (i % 2 === 0 ? -1 : 1) * (0.207 + 0.89 * k.rnd())
    k.at(surface(theme, a, b), 0.64 + 0.5 * k.rnd(), 0, PI * k.rnd())
    k.ball('#489d4f', [0, 0.013, 0], 0.009, 0.031, 0.013, 'clay', -0.44)
    k.ball('#bde958', [-0.018, 0.014, 0.006], 0.011, 0.026, 0.009, 'clay', 0.56)
  }
}

export function createPlanet(theme: Theme, seed = 17, regions?: Regions) {
  const k = new Kit(seed)
  k.regions = regions
  if (theme === 'forest') forestDiorama(k)
  else if (theme === 'ice') iceDiorama(k)
  else peachDiorama(k)
  details(k, theme)
  const model = k.finish(landscape(theme, seed, regions))
  model.userData.regions = regions
  return model
}
