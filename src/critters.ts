import * as T from 'three'
import { languageToy } from './languageToys'
import { Kit, type Point } from './planetKit'

const { PI, sin, cos } = Math
const tau = PI * 2
const gold = '#ffbb32',
  ink = '#281f3b',
  white = '#fffaf2',
  cream = '#fff1cf',
  blush = '#ff938e'
const sides = [-1, 1]
const zero: Point = [0, 0, 0]

function strand(k: Kit, c: string, r: number, path: Point[], finish: 'clay' | 'ceramic' | 'glass' | 'lamp' = 'clay') {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
  k.add(new T.TubeGeometry(curve, Math.max(10, path.length * 4), r, 10), c, zero, undefined, undefined, finish)
  k.ball(c, path[0], r, r, r, finish)
  k.ball(c, path[path.length - 1], r, r, r, finish)
}

function eyes(k: Kit, gap: number, y: number, z: number, r = 0.052, finish: 'glass' | 'ceramic' = 'glass') {
  for (const s of sides) {
    const x = s * gap
    k.ball(ink, [x, y, z], r, r * 1.24, r * 0.8, finish)
    k.ball(white, [x - r * 0.3, y + r * 0.38, z + r * 0.76], r * 0.3, r * 0.31, r * 0.22, 'lamp')
    k.ball('#d8ecff', [x + r * 0.26, y - r * 0.32, z + r * 0.68], r * 0.14, r * 0.14, r * 0.12, 'lamp')
  }
}

function cheeks(k: Kit, gap: number, y: number, z: number, rx = 0.056, ry = 0.031, c = blush) {
  for (const s of sides) k.ball(c, [s * gap, y, z], rx, ry, 0.022)
}

function smile(k: Kit, y: number, z: number, width = 0.056) {
  strand(k, ink, 0.014, [
    [-width, y, z],
    [0, y - width * 0.56, z + 0.007],
    [width, y, z],
  ])
}

function tinyFeet(k: Kit, gap: number, color = ink, z = 0.02) {
  for (const s of sides) {
    k.ball(color, [s * gap, 0.085, z], 0.128, 0.085, 0.152, 'ceramic')
    k.ball('#484064', [s * gap, 0.092, z + 0.09], 0.068, 0.036, 0.055, 'ceramic')
  }
}

function sparkle(k: Kit, p: Point, size = 0.042, color = '#fff7bf') {
  k.box(color, p, [size * 1.7, size * 0.38, size * 0.38], size * 0.14, 0, 'lamp')
  k.box(color, p, [size * 0.38, size * 1.7, size * 0.38], size * 0.14, 0, 'lamp')
}

function python(k: Kit) {
  const blue = '#3183db',
    light = '#53b6ff'
  // Two smooth coils taper into an alert neck with yellow throat and curled tail tip.
  k.add(new T.TorusGeometry(0.318, 0.154, 22, 48), gold, [0, 0.158, 0], [1, 1, 1], [PI / 2, 0, 0], 'ceramic')
  k.add(
    new T.TorusGeometry(0.285, 0.138, 22, 48),
    blue,
    [-0.042, 0.335, -0.036],
    [1, 1, 1],
    [1.63, -0.05, 0],
    'ceramic',
  )
  strand(
    k,
    gold,
    0.074,
    [
      [0.29, 0.19, 0],
      [0.423, 0.197, 0.035],
      [0.548, 0.305, 0.01],
      [0.538, 0.405, 0],
    ],
    'ceramic',
  )
  k.ball('#ffe57f', [0.538, 0.422, 0], 0.064, 0.064, 0.064, 'ceramic')
  strand(
    k,
    blue,
    0.169,
    [
      [-0.31, 0.357, 0.015],
      [-0.085, 0.377, 0.025],
      [0.036, 0.536, 0.028],
      [0.007, 0.695, 0.034],
    ],
    'ceramic',
  )
  for (let j = 0; j < 3; j++) {
    k.ball(j === 2 ? '#ffc33a' : '#ffe475', [0.012, 0.423 + j * 0.063, 0.114], 0.132, 0.072, 0.118)
  }
  k.ball(light, [0, 0.788, 0.078], 0.376, 0.272, 0.318, 'ceramic')
  k.ball('#ffdb59', [0, 0.686, 0.188], 0.324, 0.146, 0.262)
  for (const s of sides) {
    k.ball(blush, [s * 0.248, 0.742, 0.329], 0.056, 0.03, 0.024)
    k.ball('#99592c', [s * 0.056, 0.728, 0.434], 0.013, 0.021, 0.014)
    k.ball('#2477bb', [s * 0.145, 0.823, 0.347], 0.079, 0.093, 0.047)
    k.ball('#79d2ff', [s * 0.231, 0.94, 0.238], 0.051, 0.041, 0.044, 'ceramic')
  }
  eyes(k, 0.145, 0.835, 0.362, 0.068)
  strand(k, '#9b5933', 0.012, [
    [-0.092, 0.656, 0.438],
    [0, 0.625, 0.435],
    [0.092, 0.656, 0.438],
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
  k.ball('#b2e3ff', [-0.11, 0.986, 0.258], 0.074, 0.024, 0.024, 'lamp', 0.33)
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
      [sin(b) * 0.456, 0.132, cos(b) * 0.456],
      [0.044, 0.06, 0.022],
      [0, b, 0],
    )
  }
}

