import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ContactShadows } from './contactShadows'
import {
  type XYZ,
  part,
  joint,
  egg,
  line,
  satin,
  matte,
  brass,
  shine,
  glass,
  collapseStatic,
  surface,
  starShape,
} from './mascotGeometry'

const { sin, cos, PI } = Math

class Deck extends T.Group {
  readonly shade = new ContactShadows(32)

  finish(preserve?: Set<T.Object3D>) {
    collapseStatic(this, preserve)
    this.shade.commit(true)
    this.add(this.shade)
    return this
  }
}

const gold = '#ffbd4c',
  ivory = '#fff1cf',
  cream = '#f7e3b7',
  navy = '#2e4169',
  blue = '#516c97',
  deepNavy = '#213152'
const mint = '#54efe8',
  amber = '#fff19c',
  poppy = '#fa5b45',
  wood = '#b8682c',
  warmWood = '#d28342',
  warmGlow = '#ffe294',
  leaf = '#5ac77b',
  leafBright = '#7ee396'

function round(
  parent: T.Group,
  color: string,
  p: XYZ,
  size: XYZ,
  bevel = 0.015,
  material: T.Material = color === gold ? brass : color === wood || color === warmWood ? matte : satin,
) {
  return part(parent, new RoundedBoxGeometry(...size, 1, bevel), color, p, material)
}

function cylinder(
  parent: T.Group,
  color: string,
  p: XYZ,
  r: number,
  height: number,
  end = r,
  material: T.Material = color === gold ? brass : satin,
) {
  const segments = Math.max(r, end) > 0.4 ? 76 : Math.max(r, end) < 0.05 ? 12 : 24
  return part(parent, new T.CylinderGeometry(r, end, height, segments), color, p, material)
}

function rim(
  parent: T.Group,
  color: string,
  y: number,
  r: number,
  thickness: number,
  material: T.Material = color === gold ? brass : satin,
) {
  const segments = r < 0.16 ? 28 : r < 0.5 ? 56 : 80
  const geo = new T.TorusGeometry(r, thickness, thickness < 0.014 ? 6 : 10, segments)
  part(parent, geo, color, [0, y, 0], material).rotation.x = PI / 2
}

/**
 * Refined elliptical Star Port promenade with multi-layer beveled hull, inlaid terrace paving,
 * glowing compass center inlay, and curved rear safety balustrade.
 */
function wideDeck(port: T.Group, stretchX: number, stretchZ = 1.04) {
  const d = joint(port, 0, 0, 0)
  d.scale.set(stretchX, 1, stretchZ)

  // Under-hull reactor dish & stepped enamel skirt
  egg(d, deepNavy, [0, -0.25, 0], [0.84, 0.115, 0.84], satin)
  cylinder(d, navy, [0, -0.23, 0], 0.875, 0.095, 0.74)
  cylinder(d, blue, [0, -0.245, 0], 0.818, 0.105, 0.676)
  rim(d, mint, -0.292, 0.703, 0.013, shine)
  rim(d, navy, -0.242, 0.774, 0.044)
  cylinder(d, navy, [0, -0.146, 0], 0.938, 0.15, 0.876)
  rim(d, gold, -0.204, 0.884, 0.025)
  rim(d, ivory, -0.088, 0.95, 0.056)
  cylinder(d, ivory, [0, -0.075, 0], 0.962, 0.094, 0.972)
  rim(d, gold, -0.034, 0.962, 0.028)

  // Multi-tone terraced walking surface with inlaid rings
  cylinder(d, '#d9a668', [0, -0.032, 0], 0.932, 0.044)
  cylinder(d, '#f9d99f', [0, -0.016, 0], 0.896, 0.026)
  rim(d, ivory, -0.006, 0.812, 0.021)
  cylinder(d, '#5bb5b2', [0, -0.014, 0], 0.755, 0.025)
  cylinder(d, '#73ccc6', [0, -0.009, 0], 0.695, 0.02)
  rim(d, '#357e95', -0.006, 0.758, 0.013)
  rim(d, '#c7fff6', -0.001, 0.695, 0.008, shine)
  rim(d, '#eefbf8', 0.001, 0.48, 0.007)

  // Perimeter glowing portholes, metallic buttresses, and outer stone pavers
  const count = 36
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * PI) / count
    if (i % 2 === 0) {
      round(d, blue, [0.925 * sin(a), -0.165, 0.925 * cos(a)], [0.142, 0.068, 0.052], 0.02).rotation.y = a
      round(
        d,
        i % 4 === 0 ? amber : mint,
        [0.953 * sin(a), -0.165, 0.953 * cos(a)],
        [0.095, 0.033, 0.022],
        0.01,
        shine,
      ).rotation.y = a
    } else {
      egg(d, gold, [0.904 * sin(a), -0.154, 0.904 * cos(a)], [0.022, 0.022, 0.022], satin)
    }
    round(
      d,
      i % 2 ? '#ffefbb' : cream,
      [0.858 * sin(a), -0.002, 0.858 * cos(a)],
      [0.084, 0.008, 0.044],
      0.004,
    ).rotation.y = a
  }

  // Curved rear safety balustrade along the back horizon arc (unscaled world-space posts for crisp proportions)
  const railPosts: XYZ[] = []
  const railCount = 11
  for (let i = 0; i < railCount; i++) {
    const u = i / (railCount - 1)
    const a = PI * 0.64 + u * PI * 0.72 // rear arc from back-right around to back-left
    const rx = 0.875 * stretchX * sin(a)
    const rz = 0.875 * stretchZ * cos(a)
    cylinder(port, navy, [rx, 0.062, rz], 0.022, 0.13, 0.028)
    cylinder(port, ivory, [rx, 0.125, rz], 0.017, 0.035)
    egg(
      port,
      i % 2 === 0 ? gold : mint,
      [rx, 0.154, rz],
      [0.024, 0.024, 0.024],
      i % 2 === 0 ? satin : shine,
    )
    railPosts.push([rx, 0.118, rz])
  }
  line(port, gold, 0.012, railPosts, brass, false)
  line(
    port,
    '#85d7e8',
    0.007,
    railPosts.map(([x, y, z]) => [x, y - 0.048, z]),
    shine,
    false,
  )
}

