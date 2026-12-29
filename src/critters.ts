import * as T from 'three'
import { languageToy } from './languageToys'
import { Kit, type Point } from './planetKit'

const { PI, sin, cos } = Math
const tau = PI * 2
const gold = '#ffbb32',
  ink = '#281f3b',
  white = '#fffaf2',
  blush = '#ff938e'
const sides = [-1, 1]
const zero: Point = [0, 0, 0]

function strand(k: Kit, c: string, r: number, path: Point[]) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
  k.add(new T.TubeGeometry(curve, Math.max(8, path.length * 3), r, 10), c, zero)
  k.ball(c, path[0], r)
  k.ball(c, path[path.length - 1], r)
}
function eyes(k: Kit, gap: number, y: number, z: number, r = 0.053) {
  for (const s of sides) {
    const x = s * gap
    k.ball(ink, [x, y, z], r, r * 1.23, r * 0.82, 'glass')
    k.ball(white, [x - r * 0.32, y + r * 0.38, z + r * 0.75], r * 0.28, r * 0.29, r * 0.21, 'lamp')
  }
}
function smile(k: Kit, y: number, z: number) {
  strand(k, ink, 0.014, [
    [-0.058, y, z],
    [0, y - 0.032, z + 0.006],
    [0.058, y, z],
  ])
}

function python(k: Kit) {
  const blue = '#3183db',
    light = '#51b3ff'
  // Two loops taper into a raised neck, with a yellow throat and tail tip.
  k.add(new T.TorusGeometry(0.318, 0.153, 21, 45), gold, [0, 0.158, 0], [1, 1, 1], [PI / 2, 0, 0])
  k.add(
    new T.TorusGeometry(0.285, 0.136, 21, 45),
    blue,
    [-0.042, 0.335, -0.036],
    [1, 1, 1],
    [1.63, -0.05, 0],
  )
  strand(k, gold, 0.075, [
    [0.29, 0.19, 0],
    [0.423, 0.197, 0.035],
    [0.558, 0.298, 0],
    [0.553, 0.387, 0],
  ])
  strand(k, blue, 0.169, [
    [-0.31, 0.357, 0.015],
    [-0.085, 0.377, 0.025],
    [0.036, 0.536, 0.028],
    [0.007, 0.695, 0.034],
  ])
  for (let j = 0; j < 3; j++) {
    k.ball(j === 2 ? '#ffc33a' : '#ffe475', [0.012, 0.423 + j * 0.063, 0.108], 0.128, 0.075, 0.119)
  }
  k.ball(light, [0, 0.785, 0.078], 0.374, 0.269, 0.315, 'ceramic')
  k.ball('#ffdb59', [0, 0.685, 0.187], 0.322, 0.145, 0.261)
  for (const s of sides) {
    k.ball(blush, [s * 0.246, 0.742, 0.327], 0.052, 0.028, 0.024)
    k.ball('#99592c', [s * 0.056, 0.728, 0.432], 0.013, 0.021, 0.014)
    k.ball('#2477bb', [s * 0.145, 0.823, 0.347], 0.077, 0.091, 0.047)
    k.ball('#65c9ff', [s * 0.231, 0.937, 0.238], 0.049, 0.039, 0.042)
  }
  eyes(k, 0.145, 0.835, 0.36, 0.067)
  for (const s of sides) k.ball('#91deff', [s * 0.145 + 0.018, 0.804, 0.405], 0.011, 0.012, 0.009, 'lamp')
  strand(k, '#9b5933', 0.011, [
    [-0.092, 0.656, 0.436],
    [0, 0.627, 0.433],
    [0.092, 0.656, 0.436],
  ])
  strand(k, '#f64e79', 0.022, [
    [0, 0.625, 0.428],
    [0, 0.611, 0.506],
    [0.041, 0.564, 0.566],
  ])
  strand(k, '#f64e79', 0.016, [
    [0, 0.611, 0.506],
    [-0.048, 0.566, 0.556],
  ])
  k.ball('#9ad8ff', [-0.11, 0.982, 0.257], 0.067, 0.022, 0.022, 'ceramic', 0.33)
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) * tau) / 12
    const p: Point = [sin(a) * 0.402 - 0.042, 0.365 - 0.013 * cos(a), cos(a) * 0.402 - 0.036]
    k.add(
      new T.SphereGeometry(1, 10, 8),
      i % 2 ? '#8dd8ff' : '#79caff',
      p,
      [0.049, 0.048, 0.025],
      [0, a, 0],
      'ceramic',
    )
    const b = a + PI / 12
    k.add(
      new T.SphereGeometry(1, 10, 8),
      '#ffdf77',
      [sin(b) * 0.455, 0.132, cos(b) * 0.455],
      [0.044, 0.06, 0.022],
      [0, b, 0],
    )
  }
}

