import * as T from 'three'
import type { Kit, Point } from './planetKit'

const { PI, sin, cos } = Math
const milk = '#fff2c9'
const brass = '#f7a129'
const ink = '#403459'
const sides = [-1, 1]
const brick = new T.BoxGeometry()
const bead = new T.SphereGeometry(1, 8, 5)

function relief(profile: [number, number][], depth: number, bevel: number) {
  const shape = new T.Shape(profile.map(([x, y]) => new T.Vector2(x, y)))
  shape.closePath()
  return new T.ExtrudeGeometry(shape, {
    depth,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  }).translate(0, 0, -depth / 2)
}

const walls = relief(
  [
    [-0.134, 0],
    [0.134, 0],
    [0.134, 0.243],
    [0, 0.354],
    [-0.134, 0.243],
  ],
  0.21,
  0.006,
)
const bolt = relief(
  [
    [0.018, 0.211],
    [0.093, 0.211],
    [0.017, 0.126],
    [0.087, 0.126],
    [-0.054, 0],
    [-0.027, 0.09],
    [-0.096, 0.09],
  ],
  0.046,
  0.009,
)

function house(k: Kit, i: number) {
  const roof = i % 2 ? '#ed5131' : '#ee4537'
  const frame = '#914128'
  k.add(walls, '#ff943c', [0, 0.006, 0])
  k.box(frame, [0, 0.008, 0], [0.299, 0.048, 0.242], 0.01)
  k.box(milk, [0, 0.157, 0], [0.292, 0.021, 0.236], 0.008)
  k.box('#b94b32', [0.081, 0.326, -0.045], [0.052, 0.12, 0.063], 0.009)
  k.box('#fe9050', [0.081, 0.385, -0.045], [0.07, 0.03, 0.077], 0.008)
  k.add(brick, ink, [0.081, 0.401, -0.045], [0.043, 0.004, 0.046])
  for (const s of sides) {
    // Two overhanging roof slabs with an exposed timber underside.
    k.box(frame, [s * 0.081, 0.29, 0], [0.21, 0.029, 0.265], 0.01, -s * 0.692)
    k.box(roof, [s * 0.083, 0.313, 0], [0.229, 0.042, 0.286], 0.013, -s * 0.692, 'ceramic')
    const x = s * 0.093
    k.box(frame, [x, 0.095, 0.115], [0.066, 0.083, 0.016], 0.007)
    k.add(brick, '#ffe692', [x, 0.095, 0.124], [0.049, 0.064, 0.005], undefined, 'lamp')
    k.add(brick, milk, [x, 0.097, 0.128], [0.056, 0.009, 0.007])
    k.add(brick, milk, [x, 0.051, 0.126], [0.074, 0.013, 0.024])
    k.add(brick, frame, [s * 0.142, 0.103, 0], [0.012, 0.077, 0.095])
    k.add(brick, '#ffe290', [s * 0.149, 0.103, 0], [0.005, 0.059, 0.077], undefined, 'lamp')
  }
  k.box('#9b3c22', [0, 0.082, 0.117], [0.088, 0.132, 0.025], 0.011)
  k.box('#5479a6', [0, 0.078, 0.13], [0.067, 0.113, 0.013], 0.006)
  k.ball(brass, [0.021, 0.076, 0.14], 0.009)
  k.box(milk, [0, 0.019, 0.137], [0.137, 0.028, 0.056], 0.009)
  k.box(ink, [0, 0.236, 0.115], [0.16, 0.102, 0.021], 0.01)
  for (const s of sides)
    for (const v of sides) {
      k.add(
        brick,
        milk,
        [s * 0.04, 0.236 + v * 0.016, 0.13],
        [0.047, 0.014, 0.011],
        [0, 0, -s * v * 0.75],
        'lamp',
      )
    }
}

function beacon(k: Kit) {
  k.drum(ink, [0, 0.02, 0], 0.122, 0.149, 0.07)
  k.drum(brass, [0, 0.06, 0], 0.126, 0.129, 0.032, 'ceramic')
  k.drum('#137588', [0, 0.133, 0], 0.082, 0.105, 0.135, 'glass')
  k.drum('#4ce6e7', [0, 0.131, 0], 0.086, 0.101, 0.078, 'glass')
  for (let n = 0; n < 6; n++) {
    const a = (n * PI) / 3 + 0.5
    k.drum('#28527e', [0.094 * sin(a), 0.134, 0.094 * cos(a)], 0.012, 0.016, 0.12, 'ceramic', 7)
  }
  k.drum(ink, [0, 0.204, 0], 0.132, 0.111, 0.038)
  k.drum('#ff9f22', [0, 0.229, 0], 0.114, 0.134, 0.027, 'ceramic')
  k.drum('#fff8bf', [0, 0.247, 0], 0.093, 0.093, 0.014, 'lamp')
  k.add(bolt, '#f88212', [0, 0.253, 0], undefined, undefined, 'ceramic')
  k.add(bolt, '#ffe539', [0, 0.267, 0], [0.84, 0.87, 1.28], undefined, 'lamp')
}