/** Subtle glowing star-compass floor inlay & warm stone stepping path across the central promenade. */
function plazaInlay(p: T.Group, centerX: number, centerZ: number, pathPts: [number, number][]) {
  const med = joint(p, centerX, 0.003, centerZ)
  cylinder(med, '#4b9ca1', [0, 0, 0], 0.34, 0.006)
  rim(med, ivory, 0.004, 0.33, 0.01)
  rim(med, amber, 0.005, 0.22, 0.007, shine)
  const rose = new T.ShapeGeometry(starShape(0.22))
  part(med, rose, ivory, [0, 0.005, 0], satin).rotation.x = -PI / 2
  egg(med, gold, [0, 0.006, 0], [0.038, 0.008, 0.038], satin)

  for (let i = 0; i < pathPts.length; i++) {
    const [sx, sz] = pathPts[i]
    const r = i % 2 === 0 ? 0.088 : 0.072
    const stone = joint(p, sx, 0, sz)
    cylinder(stone, i % 2 === 0 ? '#fae2b0' : '#f3cf8e', [0, 0.003, 0], r, 0.008, r * 1.05)
    rim(stone, '#d9a45f', 0.007, r * 0.94, 0.005)
  }
}

/** Cozy potted space-shrub with glowing star blossoms for diorama warmth along the terrace rim. */
function planter(p: Deck, x: number, z: number, scale = 1) {
  p.shade.spot(x + 0.016, z, 0.178 * scale, 0.16 * scale, 0.71)
  const g = joint(p, x, 0, z)
  g.scale.setScalar(scale)
  cylinder(g, navy, [0, 0.048, 0], 0.092, 0.095, 0.074)
  rim(g, gold, 0.092, 0.094, 0.013)
  cylinder(g, '#593b2a', [0, 0.092, 0], 0.08, 0.012)
  egg(g, leaf, [0, 0.15, 0], [0.092, 0.078, 0.092])
  egg(g, leafBright, [-0.045, 0.175, 0.025], [0.058, 0.052, 0.058])
  egg(g, leafBright, [0.048, 0.168, -0.02], [0.054, 0.048, 0.054])
  egg(g, '#ffd966', [0.012, 0.218, 0.032], [0.024, 0.024, 0.024], shine)
  egg(g, '#ff98b6', [-0.05, 0.205, 0.04], [0.019, 0.019, 0.019], shine)
}

/** Cozy wooden space-park bench along the rear promenade. */
function parkBench(p: Deck, x: number, z: number, rotY = 0) {
  p.shade.spot(x + 0.015, z, 0.27, 0.15, 0.47)
  const g = joint(p, x, 0, z)
  g.rotation.y = rotY
  for (const s of [-1, 1]) {
    p.shade.spot(x + s * 0.145, z, 0.068, 0.104, 0.58)
    round(g, navy, [s * 0.145, 0.048, 0], [0.032, 0.096, 0.125], 0.008)
    round(g, gold, [s * 0.145, 0.112, -0.045], [0.026, 0.095, 0.024], 0.006)
  }
  for (const zOff of [-0.032, 0.026]) {
    round(g, warmWood, [0, 0.096, zOff], [0.36, 0.022, 0.048], 0.007)
  }
  for (const yOff of [0.145, 0.195]) {
    round(g, warmWood, [0, yOff, -0.052], [0.36, 0.034, 0.022], 0.007)
  }
}