function elephant(k: Kit) {
  const lilac = '#ae9bec',
    pale = '#d2c2ff'
  k.ball(lilac, [0, 0.327, -0.116], 0.347, 0.284, 0.36)
  for (const s of sides) {
    for (const z of [-0.182, 0.127]) {
      k.ball(lilac, [s * 0.194, 0.163, z], 0.135, 0.198, 0.147)
      k.ball(pale, [s * 0.195, 0.061, z + 0.084], 0.088, 0.073, 0.064)
    }
    k.ball('#947bd6', [s * 0.354, 0.668, 0.008], 0.249, 0.277, 0.146, 'clay', s * -0.25)
    k.ball('#f5adce', [s * 0.4, 0.673, 0.072], 0.169, 0.195, 0.122, 'clay', s * -0.25)
  }
  k.ball(lilac, [0, 0.651, 0.137], 0.396, 0.351, 0.357)
  for (const s of sides) {
    k.ball(blush, [s * 0.221, 0.558, 0.416], 0.068, 0.039, 0.024)
    k.ball(white, [s * 0.125, 0.463, 0.421], 0.046, 0.095, 0.057, 'ceramic', s * -0.35)
  }
  eyes(k, 0.168, 0.661, 0.448)
  strand(k, lilac, 0.093, [
    [0, 0.572, 0.443],
    [0, 0.475, 0.529],
    [0.047, 0.344, 0.603],
    [0.153, 0.326, 0.635],
    [0.212, 0.42, 0.646],
  ])
  k.ball(pale, [0.213, 0.421, 0.646], 0.108, 0.098, 0.109)
  for (const s of sides) k.ball('#59497a', [0.216 + s * 0.035, 0.477, 0.733], 0.018, 0.023, 0.013)
  k.ball(pale, [-0.13, 0.918, 0.331], 0.068, 0.027, 0.025, 'ceramic', 0.31)
}

function gopher(k: Kit) {
  const cyan = '#39bad3',
    belly = '#b7f4ed',
    tan = '#ffdda7'
  k.ball(cyan, [0, 0.48, 0], 0.368, 0.459, 0.327)
  k.ball(belly, [0, 0.368, 0.133], 0.302, 0.29, 0.24)
  for (const s of sides) {
    k.ball(tan, [s * 0.203, 0.07, 0.118], 0.13, 0.08, 0.14)
    k.ball(cyan, [s * 0.325, 0.81, 0], 0.112)
    k.ball('#1b7198', [s * 0.335, 0.82, 0.05], 0.069)
    k.ball(tan, [s * 0.362, 0.379, 0.132], 0.079, 0.134, 0.074, 'clay', -0.51 * s)
  }
  k.ball(cyan, [0, 0.691, 0.028], 0.381, 0.303, 0.302)
  for (const s of sides) {
    k.ball(white, [s * 0.147, 0.738, 0.283], 0.132, 0.141, 0.084)
    k.box(white, [s * 0.036, 0.465, 0.35], [0.063, 0.128, 0.053], 0.009)
  }
  eyes(k, 0.123, 0.741, 0.355, 0.052)
  k.ball(tan, [0, 0.552, 0.307], 0.168, 0.09, 0.094)
  k.ball(ink, [0, 0.601, 0.389], 0.072, 0.046, 0.043, 'glass')
}