function elephant(k: Kit) {
  const lilac = '#ae9bec',
    pale = '#d7c9ff'
  k.ball(lilac, [0, 0.33, -0.112], 0.352, 0.288, 0.362, 'ceramic')
  // Curled little tail with soft tuft at the back.
  strand(k, '#947bd6', 0.034, [
    [0, 0.35, -0.44],
    [0, 0.28, -0.52],
    [0.03, 0.21, -0.55],
  ])
  k.ball('#7e63c2', [0.035, 0.19, -0.56], 0.056, 0.068, 0.052)
  for (const s of sides) {
    for (const z of [-0.182, 0.127]) {
      k.ball(lilac, [s * 0.194, 0.165, z], 0.136, 0.198, 0.148, 'ceramic')
      k.ball(pale, [s * 0.195, 0.062, z + 0.088], 0.09, 0.072, 0.066, 'ceramic')
    }
    k.ball('#947bd6', [s * 0.358, 0.672, 0.008], 0.252, 0.282, 0.148, 'ceramic', s * -0.24)
    k.ball('#f7b5d4', [s * 0.402, 0.676, 0.074], 0.172, 0.198, 0.124, 'clay', s * -0.24)
  }
  k.ball(lilac, [0, 0.654, 0.137], 0.398, 0.354, 0.358, 'ceramic')
  // Cute hair curl on top of the forehead.
  k.ball('#9a83e0', [-0.03, 0.99, 0.18], 0.062, 0.052, 0.056, 'ceramic', 0.35)
  k.ball(pale, [0.035, 0.985, 0.205], 0.044, 0.038, 0.044, 'ceramic', -0.3)
  for (const s of sides) {
    k.ball(blush, [s * 0.224, 0.558, 0.418], 0.07, 0.04, 0.024)
    k.ball(white, [s * 0.126, 0.464, 0.422], 0.047, 0.096, 0.058, 'ceramic', s * -0.35)
  }
  eyes(k, 0.168, 0.664, 0.45, 0.056)
  strand(
    k,
    lilac,
    0.094,
    [
      [0, 0.574, 0.443],
      [0, 0.476, 0.529],
      [0.047, 0.345, 0.602],
      [0.153, 0.327, 0.634],
      [0.212, 0.421, 0.645],
    ],
    'ceramic',
  )
  k.ball(pale, [0.213, 0.422, 0.645], 0.109, 0.099, 0.11, 'ceramic')
  for (const s of sides) k.ball('#59497a', [0.216 + s * 0.035, 0.478, 0.734], 0.018, 0.023, 0.013)
  k.ball('#f0e8ff', [-0.14, 0.916, 0.332], 0.072, 0.028, 0.025, 'lamp', 0.31)
}

function gopher(k: Kit) {
  const cyan = '#39bad3',
    belly = '#c6f8f2',
    tan = '#ffe0ae'
  k.ball(cyan, [0, 0.48, 0], 0.372, 0.462, 0.33, 'ceramic')
  k.ball(belly, [0, 0.368, 0.136], 0.304, 0.292, 0.244)
  // Two tiny playful tuft ears/hair curls on crown.
  k.ball('#2ba5c2', [-0.032, 0.955, 0.04], 0.048, 0.072, 0.044, 'clay', 0.36)
  k.ball('#5fd8ec', [0.028, 0.945, 0.055], 0.038, 0.056, 0.038, 'clay', -0.32)
  for (const s of sides) {
    k.ball(tan, [s * 0.203, 0.075, 0.118], 0.134, 0.082, 0.145, 'ceramic')
    k.ball('#f3c485', [s * 0.203, 0.072, 0.228], 0.068, 0.034, 0.042)
    k.ball(cyan, [s * 0.328, 0.812, 0], 0.114, 0.114, 0.105, 'ceramic')
    k.ball('#1b7198', [s * 0.336, 0.822, 0.052], 0.072)
    k.ball(tan, [s * 0.368, 0.382, 0.134], 0.082, 0.138, 0.076, 'ceramic', -0.52 * s)
  }
  k.ball(cyan, [0, 0.692, 0.028], 0.384, 0.306, 0.304, 'ceramic')
  for (const s of sides) {
    k.ball(white, [s * 0.148, 0.74, 0.284], 0.134, 0.143, 0.086, 'ceramic')
    k.box(white, [s * 0.038, 0.464, 0.352], [0.064, 0.13, 0.054], 0.014, 0, 'ceramic')
  }
  eyes(k, 0.124, 0.742, 0.358, 0.054)
  cheeks(k, 0.258, 0.595, 0.285, 0.058, 0.034)
  k.ball(tan, [0, 0.554, 0.309], 0.17, 0.092, 0.096, 'ceramic')
  k.ball(ink, [0, 0.602, 0.391], 0.074, 0.048, 0.045, 'glass')
  k.ball(white, [-0.022, 0.618, 0.425], 0.018, 0.012, 0.01, 'lamp')
}