function lamp(p: Deck, x: number, z: number, height: number) {
  p.shade.spot(x, z, 0.1, 0.09, 0.65)
  cylinder(p, navy, [x, 0.021, z], 0.042, 0.058, 0.052)
  cylinder(p, ivory, [x, height / 2, z], 0.027, height, 0.034)
  cylinder(p, gold, [x, height - 0.018, z], 0.031, 0.028)
  cylinder(p, blue, [x, height, z], 0.044, 0.019, 0.038)
  egg(p, amber, [x, height + 0.024, z], [0.038, 0.046, 0.038], shine)
  cylinder(p, gold, [x, height + 0.062, z], 0.021, 0.015, 0.03)
}

/**
 * Refined Boarding Bridge + Dedicated Circular Rocket Launch Pad with radial blast grate
 * and a sleek rear-edge telemetry gantry tower (completely clear of the rocket fins!).
 */
function launchBay(p: T.Group, bridgeStartX: number, padCenterX: number) {
  const z0 = -0.02
  const bridgeLen = padCenterX - 0.42 - bridgeStartX
  const bridgeMidX = bridgeStartX + bridgeLen * 0.5
  // Boarding bridge with beveled navy beam, warm timber slats, and glowing side guide strips
  round(p, navy, [bridgeMidX, -0.09, z0], [bridgeLen + 0.26, 0.118, 0.42], 0.042)
  const plankCount = Math.max(5, Math.round(bridgeLen / 0.088))
  const step = bridgeLen / plankCount
  for (let j = 0; j < plankCount; j++) {
    const x = bridgeStartX + (j + 0.5) * step
    round(p, j % 2 ? '#edb878' : '#ffd58e', [x, -0.026, z0], [step * 0.86, 0.05, 0.38], 0.01)
  }
  for (const s of [-1, 1]) {
    const railZ = z0 + s * 0.21
    round(p, gold, [bridgeMidX, -0.064, railZ], [bridgeLen + 0.14, 0.044, 0.04], 0.014)
    round(p, mint, [bridgeMidX, -0.036, railZ], [bridgeLen * 0.75, 0.012, 0.014], 0.004, shine)
  }

  // Dedicated circular Rocket Launch Pad with recessed radial blast grate & low perimeter guide beacons
  const pad = joint(p, padCenterX, 0, z0)
  egg(pad, deepNavy, [0, -0.18, 0], [0.56, 0.095, 0.56], satin)
  cylinder(pad, navy, [0, -0.112, 0], 0.61, 0.125, 0.54)
  rim(pad, gold, -0.158, 0.57, 0.02)
  cylinder(pad, ivory, [0, -0.048, 0], 0.62, 0.064, 0.625)
  rim(pad, gold, -0.015, 0.615, 0.024)
  cylinder(pad, '#d9a668', [0, -0.014, 0], 0.585, 0.032)
  // Recessed blast deflector pit + glowing cyan/amber target rings + radial iron grate ribs
  cylinder(pad, '#18243d', [0, -0.002, 0], 0.46, 0.022)
  cylinder(pad, '#243659', [0, 0.006, 0], 0.34, 0.015)
  cylinder(pad, '#1b2b49', [0, 0.011, 0], 0.2, 0.014)
  rim(pad, mint, 0.016, 0.4, 0.013, shine)
  rim(pad, amber, 0.017, 0.24, 0.009, shine)
  for (let i = 0; i < 3; i++) {
    const a = (i * PI) / 3
    const rib = round(pad, blue, [0, 0.011, 0], [0.028, 0.012, 0.82], 0.004)
    rib.rotation.y = a
  }
  // 10 perimeter pad glow strips + 3 low beveled hold-down clamps
  for (let i = 0; i < 10; i++) {
    const a = (i * 2 * PI) / 10 + PI / 10
    round(
      pad,
      i % 2 === 0 ? mint : amber,
      [0.605 * sin(a), -0.114, 0.605 * cos(a)],
      [0.088, 0.028, 0.02],
      0.009,
      shine,
    ).rotation.y = a
    egg(
      pad,
      i % 2 === 0 ? amber : mint,
      [0.525 * sin(a), 0.018, 0.525 * cos(a)],
      [0.021, 0.013, 0.021],
      shine,
    )
  }
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * PI) / 3 + PI / 6
    const clampG = joint(pad, 0.465 * sin(a), 0.016, 0.465 * cos(a))
    clampG.rotation.y = a
    round(clampG, navy, [0, 0.016, 0], [0.1, 0.042, 0.084], 0.012)
    round(clampG, gold, [0, 0.038, 0.01], [0.075, 0.018, 0.056], 0.007)
  }

  // Sleek mini telemetry gantry mast perched on the far back-right pad edge (completely clear of the rocket!)
  const mast = joint(pad, 0.42, 0.016, -0.34)
  round(mast, navy, [0, 0.04, 0], [0.11, 0.08, 0.11], 0.015)
  cylinder(mast, ivory, [0, 0.29, 0], 0.022, 0.46, 0.028)
  for (const y of [0.16, 0.28, 0.4]) {
    round(mast, gold, [0, y, 0], [0.068, 0.018, 0.068], 0.005)
  }
  round(mast, blue, [-0.075, 0.36, 0.03], [0.14, 0.024, 0.03], 0.007)
  egg(mast, poppy, [0, 0.54, 0], [0.028, 0.028, 0.028], shine)
}

