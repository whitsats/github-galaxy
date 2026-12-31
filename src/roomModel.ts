import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { observatory } from './observatory'
import { stops, type Stop } from './room'
import { createCritter } from './critters'
import {
  brass,
  collapseStatic,
  egg,
  joint,
  line,
  matte,
  part,
  satin,
  shine,
  starShape,
  type XYZ,
} from './mascotGeometry'

const navy = '#213356',
  indigo = '#35568a',
  ink = '#101d3d'
const gold = '#ffc05c',
  cream = '#fff0ca',
  mint = '#73fff0',
  lamp = '#fff3b9'
const { PI, sin, cos } = Math

function box(
  g: T.Group,
  color: string,
  p: XYZ,
  size: XYZ,
  bevel = 0,
  mat: T.Material = color === gold ? brass : satin,
) {
  const shape = bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new T.BoxGeometry(...size)
  return part(g, shape, color, p, mat)
}

function ring(g: T.Group, color: string, p: XYZ, r: number, tube: number, mat: T.Material = brass) {
  return part(g, new T.TorusGeometry(r, tube, 7, r < 0.5 ? 36 : 68), color, p, mat)
}

function disc(g: T.Group, color: string, p: XYZ, r: number, mat: T.Material = shine) {
  return part(g, new T.CircleGeometry(r, r < 0.06 ? 10 : 56), color, p, mat)
}

function spark(g: T.Group, color: string, p: XYZ, r: number, points = 4) {
  return part(g, new T.ShapeGeometry(starShape(r, points, points === 5 ? 0.5 : 0.34)), color, p, shine)
}

// A woven compass mat in the cabin and a navigation dial in the archive.
// All the inlay layers stay below the astronaut's contact shadow.
function floor(g: T.Group, archive: boolean) {
  const light = archive ? mint : lamp
  box(g, navy, [0, -0.24, 0], [8.14, 0.36, 5.13], 0.16)
  box(g, archive ? indigo : gold, [0, -0.15, 0], [8.23, 0.14, 5.19], 0.07)
  box(g, archive ? ink : '#804327', [0, -0.08, 0], [8.2, 0.15, 5.2], 0.07, matte)
  const boards = archive ? ['#385786', '#405f8e', '#355683'] : ['#dd9559', '#efaa62', '#e7a15e']
  for (let i = 0; i < 12; i++) {
    const z = (i - 5.5) * 0.42
    const seam = archive ? 0 : [-1.5, 1.1, -0.3, 1.9][i % 4]
    for (const s of [-1, 1]) {
      box(
        g,
        boards[(i + s + 1) % 3],
        [(seam + s * 4) / 2, -0.025, z],
        [3.988 - s * seam, 0.05, 0.41],
        0,
        matte,
      )
    }
  }
  for (const s of [-1, 1]) {
    box(g, navy, [s * 3.96, 0.026, 0], [0.27, 0.22, 5.16], 0.085)
    box(g, archive ? indigo : gold, [s * 3.95, 0.14, 0], [0.2, 0.046, 5.03], 0.022)
    for (let i = -2; i <= 2; i++) {
      box(g, light, [s * 3.95, 0.168, i], [0.065, 0.014, 0.65], 0, shine)
      box(g, i ? light : mint, [s * (2.1 + 0.63 * i), -0.083, 2.601], [0.39, 0.045, 0.014], 0, shine)
    }
  }
  // Batch the seven planar layers separately from the shadow-casting floor.
  // Their world heights are 0.002 ... 0.014, below ContactShadows at 0.019.
  const layer = 0.002
  const rug = new T.Group()
  rug.name = 'compass-rug'
  rug.position.set(0, layer, 0.54)
  rug.rotation.x = -PI / 2
  const edge = archive ? '#3e9ea9' : '#edb566'
  const face = archive ? '#203c62' : '#265572'
  disc(rug, ink, [0, 0, 0], 1, matte).scale.set(2.7, 1.52, 1)
  disc(rug, edge, [0, 0, layer], 1, matte).scale.set(2.65, 1.47, 1)
  disc(rug, face, [0, 0, layer * 2], 1, matte).scale.set(2.57, 1.4, 1)
  for (const r of [0.83, 1, 1.26]) {
    part(rug, new T.RingGeometry(r - 0.018, r, 80), edge, [0, 0, layer * 3], matte).scale.x =
      r > 1 ? 1.9 : 1
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8
    const star = i % 4 === 0
    spark(rug, star ? light : edge, [1.09 * sin(a), 1.09 * cos(a), layer * 4], star ? 0.12 : 0.056)
    if (i % 8 !== 0) disc(rug, edge, [2.29 * sin(a), 1.19 * cos(a), layer * 4], 0.025)
  }
  for (const s of [-1, 1]) {
    spark(rug, edge, [s * 1.84, 0.1, layer * 4], 0.17)
    spark(rug, light, [s * 1.55, -0.24, layer * 4], 0.08)
  }
  spark(rug, edge, [0, 0, layer * 4], 0.75, 8)
  spark(rug, light, [0, 0, layer * 5], 0.68)
  disc(rug, face, [0, 0, layer * 6], 0.111)
  collapseStatic(rug)
  for (const patch of rug.children) {
    patch.castShadow = false
    patch.receiveShadow = true
  }
  return rug
}