const rainbow = ['#ff4a71', '#ff8b39', '#ffdf45', '#a3df59', '#28d4bf', '#588bff', '#915aff', '#f76bcd']
function flower(k: Kit, i: number) {
  k.drum('#339047', [0, 0.149, 0], 0.018, 0.029, 0.325)
  for (const s of sides) {
    k.ball(
      s < 0 ? '#6ec345' : '#b0de39',
      [s * 0.066, 0.116 - 0.028 * s, 0],
      0.04,
      0.091,
      0.03,
      'clay',
      -0.96 * s,
    )
  }
  for (let n = 0; n < 8; n++) {
    const angle = ((n + 0.13 * i) * PI) / 4
    k.ball(
      rainbow[n],
      [sin(angle) * 0.091, 0.31 + cos(angle) * 0.091, 0.009],
      0.048,
      0.079,
      0.04,
      'ceramic',
      -angle,
    )
  }
  k.ball(milk, [0, 0.31, 0.039], 0.081, 0.081, 0.043)
  k.ball('#ffb416', [0, 0.31, 0.079], 0.061, 0.061, 0.027, 'ceramic')
  k.ball('#fff8a6', [-0.021, 0.334, 0.104], 0.013, 0.012, 0.006, 'lamp')
}

function coffee(k: Kit) {
  k.drum('#3882a9', [0, 0.016, 0], 0.169, 0.119, 0.049, 'ceramic')
  k.drum(milk, [0, 0.049, 0], 0.119, 0.124, 0.021)
  k.ring('#ff6a34', [0.114, 0.175, 0], 0.059, 0.017, true)
  k.drum('#fa6139', [0, 0.159, 0], 0.126, 0.092, 0.218, 'ceramic', 24)
  k.drum(milk, [0, 0.104, 0], 0.105, 0.101, 0.026)
  k.ring(milk, [0, 0.269, 0], 0.119, 0.011)
  k.drum('#602e29', [0, 0.264, 0], 0.115, 0.113, 0.012, 'ceramic', 24)
  k.ring('#f0ab69', [0, 0.271, 0], 0.076, 0.006)
  for (const s of sides) {
    const steam = Array.from(
      { length: 7 },
      (_, j) => new T.Vector3(s * 0.036 + 0.015 * sin(j * 1.09), 0.294 + j * (s < 0 ? 0.029 : 0.023), 0),
    )
    k.add(new T.TubeGeometry(new T.CatmullRomCurve3(steam), 14, 0.012, 6), milk, [0, 0, 0])
  }
}

const gemstone = new T.LatheGeometry(
  [
    [0, 0],
    [0.075, 0.062],
    [0.101, 0.285],
    [0.101, 0.311],
    [0.061, 0.381],
    [0, 0.406],
  ].map(([r, h]) => new T.Vector2(r, h)),
  7,
).toNonIndexed()
gemstone.computeVertexNormals()

function mine(k: Kit, i: number) {
  k.drum('#923255', [0, 0.018, 0], 0.134, 0.163, 0.054, 'clay', 8)
  k.drum('#fac063', [0, 0.046, 0], 0.131, 0.131, 0.017, 'ceramic', 8)
  k.add(gemstone, '#ed1641', [0, 0.038, 0], undefined, [0, 0.26 * i, 0.088], 'glass')
  for (const s of sides) {
    k.add(
      gemstone,
      s > 0 ? '#ff4660' : '#df1356',
      [s * 0.059, 0.031, 0.044],
      [0.57, s > 0 ? 0.63 : 0.49, 0.57],
      [0.21, 0.17, -s * 0.226],
      'glass',
    )
    k.add(bead, '#ffa893', [0.02 * s, 0.066, 0.101], [0.047, 0.033, 0.046], undefined, 'ceramic')
  }
}

const cap = new T.LatheGeometry(
  [
    [0, 0.254],
    [0.124, 0.254],
    [0.139, 0.263],
    [0.143, 0.277],
    ...Array.from({ length: 9 }, (_, j) => [
      0.143 * cos((j * PI) / 16),
      0.284 + 0.129 * sin((j * PI) / 16),
    ]),
  ].map(([r, h]) => new T.Vector2(r, h)),
  18,
)

function mushrooms(k: Kit, i: number) {
  for (const [x, z, size] of [
    [-0.026, -0.007, 1],
    [0.097, 0.058, 0.48],
    [-0.093, 0.088, 0.39],
  ]) {
    k.drum(milk, [x, 0.123 * size, z], 0.044 * size, 0.078 * size, 0.267 * size)
    k.add(bead, '#fff0bd', [x, 0.257 * size, z], [0.137 * size, 0.044 * size, 0.137 * size])
    k.add(cap, size === 1 ? '#e83d32' : '#ff9235', [x, 0, z], [size, size, size], undefined, 'ceramic')
    for (let n = 0; n < 7; n++) {
      const a = (n * 2 * PI) / 7 + i * 0.41
      const y = n % 2 ? 0.352 : 0.316
      const r = 0.143 * Math.sqrt(1 - ((y - 0.284) / 0.129) ** 2)
      k.add(
        bead,
        milk,
        [x + sin(a) * r * size, y * size, z + cos(a) * r * size],
        [0.025 * size, 0.024 * size, 0.022 * size],
      )
    }
    k.add(bead, milk, [x, 0.412 * size, z], [0.031 * size, 0.009 * size, 0.033 * size])
  }
}

const models = new Map<string, [number, (k: Kit, i: number) => void]>([
  ['HTML', [0.205, house]],
  ['JavaScript', [0.16, beacon]],
  ['CSS', [0.145, flower]],
  ['Java', [0.19, coffee]],
  ['Ruby', [0.17, mine]],
  ['Python', [0.18, mushrooms]],
])

export function languageToyRadius(name: string) {
  return models.get(name)?.[0]
}

export function languageToy(k: Kit, name: string, i: number): boolean {
  const entry = models.get(name)
  if (!entry) return false
  const [radius, draw] = entry
  k.block(radius)
  draw(k, i)
  return true
}