function telescope(p: Deck, x: number, z: number, rotY = -0.39) {
  const tripod = joint(p, x, 0, z)
  p.shade.spot(x + 0.043, z, 0.245, 0.18, 0.35)
  for (let j = 0; j < 3; j++) {
    const a = (j * 2 * PI) / 3 + 0.15
    const lx = sin(a) * 0.132,
      lz = cos(a) * 0.132
    line(
      tripod,
      wood,
      0.023,
      [
        [lx, 0.02, lz],
        [lx * 0.2, 0.265, lz * 0.2],
      ],
      satin,
      false,
    )
    line(
      tripod,
      gold,
      0.026,
      [
        [lx * 0.665, 0.115, lz * 0.665],
        [lx * 0.612, 0.138, lz * 0.612],
      ],
      satin,
      false,
    )
    cylinder(tripod, navy, [lx, 0.015, lz], 0.03, 0.03, 0.037)
    p.shade.spot(x + lx, z + lz, 0.078, 0.076, 0.7)
  }
  cylinder(tripod, navy, [0, 0.262, 0], 0.078, 0.046)
  cylinder(tripod, gold, [0, 0.305, 0], 0.033, 0.068, 0.038)
  const scope = joint(tripod, 0, 0.365, 0)
  scope.rotation.set(0, rotY, -0.88, 'YXZ')
  cylinder(scope, navy, [0, -0.165, 0], 0.033, 0.125)
  cylinder(scope, gold, [0, -0.215, 0], 0.041, 0.026)
  cylinder(scope, ivory, [0, 0.038, 0], 0.082, 0.305, 0.06)
  cylinder(scope, navy, [0, -0.095, 0], 0.067, 0.052)
  cylinder(scope, gold, [0, 0.016, 0], 0.074, 0.04)
  cylinder(scope, navy, [0, 0.195, 0], 0.105, 0.06, 0.09)
  cylinder(scope, gold, [0, 0.228, 0], 0.108, 0.022)
  cylinder(scope, blue, [0, 0.24, 0], 0.09, 0.012)
  egg(scope, '#28618d', [0, 0.243, 0], [0.082, 0.02, 0.082], glass)
  egg(scope, '#adfbf0', [0.029, 0.26, 0.025], [0.02, 0.005, 0.011], shine)
  for (const s of [-1, 1]) egg(scope, gold, [0, -0.018, s * 0.068], [0.036, 0.036, 0.02], satin)
}

function flag(p: Deck, x: number, z: number) {
  p.shade.spot(x, z, 0.13, 0.115, 0.64)
  const stand = joint(p, x, 0, z)
  cylinder(stand, navy, [0, 0.03, 0], 0.048, 0.062, 0.064)
  cylinder(stand, ivory, [0, 0.28, 0], 0.014, 0.56)
  egg(stand, gold, [0, 0.575, 0], [0.029, 0.029, 0.029], satin)
  for (const s of [-1, 1]) {
    const cloth = surface(21, 6, (u, v) => {
      const fx = s === 1 ? u : 1 - u
      return [
        fx * 0.305,
        0.475 + 0.013 * sin(fx * PI * 2) + (v - 0.5) * 0.148 * (1 - fx),
        0.048 * sin(fx * PI * 2),
      ]
    })
    part(stand, cloth, poppy, [0, 0, 0])
  }
  part(stand, new T.ShapeGeometry(starShape(0.041)), ivory, [0.076, 0.488, 0.049], shine)
  for (let i = 0; i < 2; i++) cylinder(stand, gold, [0, 0.408 + i * 0.136, 0], 0.022, 0.02)
}