function crab(k: Kit) {
  const shell = '#ff673f',
    accent = '#ee432e'
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      const x = 0.345 + i * 0.095,
        z = 0.172 - i * 0.162
      strand(
        k,
        accent,
        0.042,
        [
          [s * x * 0.6, 0.331, z],
          [s * x, 0.242, z],
          [s * (x + 0.04), 0.102, z],
        ],
        'ceramic',
      )
    }
    strand(
      k,
      accent,
      0.054,
      [
        [s * 0.284, 0.349, 0],
        [s * 0.548, 0.408, 0],
        [s * 0.588, 0.614, 0],
      ],
      'ceramic',
    )
    k.ball(shell, [s * 0.606, 0.64, 0], 0.172, 0.142, 0.13, 'ceramic')
    k.ball(shell, [s * 0.728, 0.744, 0], 0.09, 0.168, 0.09, 'ceramic', 0.152 * s)
    k.ball(shell, [s * 0.52, 0.748, 0], 0.076, 0.104, 0.084, 'ceramic', 0.415 * s)
    k.ball(white, [s * 0.728, 0.812, 0.082], 0.026, 0.042, 0.02, 'lamp')
  }
  k.ball(shell, [0, 0.43, 0], 0.474, 0.302, 0.306, 'ceramic')
  k.ball('#ffb977', [0, 0.273, 0.038], 0.37, 0.128, 0.242)
  // Gloss highlights across the rounded carapace.
  k.ball('#ff9c78', [-0.15, 0.635, 0.165], 0.076, 0.034, 0.032, 'ceramic', 0.42)
  k.ball('#ffc9b2', [-0.24, 0.59, 0.18], 0.034, 0.022, 0.02, 'lamp')
  for (const s of sides) {
    k.ball(shell, [s * 0.194, 0.7, 0.064], 0.126, 0.126, 0.12, 'ceramic')
    k.ball(blush, [s * 0.232, 0.422, 0.266], 0.066, 0.035, 0.022)
  }
  eyes(k, 0.197, 0.728, 0.16, 0.069)
  smile(k, 0.454, 0.315)
}

// Sculpted faceted crystal prism with beveled base & gleaming tip (used by TypeScript & C++).
const crystalLathe = new T.LatheGeometry(
  [
    [0, 0],
    [0.185, 0],
    [0.205, 0.06],
    [0.185, 0.58],
    [0.135, 0.72],
    [0, 0.92],
  ].map(([r, y]) => new T.Vector2(r, y)),
  6,
).toNonIndexed()
crystalLathe.computeVertexNormals()

function typescript(k: Kit) {
  // Ornate brass-rimmed stone pedestal so the crystal sprite stands cleanly on any terrain.
  k.drum('#27477a', [0, 0.052, 0], 0.34, 0.38, 0.104, 'ceramic', 18)
  k.ring('#ffd26a', [0, 0.106, 0], 0.325, 0.024)
  k.drum('#4cc4ff', [0, 0.118, 0], 0.295, 0.31, 0.034, 'glass', 18)

  // Main faceted sapphire crystal + two angled companion shards.
  k.add(crystalLathe, '#2486f5', [0, 0.1, 0], [1.18, 1.04, 1.12], [0, 0.32, 0], 'glass')
  k.add(crystalLathe, '#54dcff', [0.23, 0.1, -0.02], [0.72, 0.66, 0.72], [0.06, 0.7, -0.44], 'glass')
  k.add(crystalLathe, '#6b86ff', [-0.22, 0.1, -0.04], [0.64, 0.56, 0.64], [-0.08, -0.4, 0.42], 'glass')
  k.add(crystalLathe, '#99f4ff', [0.1, 0.1, 0.16], [0.42, 0.34, 0.42], [0.35, 0.2, -0.22], 'glass')

  // Luminous face medallion on the main crystal + floating sparkle stars.
  eyes(k, 0.088, 0.46, 0.224, 0.044)
  cheeks(k, 0.145, 0.4, 0.21, 0.038, 0.022, '#ff9ec7')
  smile(k, 0.405, 0.226, 0.042)
  // Crisp miniature 'TS' crest near the crown.
  k.box(white, [-0.056, 0.665, 0.195], [0.09, 0.022, 0.022], 0.008, 0, 'lamp')
  k.box(white, [-0.056, 0.625, 0.195], [0.024, 0.082, 0.022], 0.008, 0, 'lamp')
  strand(
    k,
    white,
    0.012,
    [
      [0.082, 0.668, 0.196],
      [0.038, 0.668, 0.196],
      [0.036, 0.632, 0.196],
      [0.082, 0.625, 0.196],
      [0.082, 0.59, 0.196],
      [0.034, 0.59, 0.196],
    ],
    'lamp',
  )
  sparkle(k, [-0.22, 0.84, 0.12], 0.042, '#c8fbff')
  sparkle(k, [0.27, 0.72, 0.14], 0.032, '#fff7bf')
}

function cpp(k: Kit) {
  // Twin crystal sprites sharing a sculpted icy-navy base with glowing '+' runes.
  k.drum('#2d4375', [0, 0.052, 0], 0.37, 0.41, 0.104, 'ceramic', 18)
  k.ring('#82e6ff', [0, 0.104, 0], 0.355, 0.022)
  // Left royal-blue crystal & right aqua crystal leaning playfully outward.
  k.add(crystalLathe, '#2475ea', [-0.155, 0.09, 0], [0.95, 0.96, 0.95], [0, 0.25, 0.16], 'glass')
  k.add(crystalLathe, '#3cd4fa', [0.165, 0.09, 0.01], [0.95, 0.94, 0.95], [0, -0.25, -0.16], 'glass')
  k.add(crystalLathe, '#a8f8ff', [0, 0.09, -0.14], [0.55, 0.46, 0.55], [-0.3, 0, 0], 'glass')

  // Glowing '+' emblems framed on each twin crystal.
  for (const [s, x] of [
    [-1, -0.225],
    [1, 0.235],
  ] as const) {
    k.box('#18489c', [x, 0.585, 0.175], [0.165, 0.054, 0.032], 0.018, s * 0.16)
    k.box('#18489c', [x, 0.585, 0.175], [0.054, 0.165, 0.032], 0.018, s * 0.16)
    k.box(white, [x, 0.585, 0.194], [0.146, 0.04, 0.028], 0.014, s * 0.16, 'lamp')
    k.box(white, [x, 0.585, 0.194], [0.04, 0.146, 0.028], 0.014, s * 0.16, 'lamp')
  }
  // Cute twin faces lower on the crystals.
  eyes(k, 0.195, 0.365, 0.2, 0.038)
  cheeks(k, 0.265, 0.315, 0.185, 0.034, 0.02, '#ff9ec7')
  smile(k, 0.315, 0.205, 0.046)
  sparkle(k, [0, 0.93, 0.06], 0.044, '#d0fcff')
}