function crab(k: Kit) {
  const shell = '#ff673f',
    accent = '#f0432f'
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const x = 0.348 + i * 0.102,
        z = 0.176 - i * 0.167
      strand(k, accent, 0.041, [
        [s * x * 0.6, 0.331, z],
        [s * x, 0.24, z],
        [s * (x + 0.044), 0.101, z],
      ])
    }
    strand(k, accent, 0.053, [
      [s * 0.284, 0.349, 0],
      [s * 0.564, 0.406, 0],
      [s * 0.607, 0.611, 0],
    ])
    k.ball(shell, [s * 0.624, 0.638, 0], 0.17, 0.139, 0.127)
    k.ball(shell, [s * 0.748, 0.743, 0], 0.088, 0.168, 0.088, 'clay', 0.152 * s)
    k.ball(shell, [s * 0.536, 0.747, 0], 0.074, 0.102, 0.083, 'clay', 0.415 * s)
    k.ball(white, [s * 0.749, 0.81, 0.079], 0.024, 0.039, 0.02)
  }
  k.ball(shell, [0, 0.428, 0], 0.47, 0.298, 0.303, 'ceramic')
  k.ball('#ffb773', [0, 0.271, 0.037], 0.367, 0.126, 0.239)
  for (const s of sides) {
    k.ball(shell, [s * 0.194, 0.697, 0.064], 0.124)
    k.ball(blush, [s * 0.231, 0.422, 0.263], 0.064, 0.033, 0.021)
  }
  eyes(k, 0.197, 0.725, 0.158, 0.068)
  smile(k, 0.454, 0.313)
}

function gemstone(k: Kit, c: string, x: number, angle: number, scale = 1) {
  const shape = new T.CylinderGeometry(0.134, 0.201, 0.716, 6)
  const tip = new T.ConeGeometry(0.134, 0.276, 6)
  k.add(
    shape,
    c,
    [x - sin(angle) * 0.336 * scale, cos(angle) * 0.336 * scale, 0],
    [scale, scale, scale],
    [0, 0.3, angle],
    'glass',
  )
  k.add(
    tip,
    '#a5faff',
    [x - sin(angle) * 0.832 * scale, cos(angle) * 0.832 * scale, 0],
    [scale, scale, scale],
    [0, 0.3, angle],
    'glass',
  )
}
function crystals(k: Kit, pair: boolean) {
  gemstone(k, '#167ae4', pair ? -0.146 : 0, pair ? 0.194 : 0)
  gemstone(k, '#50dcff', 0.154, pair ? -0.194 : -0.47, pair ? 1 : 0.64)
  if (!pair) gemstone(k, '#617bf3', -0.13, 0.35, 0.464)
  else
    for (const s of sides) {
      k.box(white, [s * 0.214, 0.462, 0.182], [0.194, 0.047, 0.038], 0.019)
      k.box(white, [s * 0.214, 0.462, 0.182], [0.047, 0.194, 0.038], 0.019)
    }
}

function ruby(k: Kit, prism = false) {
  const colors = prism
    ? ['#d674fb', '#a55fda', '#ffba63', '#f58ad4']
    : ['#ed073c', '#ba1244', '#ff6f77', '#ff174b']
  const point = (j: number, h: number, r: number, off = 0): Point => [
    sin(((j + off) * tau) / 8) * r,
    h,
    cos(((j + off) * tau) / 8) * r,
  ]
  function facet(c: string, a: Point, b: Point, d: Point) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...d], 3))
    geo.computeVertexNormals()
    k.add(geo, c, zero, undefined, undefined, 'glass')
  }
  for (let j = 0; j < 8; j++) {
    const a = point(j, 0.553, 0.593),
      b = point(j + 1, 0.553, 0.593)
    const x = point(j, 0.893, 0.329, 0.5),
      y = point(j + 1, 0.893, 0.329, 0.5)
    facet(colors[j % 2], zero, b, a)
    facet(colors[(j % 2) + 2], a, b, x)
    facet(colors[(j + 1) % 3], x, b, y)
    facet(colors[2], x, y, [0, 0.893, 0])
  }
}