function sign(p: Deck, x: number, z: number, rotY = -0.22) {
  p.shade.spot(x, z, 0.12, 0.105, 0.6)
  const g = joint(p, x, 0.004, z)
  g.rotation.y = rotY
  cylinder(g, wood, [0, 0.095, 0], 0.021, 0.185)
  cylinder(g, navy, [0, 0.016, 0], 0.039, 0.046, 0.05)
  round(g, gold, [0, 0.184, 0], [0.285, 0.174, 0.058], 0.028)
  round(g, navy, [0, 0.184, 0.02], [0.262, 0.149, 0.039], 0.02)
  for (const s of [-1, 1]) {
    line(
      g,
      mint,
      0.011,
      [
        [0.053 * s, 0.217, 0.04],
        [0.091 * s, 0.184, 0.04],
        [0.053 * s, 0.15, 0.04],
      ],
      shine,
    )
  }
  line(
    g,
    amber,
    0.011,
    [
      [0.02, 0.226, 0.04],
      [-0.02, 0.14, 0.04],
    ],
    shine,
  )
}

// Cassiopeia's W echoes the bird's cap. Follow the ellipsoid between each
// pair of stars so the threads clear both the roof and its meridian ribs.
function observatorySky(cabin: T.Group) {
  const onDome = (az: number, lat: number): XYZ => [
    0.466 * cos(lat) * sin(az),
    0.55 + 0.376 * sin(lat),
    0.466 * cos(lat) * cos(az),
  ]
  const stars = [
    [-1.31, 0.67, 0.029],
    [-0.88, 0.36, 0.019],
    [-0.47, 0.73, 0.046],
    [-0.13, 0.47, 0.022],
    [0.36, 0.93, 0.031],
  ]
  stars.forEach(([az, lat, r], i) => {
    if (i) {
      const [a, b] = stars[i - 1]
      line(
        cabin,
        '#9abdf8',
        0.003,
        [onDome(a, b), onDome((a + az) / 2, (b + lat) / 2), onDome(az, lat)],
        shine,
        false,
      )
    }
    const face = new T.ShapeGeometry(starShape(r)).translate(0, 0, 0.004)
    const star = part(cabin, face, amber, onDome(az, lat), shine)
    star.rotation.set(-Math.atan2(0.455 * sin(lat), 0.365 * cos(lat)), az, 0, 'YXZ')
  })
  for (const [az, lat] of [
    [-1.44, 0.3],
    [-0.97, 0.95],
    [-0.42, 0.24],
    [0.19, 0.32],
    [0.62, 0.57],
    [0.9, 0.25],
  ]) {
    egg(cabin, '#bdefff', onDome(az, lat), [0.009, 0.009, 0.009], shine)
  }
}

// This shallow interior stays in the cabin's static batches during the camera push.
// Keep the view through the arch open until the full collection room takes over.
function cabinEntrance(door: T.Group) {
  const arch = new T.Shape()
  arch.moveTo(-0.124, 0)
  arch.lineTo(-0.124, 0.39)
  arch.lineTo(0, 0.432)
  arch.lineTo(0.124, 0.39)
  arch.lineTo(0.124, 0)
  arch.lineTo(0.088, 0)
  arch.lineTo(0.088, 0.285)
  arch.bezierCurveTo(0.088, 0.368, -0.088, 0.368, -0.088, 0.285)
  arch.lineTo(-0.088, 0)
  arch.closePath()
  const jamb = new T.ExtrudeGeometry(arch, {
    depth: 0.075,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  })
  part(door, jamb, wood, [0, 0, -0.036])
  round(door, '#633a34', [0, 0.2, -0.23], [0.31, 0.4, 0.018])
  round(door, '#c8824e', [0, 0.008, -0.092], [0.19, 0.018, 0.27], 0.004)
  round(door, navy, [0, 0.018, -0.088], [0.129, 0.007, 0.25], 0.003)
  for (const s of [-1, 1]) {
    round(door, deepNavy, [s * 0.102, 0.2, -0.13], [0.025, 0.4, 0.21])
    round(door, gold, [s * 0.055, 0.022, -0.088], [0.005, 0.003, 0.244], 0.001)
  }
  // The ringed planet echoes the large window over the collection shelves.
  round(door, '#24244e', [0, 0.189, -0.208], [0.19, 0.205, 0.019], 0.009, shine)
  round(door, warmWood, [0, 0.081, -0.193], [0.19, 0.014, 0.048], 0.004)
  const planet = joint(door, 0.012, 0.19, -0.118)
  planet.rotation.z = 0.3
  egg(planet, '#fc9260', [0, 0, 0], [0.036, 0.036, 0.036], satin)
  part(planet, new T.TorusGeometry(0.057, 0.004, 6, 24), amber, [0, 0, 0], shine).rotation.x = 1.44
  for (const [x, y] of [
    [-0.057, 0.238],
    [0.061, 0.146],
    [0.035, 0.268],
    [-0.025, 0.112],
  ]) {
    part(door, new T.ShapeGeometry(starShape(0.009)), '#bdefff', [x, y, -0.193], shine)
  }
}