function ruby(k: Kit) {
  // Golden royal crown mount holding a gleaming multi-faceted ruby sprite.
  k.drum('#e8992a', [0, 0.056, 0], 0.275, 0.325, 0.112, 'ceramic', 16)
  k.ring('#ffd86b', [0, 0.114, 0], 0.268, 0.028)
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6
    k.ball('#ffcf54', [sin(a) * 0.27, 0.165, cos(a) * 0.27], 0.038, 0.062, 0.038, 'ceramic')
  }
  const colors = ['#f20e43', '#c21044', '#ff6b7c', '#ff2154']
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
    const a = point(j, 0.57, 0.47),
      b = point(j + 1, 0.57, 0.47)
    const x = point(j, 0.87, 0.27, 0.5),
      y = point(j + 1, 0.87, 0.27, 0.5)
    facet(colors[j % 2], [0, 0.11, 0], b, a)
    facet(colors[(j % 2) + 2], a, b, x)
    facet(colors[(j + 1) % 3], x, b, y)
    facet(colors[2], x, y, [0, 0.87, 0])
  }
  // Friendly gem-sprite expression on the front upper facet.
  eyes(k, 0.115, 0.59, 0.41, 0.044)
  cheeks(k, 0.195, 0.535, 0.39, 0.044, 0.024, '#ffacc0')
  smile(k, 0.535, 0.422, 0.044)
  sparkle(k, [0.24, 0.88, 0.2], 0.048, '#fff4cc')
  sparkle(k, [-0.28, 0.78, 0.18], 0.032, '#ffd8e4')
}

function kotlin(k: Kit) {
  // Distinct Kotlin geometric tricolor prism sprite (violet + magenta + warm amber) with floating orbit ring.
  k.drum('#3e3168', [0, 0.048, 0], 0.28, 0.33, 0.096, 'ceramic', 16)
  k.ring('#b89aff', [0, 0.098, 0], 0.275, 0.022)
  // Layered beveled prism slabs echoing the Kotlin banner mark.
  k.box('#7f52ff', [-0.02, 0.48, 0], [0.54, 0.56, 0.34], 0.075, 0, 'ceramic')
  k.box('#e64598', [0.05, 0.59, 0.04], [0.46, 0.36, 0.32], 0.065, -0.35, 'glass')
  k.box('#ff9638', [0.1, 0.72, 0.07], [0.34, 0.24, 0.28], 0.055, -0.72, 'ceramic')
  // Orbiting satin halo ring around the prism.
  k.add(new T.TorusGeometry(0.41, 0.024, 10, 40), '#ffd88a', [0, 0.46, 0], [1, 1, 1], [1.18, 0.38, 0.22], 'ceramic')
  // Cute face on the front violet-pink facet.
  eyes(k, 0.118, 0.44, 0.202, 0.046)
  cheeks(k, 0.198, 0.385, 0.195, 0.044, 0.024, '#ffa6cc')
  smile(k, 0.388, 0.205, 0.046)
  sparkle(k, [-0.28, 0.78, 0.14], 0.042, '#ffe8a3')
  sparkle(k, [0.31, 0.32, 0.18], 0.032, '#e3ccff')
}