function planet(g: T.Group, p: XYZ, r: number, color: string, band: string) {
  const world = joint(g, ...p)
  world.rotation.z = 0.31
  egg(world, color, [0, 0, 0], [r, r, r], satin)
  ring(world, band, [0, 0, 0], r * 1.49, r * 0.103).rotation.x = PI / 2
  ring(world, cream, [0, 0, 0], r * 1.75, r * 0.032, shine).rotation.x = PI / 2
  egg(world, '#ffffff', [-0.29 * r, 0.68 * r, 0.65 * r], [r * 0.21, r * 0.098, r * 0.08], shine, 0.34)
}

function wall(g: T.Group, archive: boolean) {
  const panel = archive ? '#284577' : '#c37541'
  const trim = archive ? '#3a91b6' : gold
  const light = archive ? mint : lamp
  box(g, navy, [0, 1.58, -2.59], [8.19, 3.32, 0.28], 0.14)
  for (let i = -4; i <= 4; i++) {
    box(g, panel, [i * 0.874, 1.57, -2.45], [0.858, 3, 0.13], 0.035, matte)
  }
  box(g, navy, [0, 3.114, -2.48], [8.31, 0.26, 0.49], 0.118)
  box(g, trim, [0, 3.12, -2.22], [7.95, 0.059, 0.047], 0.022)
  box(g, navy, [0, 0.405, -2.4], [8.09, 0.8, 0.33], 0.075)
  box(g, trim, [0, 0.826, -2.34], [8.08, 0.095, 0.38], 0.044)
  observatory(g, archive)
  box(g, navy, [0, 0.897, -2.23], [3.37, 0.096, 0.28], 0.045)
  box(g, trim, [0, 0.93, -2.102], [3.26, 0.035, 0.03], 0.014)
  for (const s of [-1, 1]) {
    for (const y of [1.45, 2.46]) {
      box(g, navy, [s * 1.79, y, -2.211], [0.16, 0.26, 0.11], 0.032)
      box(g, trim, [s * 1.79, y, -2.15], [0.071, 0.178, 0.034], 0.013)
    }
    const post = joint(g, s * 3.87, 0, -2.22)
    box(post, navy, [0, 1.53, 0], [0.47, 3.2, 0.52], 0.12)
    for (const y of [0.24, 1.58, 2.86]) box(post, trim, [0, y, 0], [0.52, 0.12, 0.59], 0.055)
    box(post, light, [0, 2.23, 0.244], [0.17, 1.07, 0.103], 0.05, shine)
    for (let i = 0; i < 3; i++) box(post, indigo, [0, 0.69 + i * 0.18, 0.26], [0.245, 0.082, 0.06], 0.03)
  }
}

