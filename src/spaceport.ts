import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { type XYZ, part, joint, egg, line, satin, shine, glass, bundle, surface } from './mascotGeometry'

const { sin, cos, PI } = Math
const gold = '#ffae37',
  ivory = '#fff1cf',
  navy = '#2e4169',
  blue = '#516c97'
const mint = '#54efe8',
  amber = '#fff19c',
  poppy = '#fa5b45',
  wood = '#b8682c'

function round(
  parent: T.Group,
  color: string,
  p: XYZ,
  size: XYZ,
  bevel = 0.015,
  material: T.Material = satin,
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
  material: T.Material = satin,
) {
  return part(parent, new T.CylinderGeometry(r, end, height, r > 0.4 ? 80 : 24), color, p, material)
}

function rim(
  parent: T.Group,
  color: string,
  y: number,
  r: number,
  thickness: number,
  material: T.Material = satin,
) {
  const geo = new T.TorusGeometry(r, thickness, 10, 82)
  part(parent, geo, color, [0, y, 0], material).rotation.x = PI / 2
}

function deck(port: T.Group) {
  // Stacked enamel shells, recessed lights, then the inset landing surface.
  egg(port, navy, [0, -0.231, 0], [0.875, 0.121, 0.875], satin)
  cylinder(port, blue, [0, -0.247, 0], 0.818, 0.108, 0.676)
  rim(port, mint, -0.29, 0.703, 0.011, shine)
  rim(port, navy, -0.24, 0.774, 0.046)
  cylinder(port, navy, [0, -0.146, 0], 0.935, 0.153, 0.873)
  rim(port, gold, -0.205, 0.882, 0.027)
  rim(port, ivory, -0.087, 0.947, 0.059)
  cylinder(port, ivory, [0, -0.075, 0], 0.96, 0.095, 0.969)
  rim(port, gold, -0.035, 0.959, 0.03)
  cylinder(port, '#d9a668', [0, -0.033, 0], 0.929, 0.044)
  cylinder(port, '#f9d599', [0, -0.017, 0], 0.892, 0.026)
  rim(port, ivory, -0.008, 0.802, 0.021)
  cylinder(port, '#6cbfba', [0, -0.015, 0], 0.684, 0.026)
  rim(port, '#357e95', -0.009, 0.694, 0.015)
  rim(port, '#bffff4', -0.002, 0.622, 0.009, shine)
  for (let i = 0; i < 28; i++) {
    const a = (i * 2 * PI) / 28
    if (i % 2 === 0) {
      round(port, blue, [0.922 * sin(a), -0.166, 0.922 * cos(a)], [0.188, 0.069, 0.055], 0.023).rotation.y =
        a
      round(
        port,
        i % 4 === 0 ? amber : mint,
        [0.951 * sin(a), -0.166, 0.951 * cos(a)],
        [0.129, 0.035, 0.023],
        0.011,
        shine,
      ).rotation.y = a
    } else {
      egg(port, gold, [0.9 * sin(a), -0.155, 0.9 * cos(a)], [0.027, 0.027, 0.027], satin)
    }
    round(
      port,
      i % 2 ? '#ffefbb' : ivory,
      [0.864 * sin(a), -0.004, 0.864 * cos(a)],
      [0.114, 0.008, 0.032],
      0.004,
    ).rotation.y = a
  }
}

function lamp(p: T.Group, x: number, z: number, height: number) {
  cylinder(p, navy, [x, 0.021, z], 0.049, 0.064, 0.058)
  cylinder(p, ivory, [x, height / 2, z], 0.032, height, 0.04)
  cylinder(p, gold, [x, height - 0.02, z], 0.036, 0.033)
  cylinder(p, blue, [x, height, z], 0.05, 0.021, 0.043)
  egg(p, amber, [x, height + 0.027, z], [0.044, 0.053, 0.044], shine)
  cylinder(p, gold, [x, height + 0.072, z], 0.026, 0.018, 0.036)
}

function jetty(p: T.Group) {
  round(p, navy, [1.147, -0.098, -0.056], [0.655, 0.133, 0.476], 0.049)
  for (let j = 0; j < 6; j++) {
    const x = 0.987 + j * 0.087
    round(p, j % 2 ? '#edb878' : '#ffd38b', [x, -0.029, -0.056], [0.083, 0.059, 0.499], 0.011)
    for (const s of [-1, 1]) {
      cylinder(p, wood, [x, 0.001, -0.056 + s * 0.196], 0.009, 0.003)
    }
  }
  for (const s of [-1, 1]) {
    const z = -0.056 + s * 0.228
    round(p, gold, [1.175, -0.081, z], [0.564, 0.056, 0.049])
    lamp(p, s === 1 ? 1.423 : 1.19, z, 0.117)
    for (let j = 0; j < 3; j++) {
      round(p, navy, [1.067 + j * 0.112, -0.083, z + s * 0.023], [0.036, 0.061, 0.007], 0.002).rotation.z =
        -0.413
    }
  }
}