function block(k: Kit, kind: 'JavaScript' | 'C' | 'C#') {
  const color = kind === 'JavaScript' ? '#ffca2d' : kind === 'C#' ? '#9462f5' : '#5882ab'
  tinyFeet(k, 0.215, kind === 'C' ? '#2c3d59' : ink)

  if (kind === 'C') {
    // Precision ceramic IC chip sprite with metallic lid, chamfered rim & 6 gold IC pins.
    k.box('#334e6f', [0, 0.51, 0], [0.78, 0.76, 0.58], 0.11, 0, 'ceramic')
    k.box(color, [0, 0.525, 0.025], [0.68, 0.66, 0.56], 0.095, 0, 'ceramic')
    k.box('#8db8dd', [0, 0.895, 0], [0.46, 0.045, 0.36], 0.02, 0, 'ceramic')
    for (const s of sides) {
      for (let j = 0; j < 3; j++) {
        k.box('#ffbf36', [s * 0.46, 0.29 + 0.215 * j, 0], [0.2, 0.068, 0.14], 0.02, 0, 'ceramic')
        k.box('#ffe894', [s * 0.535, 0.29 + 0.215 * j, 0.045], [0.055, 0.044, 0.04], 0.012, 0, 'lamp')
      }
      // Subtle side corner screws.
      k.ball('#c4def5', [s * 0.26, 0.78, 0.305], 0.024, 0.024, 0.016, 'ceramic')
    }
    const arc = Array.from({ length: 15 }, (_, i): Point => {
      const a = 0.72 + ((tau - 1.44) * i) / 14
      return [0.098 * cos(a), 0.705 + 0.098 * sin(a), 0.312]
    })
    strand(k, white, 0.024, arc, 'lamp')
    eyes(k, 0.165, 0.455, 0.31, 0.054)
    cheeks(k, 0.248, 0.395, 0.3, 0.048, 0.026)
    smile(k, 0.395, 0.312)
    return
  }

  for (const s of sides) {
    k.ball(color, [s * 0.425, 0.41, 0.02], 0.105, 0.135, 0.108, 'ceramic', s * -0.18)
  }
  k.box(color, [0, 0.52, 0], [0.82, 0.78, 0.64], 0.135, 0, 'ceramic')
  eyes(k, 0.168, 0.455, 0.326, 0.056)
  cheeks(k, 0.265, 0.395, 0.318, 0.054, 0.03)
  smile(k, 0.398, 0.324)

  if (kind === 'JavaScript') {
    // Glowing forehead lightning bolt + energetic lightning antenna on top.
    const bolt = new T.Shape()
    bolt.moveTo(0.062, 0.855)
    bolt.lineTo(-0.098, 0.695)
    bolt.lineTo(-0.012, 0.695)
    bolt.lineTo(-0.036, 0.562)
    bolt.lineTo(0.108, 0.73)
    bolt.lineTo(0.03, 0.73)
    bolt.closePath()
    k.add(
      new T.ExtrudeGeometry(bolt, {
        depth: 0.02,
        bevelSize: 0.012,
        bevelThickness: 0.01,
        bevelSegments: 2,
      }),
      white,
      [0, 0, 0.322],
      undefined,
      undefined,
      'lamp',
    )
    // Cute bouncy spark ahoge on top of the cube.
    strand(
      k,
      '#ff981f',
      0.026,
      [
        [0, 0.89, 0],
        [-0.045, 0.99, 0.02],
        [0.045, 1.02, 0.02],
        [0.01, 1.11, 0.02],
      ],
      'ceramic',
    )
    sparkle(k, [0.01, 1.13, 0.02], 0.042, '#fff9bd')
  } else {
    // C#: Wizard hat + glowing '#' rune + magical sparkles.
    k.drum('#5b32a8', [0, 0.92, -0.02], 0.42, 0.46, 0.055, 'ceramic', 22)
    k.add(new T.ConeGeometry(0.28, 0.44, 22), '#6c3cc9', [0, 1.14, -0.04], [1, 1, 1], [-0.14, 0, 0.12], 'ceramic')
    k.ring('#ffd257', [0, 0.955, -0.02], 0.275, 0.028)
    k.ball('#ffe784', [-0.045, 1.35, -0.075], 0.055, 0.055, 0.055, 'lamp')
    for (const s of sides) {
      k.box(white, [s * 0.052, 0.715, 0.326], [0.03, 0.205, 0.022], 0.01, -0.22, 'lamp')
      k.box(white, [0, 0.715 + s * 0.046, 0.327], [0.205, 0.03, 0.022], 0.01, 0, 'lamp')
    }
    sparkle(k, [0.34, 1.06, 0.1], 0.04, '#ffe9a0')
  }
}

function mug(k: Kit) {
  // Ceramic saucer base + warm terracotta mug + heart latte art + fluffy cloud steam.
  k.drum('#fff5e0', [0, 0.036, 0], 0.45, 0.33, 0.072, 'ceramic', 28)
  k.ring('#ffaa62', [0, 0.074, 0], 0.435, 0.016)
  k.ring('#ff7440', [0.348, 0.385, 0], 0.175, 0.048, true)
  k.drum('#ff8358', [0, 0.365, 0], 0.362, 0.295, 0.54, 'ceramic', 28)
  k.ring(white, [0, 0.628, 0], 0.354, 0.03)
  k.ring('#ffd38c', [0, 0.165, 0], 0.312, 0.016)
  k.drum('#5b2c22', [0, 0.635, 0], 0.338, 0.334, 0.014, 'ceramic', 24)
  // Creamy latte art heart floating on the coffee surface.
  for (const s of sides) k.ball('#fff4de', [s * 0.072, 0.646, -0.02], 0.078, 0.014, 0.078)
  k.ball('#fff4de', [0, 0.646, 0.06], 0.088, 0.014, 0.078)
  // Soft puffy rising steam clouds instead of stiff noodles.
  for (const [x, y, z, r] of [
    [-0.09, 0.76, 0, 0.056],
    [-0.04, 0.85, 0.02, 0.072],
    [-0.1, 0.96, 0, 0.064],
    [0.09, 0.79, -0.02, 0.052],
    [0.13, 0.9, 0, 0.068],
    [0.07, 1.0, 0.01, 0.052],
  ]) {
    k.ball('#fff6e5', [x, y, z], r, r * 0.84, r * 0.88, 'clay')
  }
  eyes(k, 0.146, 0.402, 0.312, 0.052)
  cheeks(k, 0.236, 0.345, 0.295, 0.052, 0.028, '#ffb19e')
  smile(k, 0.338, 0.342)
}