/** Collection cabin with a rooftop observatory and two display windows. */
function buildCollectionCabin() {
  const cabin = new T.Group()
  cabin.name = 'collection-cabin'

  // Stepped stone/navy foundation plinth + glowing cyan-trimmed welcome mat
  cylinder(cabin, deepNavy, [0, 0.022, 0], 0.51, 0.044, 0.535)
  cylinder(cabin, navy, [0, 0.054, 0], 0.478, 0.048, 0.495)
  rim(cabin, gold, 0.076, 0.484, 0.015)
  round(cabin, '#e9b86c', [0, 0.018, 0.525], [0.31, 0.026, 0.185], 0.008)
  round(cabin, mint, [0, 0.028, 0.525], [0.23, 0.014, 0.115], 0.006, shine)

  // Warm cream rounded cottage body + timber vertical pilasters for miniature craftsmanship
  const gap = 0.24
  const arc = 2 * (PI - gap)
  const wall = new T.CylinderGeometry(0.422, 0.448, 0.445, 76, 1, true, gap, arc)
  part(cabin, wall, ivory, [0, 0.295, 0], satin)
  const trim = new T.TorusGeometry(0.448, 0.014, 10, 56, arc).rotateZ(PI / 2 + gap)
  part(cabin, trim, '#e2be8a', [0, 0.12, 0], satin).rotation.x = PI / 2
  rim(cabin, navy, 0.505, 0.43, 0.024)
  for (let i = 0; i < 8; i++) {
    const a = (i * 2 * PI) / 8 + PI / 8
    const pil = round(cabin, warmWood, [0.432 * sin(a), 0.295, 0.432 * cos(a)], [0.036, 0.41, 0.028], 0.008)
    pil.rotation.y = a
  }

  // Scalloped double eaves + starry observatory dome roof with meridian ribs & cupola crown
  cylinder(cabin, '#f5d292', [0, 0.525, 0], 0.495, 0.046, 0.525)
  rim(cabin, gold, 0.52, 0.515, 0.022)
  // End the dome at the eaves, leaving the volume below clear of the roof.
  const roof = new T.SphereGeometry(1, 48, 16, 0, 2 * PI, 0, PI / 2)
  part(cabin, roof.scale(0.455, 0.365, 0.455), '#364d80', [0, 0.55, 0], satin)
  rim(cabin, gold, 0.568, 0.452, 0.016)
  observatorySky(cabin)
  // Observatory dome meridian ribs & golden skylight band
  for (let i = 0; i < 4; i++) {
    const rib = part(cabin, new T.TorusGeometry(0.455, 0.011, 8, 36, PI), '#5373b0', [0, 0.55, 0], satin)
    rib.rotation.y = (i * PI) / 4
    rib.scale.set(1, 0.8, 1)
  }
  // Golden roof cupola pedestal
  cylinder(cabin, navy, [0, 0.885, 0], 0.11, 0.06, 0.135)
  rim(cabin, gold, 0.915, 0.115, 0.014)

  // Cozy side chimney with floating glowing puff
  cylinder(cabin, blue, [-0.32, 0.73, -0.14], 0.055, 0.2, 0.066)
  cylinder(cabin, gold, [-0.32, 0.835, -0.14], 0.068, 0.032)
  egg(cabin, '#fff5d6', [-0.32, 0.895, -0.14], [0.04, 0.036, 0.04], shine)
  egg(cabin, '#d7f8ff', [-0.35, 0.955, -0.15], [0.028, 0.026, 0.028], shine)

  // Warm glowing arched doorway + pitched porch awning canopy
  const door = joint(cabin, 0, 0.075, 0.424)
  cabinEntrance(door)
  const hinge = joint(cabin, -0.091, 0.075, 0.471)
  round(hinge, warmGlow, [0.091, 0.155, 0], [0.182, 0.268, 0.008], 0.004, shine)
  egg(hinge, warmGlow, [0.091, 0.285, 0], [0.09, 0.066, 0.005], shine)
  round(hinge, '#c97b38', [0.091, 0.16, 0.005], [0.015, 0.245, 0.014], 0.004)
  round(hinge, '#c97b38', [0.091, 0.185, 0.005], [0.162, 0.015, 0.014], 0.004)
  egg(hinge, gold, [0.149, 0.142, 0.016], [0.019, 0.019, 0.019], satin)
  // Pitched porch canopy roof over the doorway
  for (const s of [-1, 1]) {
    const eave = round(door, poppy, [s * 0.095, 0.422, 0.05], [0.21, 0.026, 0.17], 0.009)
    eave.rotation.z = -s * 0.36
  }
  round(door, gold, [0, 0.458, 0.05], [0.045, 0.028, 0.18], 0.009)
  // Golden badge crest medallion mounted cleanly on porch gable
  round(door, navy, [0, 0.388, 0.036], [0.185, 0.074, 0.03], 0.015)
  round(door, gold, [0, 0.388, 0.042], [0.158, 0.052, 0.024], 0.011)
  egg(door, '#fff8d4', [0, 0.388, 0.058], [0.026, 0.026, 0.012], shine)

  // Warm glowing round showcase porthole window on the right-front wall + miniature flower box!
  const winR = joint(cabin, 0.375, 0.295, 0.22)
  winR.rotation.y = 1.02
  cylinder(winR, navy, [0, 0, 0], 0.126, 0.052).rotation.x = PI / 2
  part(winR, new T.TorusGeometry(0.118, 0.021, 10, 28), gold, [0, 0, 0.023], brass)
  egg(winR, warmGlow, [0, 0, 0.019], [0.1, 0.1, 0.02], shine)
  for (const s of [-1, 1]) {
    part(winR, new T.TorusGeometry(0.019, 0.005, 6, 16), wood, [s * 0.04, 0.016, 0.042], satin)
  }
  cylinder(winR, '#ef8c29', [0, 0.012, 0.044], 0.043, 0.059, 0.017).scale.z = 0.26
  cylinder(winR, wood, [0, -0.033, 0.044], 0.009, 0.036)
  round(winR, navy, [0, -0.056, 0.044], [0.067, 0.016, 0.025], 0.004)
  // Tiny wooden flower box beneath the showcase window
  round(winR, wood, [0, -0.145, 0.036], [0.18, 0.048, 0.058], 0.01)
  egg(winR, leafBright, [-0.045, -0.11, 0.042], [0.036, 0.03, 0.032])
  egg(winR, leaf, [0.04, -0.112, 0.042], [0.038, 0.028, 0.032])
  egg(winR, '#ff98b6', [0, -0.1, 0.052], [0.02, 0.02, 0.02], shine)

  // A tiny ringed planet suspended in the night-blue display window.
  const winL = joint(cabin, -0.375, 0.295, 0.22)
  winL.rotation.y = -1.02
  part(winL, new T.TorusGeometry(0.11, 0.02, 10, 28), gold, [0, 0, 0.023], brass)
  cylinder(winL, navy, [0, 0, 0], 0.116, 0.05).rotation.x = PI / 2
  egg(winL, '#24497e', [0, 0, 0.022], [0.096, 0.096, 0.015], satin)
  egg(winL, mint, [0, 0, 0.04], [0.045, 0.045, 0.03], satin)
  const orbit = part(winL, new T.TorusGeometry(0.073, 0.008, 6, 32), amber, [0, 0, 0.062], shine)
  orbit.scale.y = 0.32
  orbit.rotation.set(-0.44, 0, 0.39, 'ZXY')
  part(winL, new T.ShapeGeometry(starShape(0.014)), ivory, [-0.042, 0.05, 0.039], shine)
  // A dark rubber seal, recessed rivets and a crescent of sky on each lens.
  for (const pane of [winL, winR]) {
    const radius = pane === winL ? 0.11 : 0.118
    part(pane, new T.TorusGeometry(radius + 0.018, 0.009, 7, 40), navy, [0, 0, 0.013], satin)
    part(pane, new T.TorusGeometry(radius - 0.019, 0.006, 7, 40), '#663847', [0, 0, 0.034], matte)
    for (let i = 0; i < 8; i++) {
      const a = (PI * (i + 0.5)) / 4
      egg(pane, '#fff3c6', [radius * cos(a), radius * sin(a), 0.044], [0.006, 0.006, 0.004], satin)
    }
    const glint = part(
      pane,
      new T.TorusGeometry(radius * 0.69, 0.004, 6, 18, 0.76),
      '#ecfbff',
      [0, 0, 0.049],
      shine,
    )
    glint.rotation.z = 1.72
    egg(pane, '#cfedff', [0.055, -0.044, 0.05], [0.006, 0.011, 0.003], shine, -0.58)
    round(pane, navy, [0, -0.125, 0.026], [0.17, 0.023, 0.065], 0.011)
    round(pane, gold, [0, -0.116, 0.048], [0.158, 0.008, 0.033], 0.004)
  }

  // Hanging porch lantern right beside the doorway
  const porchLamp = joint(cabin, 0.23, 0.07, 0.435)
  cylinder(porchLamp, navy, [0, 0.145, 0], 0.018, 0.29)
  egg(porchLamp, amber, [0, 0.3, 0], [0.038, 0.048, 0.038], shine)
  cylinder(porchLamp, gold, [0, 0.344, 0], 0.025, 0.018, 0.038)

  // The bevel catches the light as the brass star sways.
  const star = joint(cabin, 0, 1.002, 0)
  cylinder(cabin, gold, [0, 0.94, 0], 0.026, 0.065, 0.04)
  const badge = new T.ExtrudeGeometry(starShape(0.088, 5, 0.53), {
    depth: 0.024,
    bevelSize: 0.008,
    bevelThickness: 0.012,
    bevelSegments: 2,
  })
  part(star, badge, '#ffc339', [0, 0, -0.012], satin)
  part(star, new T.ShapeGeometry(starShape(0.064, 5, 0.52)), amber, [0, 0, 0.025], satin)

  collapseStatic(cabin, new Set([star, hinge]))

  return { cabin, star, hinge }
}