function block(k: Kit, kind: string) {
  const color = kind === 'JavaScript' ? '#ffca2d' : kind === 'C#' ? '#9b6cf7' : '#7096b7'
  for (const s of sides) {
    k.ball(ink, [s * 0.229, 0.103, 0.016], 0.149, 0.103, 0.169)
    k.ball(color, [s * 0.431, 0.432, 0], 0.107, 0.143, 0.117)
    if (kind === 'C')
      for (let j = 0; j < 3; j++) k.box(gold, [s * 0.506, 0.293 + 0.221 * j, 0], [0.213, 0.071, 0.142])
  }
  k.box(color, [0, 0.566, 0], [0.883, 0.866, 0.707], 0.136, 0, 'ceramic')
  eyes(k, 0.177, 0.488, 0.358, 0.057)
  smile(k, 0.426, 0.353)
  if (kind === 'JavaScript') {
    const bolt = new T.Shape()
    bolt.moveTo(0.059, 0.925)
    bolt.lineTo(-0.096, 0.769)
    bolt.lineTo(-0.011, 0.769)
    bolt.lineTo(-0.034, 0.639)
    bolt.lineTo(0.106, 0.804)
    bolt.lineTo(0.028, 0.804)
    bolt.closePath()
    k.add(
      new T.ExtrudeGeometry(bolt, {
        depth: 0.015,
        bevelSize: 0.01,
        bevelThickness: 0.008,
        bevelSegments: 2,
      }),
      white,
      [0, 0, 0.359],
    )
  } else if (kind === 'C') {
    const arc = Array.from({ length: 13 }, (_, i): Point => {
      const a = 0.73 + ((tau - 1.46) * i) / 12
      return [0.095 * cos(a), 0.776 + 0.095 * sin(a), 0.356]
    })
    strand(k, white, 0.022, arc)
  } else {
    for (const s of sides) {
      k.box(white, [s * 0.052, 0.779, 0.359], [0.029, 0.209, 0.019], 0.009, -0.22)
      k.box(white, [0, 0.779 + s * 0.046, 0.36], [0.208, 0.029, 0.019])
    }
  }
}
function mug(k: Kit) {
  k.ring('#ff7744', [0.344, 0.367, 0], 0.185, 0.044, true)
  k.drum('#ff845c', [0, 0.345, 0], 0.366, 0.297, 0.548, 'ceramic')
  k.ring(white, [0, 0.61, 0], 0.357, 0.028)
  k.ring(white, [0, 0.073, 0], 0.269, 0.037)
  k.drum('#633126', [0, 0.624, 0], 0.345, 0.339, 0.007)
  for (const i of sides)
    strand(k, '#ffefcf', 0.024, [
      [i * 0.082, 0.678, 0],
      [i * 0.082 - 0.05, 0.785, 0],
      [i * 0.082 + 0.025, 0.889, 0],
      [i * 0.082, 0.989, 0],
    ])
  eyes(k, 0.151, 0.384, 0.303)
  smile(k, 0.32, 0.341)
}

function flower(k: Kit) {
  const colors = ['#ff5d76', '#ff9c29', '#ffd030', '#61dd6b', '#4bdad1', '#4785ff', '#bb67e7']
  strand(k, '#349c66', 0.039, [
    [0, 0, 0],
    [0.023, 0.284, 0],
    [0, 0.61, 0],
  ])
  for (const s of sides) k.ball('#63ca77', [s * 0.128, 0.19, 0], 0.175, 0.071, 0.05, 'clay', s * 0.637)
  colors.forEach((c, i) => {
    const a = (i * tau) / colors.length
    k.ball(c, [sin(a) * 0.261, 0.647 + cos(a) * 0.261, 0], 0.139, 0.192, 0.095, 'ceramic', -a)
  })
  k.ball('#ffce37', [0, 0.648, 0.061], 0.224, 0.224, 0.123)
  eyes(k, 0.096, 0.678, 0.173, 0.038)
  smile(k, 0.615, 0.183)
}

function telescope(k: Kit) {
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 + 0.49
    strand(k, '#bf7141', 0.033, [
      [0, 0.613, 0],
      [sin(a) * 0.385, 0, cos(a) * 0.385],
    ])
  }
  k.ball('#88674d', [0, 0.574, 0], 0.111)
  const geo = new T.CylinderGeometry(0.193, 0.104, 0.823, 24)
  k.add(geo, '#ff974a', [0, 0.734, 0], [1, 1, 1], [0, -0.536, -1.09], 'ceramic')
  k.add(
    new T.CylinderGeometry(0.213, 0.213, 0.087, 24),
    gold,
    [0.287, 0.903, 0.173],
    [1, 1, 1],
    [0, -0.536, -1.09],
  )
  k.add(
    new T.CylinderGeometry(0.172, 0.172, 0.034, 24),
    '#4d65b3',
    [0.329, 0.921, 0.197],
    [1, 1, 1],
    [0, -0.536, -1.09],
    'glass',
  )
  k.add(
    new T.CylinderGeometry(0.123, 0.123, 0.119, 20),
    ink,
    [-0.337, 0.532, -0.199],
    [1, 1, 1],
    [0, -0.536, -1.09],
  )
}

function house(k: Kit) {
  languageToy(k, 'HTML', 1)
}