function flower(k: Kit) {
  // Cozy cream terracotta pot grounding a vibrant rainbow daisy sprite.
  k.drum('#e58654', [0, 0.13, 0], 0.245, 0.185, 0.26, 'ceramic', 20)
  k.drum('#f8a86b', [0, 0.255, 0], 0.275, 0.26, 0.075, 'ceramic', 20)
  k.ring('#fff0c9', [0, 0.292, 0], 0.262, 0.016)
  k.drum('#6b4232', [0, 0.285, 0], 0.23, 0.23, 0.02)
  strand(k, '#36a669', 0.042, [
    [0, 0.27, 0],
    [0.018, 0.48, 0],
    [0, 0.69, 0],
  ])
  for (const s of sides) k.ball('#67d478', [s * 0.148, 0.41, 0.02], 0.162, 0.068, 0.052, 'ceramic', s * 0.58)
  const colors = ['#ff5975', '#ff982b', '#ffd538', '#5fe06d', '#42ddd4', '#4e8cff', '#bd68ef']
  colors.forEach((c, i) => {
    const a = (i * tau) / colors.length
    k.ball(c, [sin(a) * 0.248, 0.72 + cos(a) * 0.248, 0], 0.138, 0.185, 0.098, 'ceramic', -a)
  })
  k.ball('#ffcf38', [0, 0.72, 0.066], 0.222, 0.222, 0.125, 'ceramic')
  eyes(k, 0.092, 0.746, 0.182, 0.04)
  cheeks(k, 0.148, 0.695, 0.168, 0.036, 0.022)
  smile(k, 0.688, 0.188, 0.046)
}

function telescope(k: Kit) {
  // Astro observatory telescope sprite with brass collars, smiling barrel, star finder & tripod pads.
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 + 0.49
    const fx = sin(a) * 0.34,
      fz = cos(a) * 0.34
    strand(
      k,
      '#b86939',
      0.034,
      [
        [0, 0.54, 0],
        [fx, 0.05, fz],
      ],
      'ceramic',
    )
    k.ball('#36476f', [fx, 0.045, fz], 0.058, 0.045, 0.058, 'ceramic')
  }
  k.drum('#36476f', [0, 0.54, 0], 0.115, 0.125, 0.095, 'ceramic', 18)
  k.ring(gold, [0, 0.585, 0], 0.105, 0.018)

  const axis = new T.Vector3(0.68, 0.62, 0.26).normalize()
  const qScope = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis)
  const origin = new T.Vector3(0.02, 0.72, 0)
  const seg = (offset: number, top: number, bottom: number, len: number, c: string, finish: 'ceramic' | 'glass' = 'ceramic') => {
    const geo = new T.CylinderGeometry(top, bottom, len, 28).applyQuaternion(qScope)
    const p = origin.clone().addScaledVector(axis, offset)
    k.add(geo, c, [p.x, p.y, p.z], undefined, undefined, finish)
  }
  seg(0, 0.205, 0.125, 0.74, '#ff9243')
  seg(0.04, 0.184, 0.172, 0.08, cream)
  seg(0.35, 0.226, 0.222, 0.1, gold)
  seg(0.4, 0.182, 0.182, 0.032, '#2c5bc4', 'glass')
  seg(-0.37, 0.132, 0.132, 0.125, ink)
  const glint = origin.clone().addScaledVector(axis, 0.425)
  k.ball('#8beeff', [glint.x - 0.05, glint.y + 0.05, glint.z + 0.06], 0.052, 0.032, 0.028, 'lamp', 0.45)
  // Mini finder scope perched cleanly parallel to the main barrel.
  const finderGeo = new T.CylinderGeometry(0.048, 0.04, 0.26, 16).applyQuaternion(qScope)
  k.add(finderGeo, '#486094', [-0.04, 0.945, -0.02], undefined, undefined, 'ceramic')
  k.ball('#ffda6b', [0.055, 1.025, 0.015], 0.048, 0.048, 0.048, 'ceramic')
  eyes(k, 0.085, 0.74, 0.192, 0.038)
  cheeks(k, 0.148, 0.695, 0.176, 0.032, 0.02)
  smile(k, 0.695, 0.194, 0.038)
  sparkle(k, [glint.x + 0.12, glint.y + 0.16, glint.z + 0.08], 0.044, '#fff6b8')
}

function house(k: Kit) {
  languageToy(k, 'HTML', 1)
  // Only the resident has a face. The scenery uses the same house without it.
  eyes(k, 0.093, 0.1, 0.134, 0.02, 'ceramic')
  for (const s of sides) k.ball(blush, [s * 0.103, 0.065, 0.133], 0.019, 0.008, 0.005)
  strand(k, white, 0.005, [
    [-0.019, 0.107, 0.14],
    [0, 0.095, 0.141],
    [0.019, 0.107, 0.14],
  ])
  k.ball('#fff7ec', [0.084, 0.44, -0.045], 0.028, 0.025, 0.026)
  k.ball('#fffbf2', [0.118, 0.49, -0.045], 0.038, 0.032, 0.035)
  k.ball('#fffbf2', [0.16, 0.515, -0.045], 0.024, 0.021, 0.022)
}

function shell(k: Kit) {
  // Mint-teal fluted pearl clam sprite with golden hinge base & smiling glossy pearl.
  k.drum('#3e9c7b', [0, 0.075, 0.04], 0.29, 0.34, 0.15, 'ceramic', 20)
  k.ball('#52b890', [0, 0.145, 0.04], 0.32, 0.095, 0.24, 'ceramic')
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.345
    k.ball(
      i % 2 ? '#5fdca6' : '#85f7ca',
      [sin(a) * 0.34, 0.22 + cos(a) * 0.36, -0.06 - Math.abs(i) * 0.015],
      0.118,
      0.38,
      0.145,
      'ceramic',
      -a,
    )
  }
  // Golden shell clasp + adorable smiling pearl nestled in the shell.
  k.ring('#ffcf6b', [0, 0.17, 0.07], 0.195, 0.022)
  k.ball('#fff8f4', [0, 0.345, 0.115], 0.215, 0.205, 0.205, 'glass')
  k.ball(white, [-0.075, 0.445, 0.28], 0.034, 0.026, 0.022, 'lamp')
  eyes(k, 0.076, 0.365, 0.305, 0.034)
  cheeks(k, 0.132, 0.32, 0.285, 0.032, 0.019)
  smile(k, 0.315, 0.31, 0.036)
}