/**
 * Host Star Port (used on Arrival & Farewell): wide refined promenade + circular Rocket Launch Pad.
 * Pad center X = 1.76 in port-local units.
 */
export const HOST_PAD_X = 1.76

export function createPort() {
  const port = new Deck()
  wideDeck(port, 1.4, 1.04)
  plazaInlay(port, -0.06, 0.08, [
    [0.52, 0.06],
    [0.82, 0.02],
    [1.06, -0.01],
  ])
  launchBay(port, 1.12, HOST_PAD_X)
  telescope(port, -1.06, -0.34, -0.42)
  planter(port, -0.96, 0.42, 0.95)
  planter(port, 0.95, -0.52, 0.9)
  flag(port, 0.84, -0.68)
  sign(port, 1.16, 0.46, -0.28)
  for (const s of [-1, 1]) {
    lamp(port, s * 0.92, 0.72, 0.088)
  }
  return port.finish()
}

/**
 * Your Personal Walkable Base Star Port (used on Base Cover & Base Launch):
 * Spacious, refined orbital home island with:
 * - Left wing (x = -1.04): High-craft clickable 3D「收集小屋」observatory cottage + potted garden
 * - Center plaza (x = -0.35 .. +1.05): Open inlaid promenade with compass rose & stepping stones for walking!
 * - Rear terrace: Cozy wooden bench, brass telescope, curved railing with glow cables
 * - Right wing (x = +1.90): Dedicated circular Rocket Launch Pad with radial blast grate & gantry mast
 */