// A cutaway with deep returns, a library alcove and curved front steps.
// The wall on the camera side stays low so the player remains visible.
function alcoves(g: T.Group, archive: boolean) {
  const edge = archive ? '#62a8c1' : gold
  const panel = archive ? '#304e74' : '#9a502f'
  const light = archive ? mint : lamp
  const shelf = archive ? '#27456e' : '#62322d'
  for (const s of [-1, 1]) {
    const bay = joint(g, s * 3.98, 0, -2.27)
    bay.rotation.y = (-s * Math.PI) / 2
    const length = s < 0 ? 2.72 : 1.06
    const high = s < 0 ? 2.94 : 2.33
    const mid = (s * length) / 2
    box(bay, navy, [mid, high / 2, 0], [length + 0.15, high, 0.32], 0.085)
    box(bay, panel, [mid, high / 2, 0.166], [length - 0.1, high - 0.18, 0.075], 0.032)
    box(bay, ink, [mid, high, 0], [length + 0.36, 0.19, 0.44], 0.08)
    box(bay, edge, [mid, high + 0.095, 0], [length + 0.18, 0.055, 0.32], 0.024)
    box(bay, light, [mid, high - 0.16, 0.225], [length - 0.26, 0.041, 0.05], 0.018, shine)
    box(bay, navy, [s * length, high / 2, 0], [0.26, high + 0.07, 0.43], 0.075)
    for (const y of [0.21, high - 0.18]) box(bay, edge, [s * length, y, 0], [0.293, 0.085, 0.48], 0.038)
    box(bay, ink, [s * length + 0.14 * s, high * 0.54, 0], [0.03, high * 0.61, 0.27], 0.014)
    box(bay, light, [s * length + 0.16 * s, high * 0.54, 0], [0.028, high * 0.56, 0.09], 0.012, shine)
    // Low paneling runs forward to the open side of the room.
    const rail = (4.79 - length) / 2
    box(bay, navy, [s * (length + rail), 0.34, 0], [rail * 2, 0.68, 0.24], 0.095)
    box(bay, panel, [s * (length + rail), 0.365, -0.11], [rail * 2 - 0.15, 0.38, 0.061], 0.03)
    box(bay, edge, [s * (length + rail), 0.705, 0], [rail * 2 + 0.03, 0.096, 0.32], 0.046)
    for (let i = 0; i < 4; i++) {
      box(
        bay,
        light,
        [s * (length + ((i + 0.5) * rail) / 2), 0.37, -0.15],
        [0.17, 0.048, 0.02],
        0.01,
        shine,
      )
    }
    box(bay, navy, [s * 4.64, 0.46, 0], [0.37, 0.97, 0.37], 0.085)
    box(bay, edge, [s * 4.64, 0.93, 0], [0.4, 0.096, 0.4], 0.044)
    egg(bay, light, [s * 4.64, 1.022, 0], [0.127, 0.093, 0.127], shine)
    if (s > 0) continue
    const rack = joint(bay, -1.57, 0, 0.19)
    box(rack, shelf, [0, 1.44, 0.022], [1.82, 2.56, 0.138], 0.065)
    for (const y of [0.3, 1.07, 1.82, 2.58]) {
      box(rack, panel, [0, y, 0.19], [1.84, 0.115, 0.44], 0.046)
      box(rack, edge, [0, y, 0.42], [1.77, 0.038, 0.046], 0.017)
    }
    const bindings = ['#fa7758', '#44858c', '#ffc254', '#5665a2', '#efcaa3', '#4088b0']
    for (let row = 0; row < 3; row++) {
      const base = [0.36, 1.13, 1.88][row]
      for (let i = 0; i < 10; i++) {
        const height = 0.32 + ((i * 13 + row * 7) % 6) * 0.048
        const book = joint(rack, -0.765 + i * 0.16, base + height / 2, 0.236)
        if (i === 9) book.rotation.z = -0.28
        box(book, bindings[(i + row * 2) % 6], [0, 0, 0], [0.139, height, 0.268], 0.019, matte)
        for (const y of [-0.32, 0.23]) box(book, cream, [0, height * y, 0.135], [0.114, 0.018, 0.009])
      }
    }
  }
  for (const side of [-1, 1]) {
    const pot = joint(g, 3.48 * side, 0, side < 0 ? 1.65 : -0.09)
    part(pot, new T.CylinderGeometry(0.28, 0.185, 0.415, 20), cream, [0, 0.205, 0], satin)
    ring(pot, edge, [0, 0.412, 0], 0.281, 0.028).rotation.x = PI / 2
    part(pot, new T.CylinderGeometry(0.265, 0.26, 0.02, 20), '#41252c', [0, 0.41, 0], matte)
    for (let i = 0; i < 11; i++) {
      const leaf = joint(pot, 0, 0.416, 0)
      leaf.rotation.y = i * 2.4
      const length = 0.25 + (i % 4) * 0.066
      egg(
        leaf,
        ['#58bb86', '#338e79', '#8ad472'][i % 3],
        [0.14, length * 0.82, 0],
        [0.125, length, 0.061],
        matte,
        -1.1 + i * 0.089,
      )
    }
  }
  for (let i = 0; i < 2; i++) {
    const z = 2.7 + i * 0.29
    box(g, navy, [0, -0.155 - 0.168 * i, z], [2.41 + 0.26 * i, 0.195, 0.42], 0.082)
    box(g, edge, [0, -0.076 - 0.168 * i, z], [2.43 + 0.26 * i, 0.06, 0.44], 0.029)
    box(g, light, [0, -0.155 - 0.168 * i, z + 0.21], [1.75, 0.031, 0.014], 0, shine)
  }
}