function conch(k: Kit) {
  // Distinct PowerShell sky-blue spiral conch sprite with cream ribs, golden lip & terminal spark!
  const tiers: [y: number, r: number, x: number, c: string][] = [
    [0.14, 0.31, 0, '#3689d9'],
    [0.34, 0.275, -0.02, '#4ba8f2'],
    [0.52, 0.215, -0.035, '#6cc4ff'],
    [0.68, 0.145, -0.04, '#92daff'],
    [0.81, 0.085, -0.035, '#bcebff'],
  ]
  for (const [y, r, x, c] of tiers) {
    k.ball(c, [x, y, 0], r * 1.12, r * 0.62, r * 0.98, 'ceramic', 0.14)
    k.ring('#e6f7ff', [x, y - r * 0.26, 0], r * 0.92, 0.022)
  }
  // Spiral apex tip.
  k.add(new T.ConeGeometry(0.082, 0.16, 16), '#daf5ff', [-0.03, 0.92, 0], [1, 1, 1], [0, 0, 0.18], 'ceramic')
  // Flared ivory-peach conch aperture on the right side + cute face.
  k.ball('#ffefd6', [0.22, 0.28, 0.13], 0.175, 0.235, 0.145, 'ceramic', -0.26)
  k.ball('#2c6bb3', [0.235, 0.28, 0.21], 0.115, 0.175, 0.08, 'glass', -0.26)
  // Tiny luminous '>' prompt mark on the shell rim.
  k.box('#b8f6ff', [0.235, 0.31, 0.285], [0.075, 0.022, 0.02], 0.008, -0.58, 'lamp')
  k.box('#b8f6ff', [0.235, 0.255, 0.285], [0.075, 0.022, 0.02], 0.008, 0.58, 'lamp')
  eyes(k, 0.115, 0.36, 0.288, 0.044)
  cheeks(k, 0.192, 0.3, 0.268, 0.042, 0.024)
  smile(k, 0.3, 0.295, 0.042)
}

function gear(k: Kit) {
  // Godot-inspired cheerful mechanical gear sprite with chamfered teeth, face hub, antennae & little boots.
  tinyFeet(k, 0.175, '#2b4a6e', 0.01)
  k.ring('#4598c9', [0, 0.5, 0], 0.285, 0.122, true)
  k.ring('#8fe0f5', [0, 0.5, 0.078], 0.24, 0.036, true)
  for (let j = 0; j < 8; j++) {
    const a = (j * tau) / 8 + PI / 8
    k.box('#3e88bd', [sin(a) * 0.4, 0.5 + cos(a) * 0.4, 0], [0.16, 0.17, 0.175], 0.032, -a, 'ceramic')
    k.ball('#9be7fa', [sin(a) * 0.41, 0.5 + cos(a) * 0.41, 0.09], 0.022, 0.022, 0.014, 'ceramic')
  }
  // Rounded smiling core nestled inside the front-facing gear ring.
  k.ball('#f5fbff', [0, 0.5, 0], 0.23, 0.23, 0.145, 'ceramic')
  eyes(k, 0.088, 0.525, 0.145, 0.042)
  cheeks(k, 0.148, 0.468, 0.128, 0.036, 0.022, '#ff9aa8')
  smile(k, 0.468, 0.15, 0.044)
}

function moon(k: Kit) {
  // Smooth high-curve lavender crescent sprite nestled on a fluffy cloud cushion with a smiling golden star.
  // Cloud base so the moon rests softly instead of balancing on a sharp point.
  for (const [x, y, z, rx, ry] of [
    [-0.22, 0.12, 0.02, 0.16, 0.12],
    [0, 0.14, 0.03, 0.22, 0.14],
    [0.21, 0.12, 0.02, 0.15, 0.11],
    [-0.08, 0.18, -0.02, 0.14, 0.11],
  ]) {
    k.ball('#f4f2ff', [x, y, z], rx, ry, 0.14, 'clay')
  }
  // Smooth crescent built with high curveSegments for silky rounded silhouette.
  const shape = new T.Shape()
  shape.moveTo(0.16, 0.97)
  shape.bezierCurveTo(-0.62, 1.05, -0.58, 0.02, 0.24, 0.22)
  shape.bezierCurveTo(-0.14, 0.3, -0.22, 0.78, 0.16, 0.97)
  k.add(
    new T.ExtrudeGeometry(shape, {
      depth: 0.13,
      curveSegments: 32,
      bevelThickness: 0.075,
      bevelSize: 0.055,
      bevelSegments: 8,
    }),
    '#8f86ff',
    [0.04, 0, -0.065],
    undefined,
    undefined,
    'ceramic',
  )
  // Cute smiling face centered neatly on the plump crescent cheek.
  for (const s of sides) {
    const ex = -0.185 + s * 0.068
    k.ball(ink, [ex, 0.615, 0.138], 0.034, 0.042, 0.026, 'glass')
    k.ball(white, [ex - 0.01, 0.63, 0.16], 0.011, 0.011, 0.009, 'lamp')
  }
  k.ball(blush, [-0.28, 0.555, 0.128], 0.036, 0.022, 0.018)
  k.ball(blush, [-0.095, 0.555, 0.132], 0.036, 0.022, 0.018)
  strand(k, ink, 0.012, [
    [-0.22, 0.555, 0.142],
    [-0.185, 0.534, 0.146],
    [-0.15, 0.555, 0.142],
  ])
  // Glowing golden companion moon-star nestled inside the crescent curve.
  k.ball('#ffcb42', [0.22, 0.59, 0.02], 0.112, 0.112, 0.112, 'ceramic')
  k.ball('#fff8cc', [0.18, 0.635, 0.115], 0.032, 0.024, 0.02, 'lamp')
  sparkle(k, [0.33, 0.77, 0.08], 0.038, '#fff7bd')
  k.ball('#fffbe8', [0.11, 0.42, 0.05], 0.045, 0.045, 0.045, 'lamp')
}