function telescope(p: T.Group) {
  const tripod = joint(p, -0.769, 0, -0.22)
  for (let j = 0; j < 3; j++) {
    const a = (j * 2 * PI) / 3 + 0.15
    const x = sin(a) * 0.149,
      z = cos(a) * 0.149
    line(
      tripod,
      wood,
      0.026,
      [
        [x, 0.024, z],
        [x * 0.2, 0.301, z * 0.2],
      ],
      satin,
      false,
    )
    line(
      tripod,
      gold,
      0.029,
      [
        [x * 0.665, 0.13, z * 0.665],
        [x * 0.612, 0.155, z * 0.612],
      ],
      satin,
      false,
    )
    cylinder(tripod, navy, [x, 0.016, z], 0.034, 0.033, 0.042)
  }
  cylinder(tripod, navy, [0, 0.299, 0], 0.089, 0.053)
  cylinder(tripod, gold, [0, 0.347, 0], 0.037, 0.078, 0.044)
  const scope = joint(tripod, 0, 0.414, 0)
  scope.rotation.set(0, -0.39, -0.898, 'YXZ')
  cylinder(scope, navy, [0, -0.19, 0], 0.037, 0.141)
  cylinder(scope, gold, [0, -0.244, 0], 0.046, 0.029)
  cylinder(scope, ivory, [0, 0.042, 0], 0.094, 0.346, 0.067)
  cylinder(scope, navy, [0, -0.109, 0], 0.076, 0.058)
  cylinder(scope, gold, [0, 0.018, 0], 0.084, 0.046)
  cylinder(scope, navy, [0, 0.221, 0], 0.119, 0.069, 0.103)
  cylinder(scope, gold, [0, 0.259, 0], 0.122, 0.025)
  cylinder(scope, blue, [0, 0.273, 0], 0.103, 0.013)
  egg(scope, '#28618d', [0, 0.275, 0], [0.093, 0.022, 0.093], glass)
  egg(scope, '#adfbf0', [0.033, 0.295, 0.028], [0.023, 0.006, 0.013], shine)
  for (const s of [-1, 1]) egg(scope, gold, [0, -0.02, s * 0.076], [0.041, 0.041, 0.023], satin)
}

function flag(p: T.Group) {
  const stand = joint(p, 0.491, 0, -0.622)
  cylinder(stand, navy, [0, 0.033, 0], 0.053, 0.068, 0.07)
  cylinder(stand, ivory, [0, 0.312, 0], 0.015, 0.626)
  egg(stand, gold, [0, 0.641, 0], [0.032, 0.032, 0.032], satin)
  for (const s of [-1, 1]) {
    const flag = surface(21, 6, (u, v) => {
      const x = s === 1 ? u : 1 - u
      return [
        x * 0.336,
        0.528 + 0.014 * sin(x * PI * 2) + (v - 0.5) * 0.162 * (1 - x),
        0.055 * sin(x * PI * 2),
      ]
    })
    part(stand, flag, poppy, [0, 0, 0])
  }
  for (let i = 0; i < 2; i++) cylinder(stand, gold, [0, 0.451 + i * 0.151, 0], 0.024, 0.022)
}

function sign(p: T.Group) {
  const g = joint(p, 0.711, 0.004, 0.398)
  g.rotation.y = -0.209
  cylinder(g, wood, [0, 0.109, 0], 0.024, 0.213)
  cylinder(g, navy, [0, 0.018, 0], 0.043, 0.052, 0.056)
  round(g, gold, [0, 0.21, 0], [0.328, 0.199, 0.065], 0.032)
  round(g, navy, [0, 0.21, 0.022], [0.301, 0.171, 0.044], 0.022)
  for (const s of [-1, 1]) {
    line(
      g,
      mint,
      0.012,
      [
        [0.061 * s, 0.247, 0.045],
        [0.105 * s, 0.21, 0.045],
        [0.061 * s, 0.172, 0.045],
      ],
      shine,
    )
  }
  line(
    g,
    amber,
    0.012,
    [
      [0.023, 0.258, 0.045],
      [-0.023, 0.16, 0.045],
    ],
    shine,
  )
}

export function createPort() {
  const port = new T.Group()
  deck(port)
  jetty(port)
  telescope(port)
  flag(port)
  sign(port)
  for (const s of [-1, 1]) {
    lamp(port, s * 0.621, 0.665, 0.092)
  }
  // Collapse the prop-local transforms before batching this static model.
  port.updateMatrixWorld()
  const meshes: T.Mesh[] = []
  port.traverse((obj) => {
    if (obj instanceof T.Mesh) meshes.push(obj)
  })
  for (const m of meshes) if (m.parent !== port) port.attach(m)
  for (const c of [...port.children]) if (c instanceof T.Group) port.remove(c)
  bundle(port)
  return port
}