export const BASE_CABIN_POS: XYZ = [-1.04, 0, -0.1]
export const BASE_PAD_X = 1.9

export function createBasePort() {
  const root = new Deck()
  wideDeck(root, 1.62, 1.06)
  plazaInlay(root, 0.14, 0.06, [
    [-0.53, 0.24],
    [-0.3, 0.18],
    [0.61, 0.05],
    [0.85, 0.02],
    [1.1, -0.01],
  ])
  launchBay(root, 1.28, BASE_PAD_X)
  telescope(root, -0.22, -0.72, -0.22)
  parkBench(root, 0.34, -0.74, 0.06)
  planter(root, -0.56, -0.52, 0.95)
  planter(root, -1.16, 0.52, 0.9)
  planter(root, 0.98, -0.56, 0.92)
  flag(root, 0.9, -0.72)
  sign(root, 1.14, 0.5, -0.26)
  for (const x of [-1.06, 0.12, 1.0]) {
    lamp(root, x, 0.78, 0.082)
  }

  const { cabin, star, hinge } = buildCollectionCabin()
  cabin.position.set(...BASE_CABIN_POS)
  cabin.rotation.y = 0.28
  root.add(cabin)

  // Bias the penumbra inwards to keep it on the curved edge of the deck.
  root.shade.spot(BASE_CABIN_POS[0] + 0.14, BASE_CABIN_POS[2], 0.73, 0.774, 0.78)
  root.finish(new Set([cabin]))
  return { root, cabin, star, hinge }
}