function counter(parent: T.Group, { x, z }: Stop, archive: boolean) {
  const g = joint(parent, x, 0, z)
  g.rotation.y = -0.088 * x
  const trim = archive ? '#49afb9' : gold
  box(g, ink, [0, 0.08, 0], [1.44, 0.156, 0.91], 0.073)
  box(g, archive ? navy : '#975236', [0, 0.37, 0], [1.368, 0.59, 0.89], 0.116)
  box(g, trim, [0, 0.145, 0], [1.414, 0.054, 0.926], 0.026)
  box(g, archive ? indigo : '#d7904c', [0, 0.379, 0.447], [1.095, 0.32, 0.096], 0.045)
  box(g, trim, [0, 0.381, 0.493], [0.394, 0.1, 0.092], 0.046)
  if (archive) box(g, mint, [0, 0.38, 0.54], [0.298, 0.04, 0.016], 0, shine)
  for (const s of [-1, 1]) disc(g, trim, [s * 0.476, 0.38, 0.499], 0.033, brass)
  box(g, navy, [0, 0.677, 0], [1.555, 0.172, 0.994], 0.08)
  box(g, archive ? mint : cream, [0, 0.777, 0], [1.456, 0.055, 0.928], 0.027, archive ? shine : satin)
  box(g, archive ? ink : indigo, [0, 0.803, 0], [1.354, 0.03, 0.838], 0.015)
  return g
}