function shell(k: Kit) {
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.355
    k.ball(
      i % 2 ? '#67dcaa' : '#80f5c6',
      [sin(a) * 0.38, 0.17 + cos(a) * 0.38, 0],
      0.126,
      0.411,
      0.155,
      'ceramic',
      -a,
    )
  }
  k.ball('#57bb8f', [0, 0.115, 0], 0.288, 0.118, 0.135)
  k.ball(white, [0, 0.242, 0.103], 0.157, 0.145, 0.155, 'glass')
  k.ball(white, [-0.055, 0.308, 0.234], 0.022, 0.019, 0.018, 'lamp')
}
function gear(k: Kit) {
  k.ring('#56adc9', [0, 0.483, 0], 0.294, 0.129, true)
  k.ring('#9bdfed', [0, 0.483, 0.085], 0.225, 0.047, true)
  for (let j = 0; j < 9; j++) {
    const a = (j * tau) / 9
    k.box('#4b9ace', [sin(a) * 0.421, 0.483 + cos(a) * 0.421, 0], [0.183, 0.191, 0.18], 0.017, -a)
  }
}
function moon(k: Kit) {
  const shape = new T.Shape()
  shape.moveTo(0.174, 0.963)
  shape.bezierCurveTo(-0.686, 1.087, -0.6, -0.209, 0.289, 0.109)
  shape.bezierCurveTo(-0.16, 0.195, -0.281, 0.759, 0.174, 0.963)
  k.add(
    new T.ExtrudeGeometry(shape, {
      depth: 0.127,
      bevelThickness: 0.083,
      bevelSize: 0.063,
      bevelSegments: 6,
    }),
    '#a199ff',
    [0.063, 0, -0.062],
  )
  k.ball(gold, [0.299, 0.616, 0], 0.081)
  k.ball('#ffffec', [0.124, 0.447, 0], 0.046)
}
function swift(k: Kit) {
  k.ball('#ff724a', [0, 0.471, 0], 0.32, 0.396, 0.282)
  for (const s of sides) {
    k.ball('#f34d45', [s * 0.392, 0.576, -0.031], 0.143, 0.422, 0.114, 'clay', s * -0.842)
    k.ball('#ffaf49', [s * 0.152, 0.073, 0.039], 0.103, 0.063, 0.146)
  }
  k.ball('#ffefe1', [0, 0.383, 0.119], 0.252, 0.239, 0.196)
  k.ball('#ff8055', [0, 0.712, 0.077], 0.308, 0.279, 0.266)
  k.ball('#ffbf26', [0, 0.624, 0.347], 0.078, 0.051, 0.078)
  eyes(k, 0.119, 0.741, 0.319, 0.041)
}

function star(k: Kit) {
  const shape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5,
      r = i % 2 ? 0.251 : 0.45
    const x = sin(a) * r,
      y = 0.462 + cos(a) * r
    if (!i) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  k.add(
    new T.ExtrudeGeometry(shape, {
      depth: 0.125,
      bevelThickness: 0.086,
      bevelSize: 0.065,
      bevelSegments: 5,
    }),
    '#ffcc43',
    [0, 0, -0.062],
  )
  eyes(k, 0.146, 0.487, 0.167)
  smile(k, 0.422, 0.154)
}

const models = new Map<string, (k: Kit) => void>([
  ['Python', python],
  ['PHP', elephant],
  ['Ruby', ruby],
  ['Go', gopher],
  ['Rust', crab],
  ['JavaScript', (k) => block(k, 'JavaScript')],
  ['TypeScript', (k) => crystals(k, false)],
  ['C', (k) => block(k, 'C')],
  ['C#', (k) => block(k, 'C#')],
  ['C++', (k) => crystals(k, true)],
  ['Java', mug],
  ['CSS', flower],
  ['HTML', house],
  ['Shell', shell],
  ['PowerShell', shell],
  ['Astro', telescope],
  ['Swift', swift],
  ['GDScript', gear],
  ['Lua', moon],
  ['Kotlin', (k) => ruby(k, true)],
])

// Unit-height toys with the origin directly underneath their feet. Models face +Z.
export function createCritter(language: string) {
  const k = new Kit(11)
  const draw = models.get(language) ?? star
  draw(k)
  const group = k.finish(new T.Group())
  const box = new T.Box3().setFromObject(group)
  const scale = 1 / (box.max.y - box.min.y)
  for (const part of group.children) {
    if (part instanceof T.Mesh) part.geometry.translate(0, -box.min.y, 0).scale(scale, scale, scale)
  }
  return group
}
