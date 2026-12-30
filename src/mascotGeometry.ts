import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type XYZ = [number, number, number]
export const matte = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.83 })
export const satin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.37, metalness: 0.075 })
export const brass = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.52 })
export const glass = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.17,
  metalness: 0.29,
  envMapIntensity: 1.45,
})
export const shine = new T.MeshBasicMaterial({ vertexColors: true })

// These materials are shared across the cast and live for the renderer's lifetime.
for (const material of [matte, satin, brass, glass, shine]) material.userData.shared = true

export function joint(parent: T.Group, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

// A shared outline for the port compass, enamel insignia and roof ornament.
export function starShape(radius: number, points = 4, inset = 0.36) {
  const shape = new T.Shape()
  shape.moveTo(0, radius)
  for (let i = 1; i < 2 * points; i++) {
    const a = (i * Math.PI) / points
    const r = i % 2 ? radius * inset : radius
    shape.lineTo(r * Math.sin(a), r * Math.cos(a))
  }
  shape.closePath()
  return shape
}

export function part(
  parent: T.Group,
  geo: T.BufferGeometry,
  color: string | null,
  pos: XYZ,
  mat: T.Material = matte,
) {
  if (color) {
    const c = new T.Color(color)
    const n = geo.getAttribute('position').count
    const a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(a, i * 3)
    geo.setAttribute('color', new T.BufferAttribute(a, 3))
  }
  const m = new T.Mesh(geo, mat)
  m.position.set(...pos)
  parent.add(m)
  return m
}

export function egg(
  parent: T.Group,
  color: string,
  center: XYZ,
  size: XYZ,
  mat: T.Material = matte,
  tilt = 0,
) {
  const radius = Math.max(...size)
  const steps = radius > 0.29 ? 48 : radius > 0.13 ? 24 : radius > 0.055 ? 16 : radius > 0.021 ? 10 : 6
  const geo = new T.SphereGeometry(1, steps, (steps * 2) / 3)
  geo.scale(...size)
  const mesh = part(parent, geo, color, center, mat)
  mesh.rotation.z = tilt
  return mesh
}

export function line(
  parent: T.Group,
  color: string,
  r: number,
  nodes: XYZ[],
  mat: T.Material = matte,
  caps = true,
) {
  const curve = new T.CatmullRomCurve3(nodes.map((p) => new T.Vector3(...p)))
  const geo = new T.TubeGeometry(curve, nodes.length * 4, r, r > 0.014 ? 12 : 7)
  part(parent, geo, color, [0, 0, 0], mat)
  if (caps) {
    egg(parent, color, nodes[0], [r, r, r], mat)
    egg(parent, color, nodes[nodes.length - 1], [r, r, r], mat)
  }
}

// Static parts share draw calls. Animated joints keep their own local transforms.
export function bundle(parent: T.Group) {
  const bins = new Map<T.Material, T.Mesh[]>()
  for (const m of parent.children) {
    if (m instanceof T.Group) bundle(m)
    if (!(m instanceof T.Mesh) || !m.material.vertexColors) continue
    if (!bins.has(m.material)) bins.set(m.material, [])
    bins.get(m.material)!.push(m)
  }
  for (const [material, meshes] of bins) {
    if (meshes.length === 1) continue
    const parts = meshes.map((m) => {
      m.updateMatrix()
      const geo = m.geometry.applyMatrix4(m.matrix)
      geo.deleteAttribute('uv')
      if (!geo.index) geo.setIndex(Array.from({ length: geo.getAttribute('position').count }, (_, i) => i))
      parent.remove(m)
      return geo
    })
    const geo = mergeGeometries(parts)
    for (const g of parts) g.dispose()
    parent.add(new T.Mesh(geo, material))
  }
}

// Flatten fixed subassemblies (e.g. both portholes) before grouping by finish.
// Preserved joints stay independently movable.
export function collapseStatic(group: T.Group, preserve: Set<T.Object3D> = new Set()) {
  group.updateMatrixWorld()
  const meshes: T.Mesh[] = []
  group.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return
    let cur: T.Object3D | null = obj
    while (cur && cur !== group) {
      if (preserve.has(cur)) return
      cur = cur.parent
    }
    meshes.push(obj)
  })
  for (const m of meshes) if (m.parent !== group) group.attach(m)
  for (const c of [...group.children]) if (c instanceof T.Group && !preserve.has(c)) group.remove(c)
  bundle(group)
}

// A grid on a curved surface, optionally painted per vertex.
export function surface(
  cols: number,
  rows: number,
  sample: (u: number, v: number) => XYZ,
  paint?: (x: number, y: number, z: number, u: number, v: number) => T.Color,
) {
  const geo = new T.BufferGeometry()
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        v = j / rows
      const p = sample(u, v)
      vertices.push(...p)
      if (paint) colors.push(...paint(...p, u, v).toArray())
      if (i && j) {
        const d = j * (cols + 1) + i,
          a = d - cols - 2
        indices.push(a, a + 1, d, a, d, d - 1)
      }
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  if (paint) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  // Smooth a wrapped seam without welding the vertices of an open bill.
  const p = geo.getAttribute('position'),
    n = geo.getAttribute('normal')
  const a = new T.Vector3(),
    b = new T.Vector3()
  for (let j = 0; j <= rows; j++) {
    const l = j * (cols + 1),
      r = l + cols
    if (a.fromBufferAttribute(p, l).distanceToSquared(b.fromBufferAttribute(p, r)) > 1e-10) continue
    a.fromBufferAttribute(n, l).add(b.fromBufferAttribute(n, r)).normalize()
    n.setXYZ(l, a.x, a.y, a.z)
    n.setXYZ(r, a.x, a.y, a.z)
  }
  return geo
}