// Each display moves around its own pivot. Only moving assemblies get
// separate geometry, so the furniture stays batched with the room.
function medal(g: T.Group) {
  for (const s of [-1, 1]) {
    const tail = joint(g, s * 0.134, -0.235, -0.09)
    tail.rotation.z = s * 0.33
    box(tail, '#cc3955', [0, 0, 0], [0.212, 0.399, 0.052], 0.024)
    box(tail, gold, [s * 0.063, 0, 0.029], [0.023, 0.369, 0.01])
  }
  const rim = part(g, new T.CylinderGeometry(0.36, 0.369, 0.13, 64), '#ce7436', [0, 0, 0], brass)
  rim.rotation.x = PI / 2
  ring(g, gold, [0, 0, 0.058], 0.323, 0.045)
  egg(g, '#284c9b', [0, 0, 0.065], [0.3, 0.3, 0.065], satin)
  const star = new T.ExtrudeGeometry(starShape(0.228, 5, 0.53), {
    depth: 0.044,
    bevelThickness: 0.022,
    bevelSize: 0.024,
    bevelSegments: 3,
  })
  part(g, star, '#ffbc32', [0, 0, 0.124], brass)
  part(g, new T.ShapeGeometry(starShape(0.172, 5, 0.53)), '#ffe889', [0, 0, 0.192], shine)
  for (let i = 0; i < 20; i++) {
    const angle = (i * PI) / 10
    egg(g, cream, [0.327 * cos(angle), 0.327 * sin(angle), 0.098], [0.014, 0.014, 0.009], brass)
  }
  g.rotation.x = -0.29
}

function globe(g: T.Group) {
  const earth = new T.SphereGeometry(0.353, 48, 32)
  const pos = earth.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const shade = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const ridge = sin(x * 17 + cos(y * 16)) + sin(z * 19 + x * 9) + cos(17 * y - z * 16)
    const land = ridge > 0.32
    shade.set(
      Math.abs(y) > 0.312
        ? '#e7fbff'
        : land
          ? ridge > 1.65
            ? '#b4e298'
            : '#48c79b'
          : y > 0
            ? '#389de8'
            : '#2271c0',
    )
    shade.toArray(colors, i * 3)
    if (land) pos.setXYZ(i, x * 1.036, y * 1.036, z * 1.036)
  }
  earth.setAttribute('color', new T.BufferAttribute(colors, 3))
  earth.computeVertexNormals()
  part(g, earth, null, [0, 0, 0], satin)
  ring(g, gold, [0, 0, 0], 0.51, 0.035).rotation.x = PI / 2
  ring(g, '#ffefa7', [0, 0, 0], 0.58, 0.011, shine).rotation.x = PI / 2
  egg(g, cream, [0.58, 0, 0], [0.078, 0.078, 0.078], satin)
  egg(g, '#b5b9c6', [0.606, 0.036, 0.056], [0.026, 0.018, 0.012])
}

function album(g: T.Group) {
  g.rotation.x = -0.71
  box(g, '#782f3e', [0, 0, -0.042], [0.118, 0.881, 0.156], 0.055)
  for (const y of [-0.32, -0.18, 0.18, 0.32]) ring(g, gold, [0, y, 0.061], 0.081, 0.016).rotation.x = PI / 2
  for (const s of [-1, 1]) {
    const cover = joint(g, 0, 0, -0.025)
    cover.rotation.y = -0.34 * s
    box(cover, '#be384d', [s * 0.333, 0, -0.041], [0.659, 0.861, 0.083], 0.034)
    for (const sign of [-1, 1])
      box(cover, gold, [s * 0.593, sign * 0.369, 0.004], [0.13, 0.122, 0.035], 0.017)
    for (let i = 0; i < 4; i++) {
      const page = joint(cover, 0, 0, 0.022 + i * 0.029)
      page.rotation.y = -i * 0.027 * s
      box(page, i % 2 ? '#fff6de' : '#e9c49f', [s * 0.321, 0, 0], [0.581, 0.754, 0.03], 0.014)
      if (i !== 3) continue
      const photo = joint(page, s * 0.325, 0.042, 0.032)
      photo.rotation.z = s * 0.054
      box(photo, '#915e5a', [0, 0, 0], [0.471, 0.497, 0.026], 0.011)
      box(photo, s < 0 ? '#4164b2' : '#1d5174', [0, 0.008, 0.02], [0.438, 0.442, 0.018], 0.009)
      if (s < 0) planet(photo, [-0.014, 0.004, 0.053], 0.103, '#ff9059', gold)
      else {
        disc(photo, '#ffb65b', [0.092, 0.087, 0.032], 0.076)
        for (const sign of [-1, 1]) {
          const hill = new T.ConeGeometry(0.155, sign < 0 ? 0.268 : 0.191, 4)
          part(
            photo,
            hill,
            sign < 0 ? '#71cecd' : '#3fa392',
            [sign * 0.065, sign < 0 ? -0.063 : -0.1, 0.037],
            matte,
          ).scale.z = 0.25
        }
      }
      spark(photo, lamp, [-0.14, 0.132, 0.042], 0.041)
      box(page, '#c68b67', [s * 0.302, -0.267, 0.024], [0.289, 0.025, 0.013])
    }
  }
  box(g, '#eb5760', [0.107, -0.309, 0.192], [0.078, 0.32, 0.014], 0.007)
}