function swift(k: Kit) {
  // Sleek, dynamic Swift toy bird with layered feathered wings, forked swallow tail & crest.
  k.ball('#ff7045', [0, 0.44, 0], 0.31, 0.37, 0.295, 'ceramic')
  k.ball('#fff1e4', [0, 0.375, 0.145], 0.235, 0.228, 0.182)
  // Head + jaunty crest feathers.
  k.ball('#ff7e4e', [0, 0.715, 0.058], 0.295, 0.265, 0.27, 'ceramic')
  k.ball('#f0453e', [-0.03, 0.96, 0.02], 0.062, 0.11, 0.062, 'ceramic', 0.45)
  k.ball('#ff9c54', [0.038, 0.935, 0.045], 0.048, 0.088, 0.05, 'ceramic', -0.22)
  // Layered swept wings (inner bright coral + outer crimson feather tips).
  for (const s of sides) {
    k.ball('#f5473e', [s * 0.355, 0.54, -0.02], 0.135, 0.36, 0.12, 'ceramic', s * -0.78)
    k.ball('#ff9552', [s * 0.295, 0.47, 0.045], 0.095, 0.24, 0.09, 'ceramic', s * -0.64)
    k.ball('#ffbf38', [s * 0.145, 0.072, 0.055], 0.105, 0.062, 0.142, 'ceramic')
    // Forked swallow tail feathers at the back.
    k.ball('#e33d3c', [s * 0.115, 0.38, -0.32], 0.068, 0.22, 0.085, 'ceramic', s * -0.36)
  }
  // Crisp sculpted yellow beak + shiny eyes + rosy cheeks.
  k.ball('#ffbe28', [0, 0.635, 0.338], 0.082, 0.052, 0.088, 'ceramic')
  k.ball('#ffdf78', [-0.022, 0.656, 0.382], 0.026, 0.012, 0.018, 'lamp')
  eyes(k, 0.118, 0.742, 0.308, 0.046)
  cheeks(k, 0.192, 0.672, 0.272, 0.048, 0.026, '#ff9aa2')
}

function star(k: Kit) {
  // Chubby golden starlight sprite with cute little shoes, blush and crown sparkle.
  tinyFeet(k, 0.155, '#473c66', 0.02)
  const shape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i * PI) / 5,
      r = i % 2 ? 0.245 : 0.44
    const x = sin(a) * r,
      y = 0.54 + cos(a) * r
    if (!i) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  k.add(
    new T.ExtrudeGeometry(shape, {
      depth: 0.13,
      bevelThickness: 0.088,
      bevelSize: 0.068,
      bevelSegments: 6,
    }),
    '#ffcc42',
    [0, 0, -0.065],
    undefined,
    undefined,
    'ceramic',
  )
  eyes(k, 0.138, 0.562, 0.172, 0.048)
  cheeks(k, 0.222, 0.506, 0.156, 0.048, 0.028)
  smile(k, 0.5, 0.168)
  k.ball('#fff8cc', [-0.075, 0.78, 0.145], 0.042, 0.026, 0.02, 'lamp', 0.35)
}

const models = new Map<string, (k: Kit) => void>([
  ['Python', python],
  ['PHP', elephant],
  ['Ruby', ruby],
  ['Go', gopher],
  ['Rust', crab],
  ['JavaScript', (k) => block(k, 'JavaScript')],
  ['TypeScript', typescript],
  ['C', (k) => block(k, 'C')],
  ['C#', (k) => block(k, 'C#')],
  ['C++', cpp],
  ['Java', mug],
  ['CSS', flower],
  ['HTML', house],
  ['Shell', shell],
  ['PowerShell', conch],
  ['Astro', telescope],
  ['Swift', swift],
  ['GDScript', gear],
  ['Lua', moon],
  ['Kotlin', kotlin],
])

// Measured horizontal bounding radii (normalized height = 1) so placement and
// collision avoidance match each silhouette instead of a single narrow guess.
const radii: Record<string, [full: number, foot: number]> = {
  Python: [0.61, 0.58],
  JavaScript: [0.47, 0.42],
  TypeScript: [0.48, 0.38],
  Java: [0.56, 0.49],
  PHP: [0.75, 0.62],
  Ruby: [0.53, 0.37],
  Go: [0.49, 0.37],
  'C++': [0.45, 0.44],
  C: [0.63, 0.49],
  'C#': [0.39, 0.37],
  HTML: [0.42, 0.36],
  CSS: [0.38, 0.25],
  Astro: [0.44, 0.36],
  Swift: [0.61, 0.4],
  Rust: [0.98, 0.76],
  Shell: [0.68, 0.41],
  PowerShell: [0.42, 0.38],
  GDScript: [0.5, 0.33],
  Kotlin: [0.5, 0.38],
  Lua: [0.42, 0.38],
}

export function critterRadius(language: string) {
  return radii[language]?.[0] ?? 0.49
}

export function critterFootRadius(language: string) {
  return radii[language]?.[1] ?? 0.32
}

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