function projector(g: T.Group) {
  for (const [y, r, color] of [
    [0.86, 0.43, navy],
    [0.906, 0.376, indigo],
    [0.952, 0.279, ink],
  ] as const) {
    part(g, new T.CylinderGeometry(r, r + 0.024, 0.067, 36), color, [0, y, 0], satin)
    ring(g, mint, [0, y + 0.027, 0], r, 0.014, shine).rotation.x = PI / 2
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6
    egg(g, mint, [0.31 * cos(a), 1.04 + 0.072 * (i % 3), 0.31 * sin(a)], [0.009, 0.023, 0.009], shine)
  }
}

function historySculpture(g: T.Group) {
  const trunk: XYZ[] = [
    [-0.518, -0.29, 0.13],
    [-0.31, -0.102, 0],
    [0.021, -0.124, -0.16],
    [0.271, 0.072, 0.041],
    [0.463, 0.321, 0.111],
  ]
  const fork: XYZ = [-0.143, 0.231, 0.15]
  line(g, mint, 0.023, trunk, shine)
  line(g, gold, 0.021, [trunk[1], fork, trunk[3]], shine)
  for (const pt of [...trunk, fork]) {
    egg(g, pt === fork ? '#ff865a' : indigo, pt, [0.103, 0.103, 0.103], satin)
    ring(g, pt === fork ? gold : mint, pt, 0.105, 0.018, shine).rotation.x = -0.5
    egg(g, cream, [pt[0] - 0.024, pt[1] + 0.026, pt[2] + 0.087], [0.024, 0.024, 0.024], shine)
  }
}

function openBook(g: T.Group) {
  const spread = joint(g, 0, 0, 0)
  spread.rotation.x = -0.42
  for (const side of [-1, 1]) {
    const page = joint(spread, 0, 0, 0)
    page.rotation.y = side * 0.32
    box(page, '#e68b49', [side * 0.288, 0, -0.065], [0.6, 0.769, 0.1], 0.04)
    box(page, cream, [side * 0.27, 0, 0.011], [0.54, 0.705, 0.085], 0.027)
    for (let i = 0; i < 5; i++) {
      const width = i === 4 ? 0.24 : 0.37
      box(
        page,
        i === 0 ? '#dc783e' : '#7895b6',
        [side * 0.266, 0.188 - i * 0.096, 0.058],
        [width, i === 0 ? 0.054 : 0.023, 0.012],
      )
    }
  }
  box(spread, '#ff785c', [0.117, -0.306, 0.028], [0.068, 0.294, 0.036])
  spark(spread, gold, [0, 0.475, 0], 0.118, 5)
}

function crewSculpture(g: T.Group) {
  for (const s of [-1, 1, 0]) {
    const body = joint(g, s * 0.445, s ? 0.065 : 0.012, s ? -0.132 : 0.09)
    body.rotation.y = s * -0.46
    body.scale.setScalar(s ? 0.72 : 1)
    egg(body, s ? '#62b9c8' : cream, [0, -0.203, 0], [0.239, 0.158, 0.178], satin)
    ring(body, s ? mint : gold, [0, -0.119, 0], 0.168, 0.026).rotation.x = PI / 2
    egg(body, s ? '#c4faff' : '#ffedd3', [0, 0.111, 0], [0.253, 0.244, 0.244], satin)
    egg(body, ink, [0, 0.093, 0.128], [0.211, 0.199, 0.141], satin)
    for (const side of [-1, 1]) {
      egg(body, mint, [side * 0.079, 0.105, 0.257], [0.014, 0.046, 0.014], shine)
      egg(body, s ? mint : gold, [side * 0.243, 0.112, 0], [0.047, 0.101, 0.093], brass)
    }
  }
}

function displays(g: T.Group, archive: boolean) {
  const pieces = stops[archive ? 'archive' : 'cabin'].map((stop) => {
    const stand = counter(g, stop, archive)
    const piece = new T.Group()
    if (archive) projector(stand)
    if (stop.id === 'badges') medal(piece)
    if (stop.id === 'album') album(piece)
    if (stop.id === 'stamps') globe(piece)
    if (stop.id === 'crew') crewSculpture(piece)
    if (stop.id === 'timeline') historySculpture(piece)
    if (stop.id === 'readme') openBook(piece)
    if (stop.id === 'species') {
      const toy = createCritter('JavaScript')
      for (const mesh of toy.children) {
        if (!(mesh instanceof T.Mesh)) continue
        const original = mesh.material
        mesh.material = original.isMeshBasicMaterial ? shine : original.roughness > 0.6 ? matte : satin
        original.dispose()
      }
      toy.scale.setScalar(0.89)
      toy.position.y = -0.446
      piece.add(toy)
    }
    const tilt = piece.rotation.x
    piece.rotation.x = 0
    collapseStatic(piece)
    piece.rotation.x = tilt
    const height = archive ? 1.52 : 1.325
    piece.position.set(stop.x, height, stop.z)
    return { piece, stop, height }
  })
  return {
    pieces,
    animate(t: number, dt: number, near?: string, reduce = false) {
      for (const { piece, stop, height } of pieces) {
        const close = !reduce && near === stop.id
        const size = T.MathUtils.damp(piece.scale.x, close ? 1.18 : 1, 8, dt)
        const wave = reduce ? 0 : sin(t * 1.19 + stop.x)
        piece.scale.setScalar(size)
        piece.position.y = height + (size - 1) * 0.94 + wave * 0.037
        if (stop.id === 'stamps') {
          piece.rotation.set(0, 0, -0.32)
          piece.rotateY(t * 0.77)
        } else {
          piece.rotation.y = -stop.x * 0.094 + wave * (stop.id === 'album' ? 0.18 : 0.42)
        }
      }
    },
  }
}

// Yield between assemblies so the door can keep moving while the room is built.
export function* prepareRoomModel(kind: 'cabin' | 'archive') {
  const room = new T.Group()
  const archive = kind === 'archive'
  const rug = floor(room, archive)
  yield
  wall(room, archive)
  yield
  alcoves(room, archive)
  yield
  const exhibits = displays(room, archive)
  yield
  collapseStatic(room)
  for (const { piece } of exhibits.pieces) room.add(piece)
  room.traverse((part) => {
    if (!(part instanceof T.Mesh) || !part.material.isMeshStandardMaterial) return
    part.castShadow = part.receiveShadow = true
    if (part.parent !== room) return
    const { position, color } = part.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(position.getX(i)),
        z = position.getZ(i)
      const corner = T.MathUtils.smoothstep(x, 2.5, 4.15) + T.MathUtils.smoothstep(-z, 1, 2.64)
      const dim = 1 - (0.22 - 0.05 * position.getY(i)) * corner
      color.setXYZ(i, color.getX(i) * dim, color.getY(i) * dim, color.getZ(i) * dim)
    }
  })
  room.add(rug)
  return Object.assign(room, { animate: exhibits.animate })
}
