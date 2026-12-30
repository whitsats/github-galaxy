import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Regions } from './regions'

export type Point = [number, number, number]
export const ecoTag = { canopy: 1, crystal: 2, smoke: 3, door: 8 } as const
type Finish = 'clay' | 'glass' | 'lamp' | 'shadow' | 'ceramic'
const { PI, sqrt } = Math

export function random(seed: number) {
  let n = seed >>> 0 || 123
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

// Collect the small shapes into a single indexed mesh per finish. Keep smooth
// normals and color gradients on each piece without a draw call for every leaf.
class Batch {
  p: number[] = []
  n: number[] = []
  c: number[] = []
  i: number[] = []
  private tags?: [number, number, number][]
  push(g: T.BufferGeometry, m: T.Matrix4, color: string, tag: number) {
    const pos = g.getAttribute('position'),
      normal = g.getAttribute('normal')
    const col = g.getAttribute('color')
    const base = this.p.length / 3
    if (tag) (this.tags ??= []).push([base, base + pos.count, tag])
    const v = new T.Vector3(),
      n = new T.Vector3()
    const normalM = new T.Matrix3().getNormalMatrix(m),
      c = new T.Color(color)
    for (let j = 0; j < pos.count; j++) {
      v.fromBufferAttribute(pos, j).applyMatrix4(m)
      n.fromBufferAttribute(normal, j).applyMatrix3(normalM).normalize()
      this.p.push(v.x, v.y, v.z)
      this.n.push(n.x, n.y, n.z)
      const shade = 0.82 + 0.18 * normal.getY(j)
      const red = c.r * shade,
        green = c.g * shade,
        blue = c.b * (0.97 + 0.03 * shade)
      if (col) this.c.push(red * col.getX(j), green * col.getY(j), blue * col.getZ(j), col.getW(j))
      else this.c.push(red, green, blue)
    }
    if (g.index) for (let j = 0; j < g.index.count; j++) this.i.push(g.index.getX(j) + base)
    else for (let j = 0; j < pos.count; j++) this.i.push(base + j)
  }
  mesh(kind: Finish) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, kind === 'shadow' ? 4 : 3))
    if (this.tags) {
      // Raw bytes survive the worker round trip without normalized attribute flags.
      const tags = new Uint8Array(this.p.length / 3)
      for (const [start, end, tag] of this.tags) tags.fill(tag, start, end)
      g.setAttribute('ecoTag', new T.BufferAttribute(tags, 1))
    }
    g.setIndex(this.i)
    const mat =
      kind === 'shadow' || kind === 'lamp'
        ? new T.MeshBasicMaterial({
            vertexColors: true,
            transparent: kind === 'shadow',
            depthWrite: kind !== 'shadow',
          })
        : new T.MeshStandardMaterial({
            vertexColors: true,
            roughness: kind === 'glass' ? 0.19 : kind === 'ceramic' ? 0.4 : 0.81,
          })
    return new T.Mesh(g, mat)
  }
}

// Increase curves on the visible canopy and archive at landing. Micro-details
// and the far side retain their smaller meshes.
const crown = new T.SphereGeometry(1, 30, 20)
const lobe = new T.SphereGeometry(1, 22, 16)
const fruit = new T.SphereGeometry(1, 13, 9)
const orb = new T.SphereGeometry(1, 20, 13)
const berry = new T.SphereGeometry(1, 14, 9)
const bead = new T.SphereGeometry(1, 9, 6)
const fleck = new T.SphereGeometry(1, 6, 4)
const globe = new T.SphereGeometry(1, 24, 16)
const unit = new T.Vector3(1, 1, 1)
export class Kit {
  regions?: Regions
  readonly obstacles: { center: T.Vector3; radius: number }[] = []
  block(radius: number) {
    const center = new T.Vector3().setFromMatrixPosition(this.frame).normalize()
    this.obstacles.push({ center, radius: radius * this.frame.getMaxScaleOnAxis() })
  }
  blockAt(local: Point, radius: number) {
    const center = new T.Vector3(...local).applyMatrix4(this.frame).normalize()
    this.obstacles.push({ center, radius: radius * this.frame.getMaxScaleOnAxis() })
  }
  // Available local-unit radius at current frame before touching any existing obstacle.
  clearRadius(margin = 0.006) {
    const scale = this.frame.getMaxScaleOnAxis()
    if (scale <= 1e-6) return 0
    const center = new T.Vector3().setFromMatrixPosition(this.frame).normalize()
    let room = Infinity
    for (const ob of this.obstacles) {
      const gap = center.distanceTo(ob.center) - ob.radius - margin
      if (gap < room) room = gap
    }
    return room / scale
  }
  batches = new Map<Finish, Batch>()
  tag = 0
  frame = new T.Matrix4()
  close = false
  rnd: () => number
  constructor(seed: number) {
    this.rnd = random(seed)
  }
  at(p: T.Vector3, size: number, shadow = 0, twist = 0, pitch = 0) {
    this.close = p.y > 0.385 && p.z >= -0.025
    const y = p.clone().normalize()
    const z = new T.Vector3(1, 0, 0).cross(y).normalize()
    const x = y.clone().cross(z)
    this.frame.makeBasis(x, y, z).setPosition(p)
    if (shadow) this.shadow(shadow * size)
    this.frame.multiply(new T.Matrix4().makeRotationY(twist)).multiply(new T.Matrix4().makeRotationX(pitch))
    this.frame.scale(unit.clone().multiplyScalar(size))
  }
  place(x: number, y: number, size: number, shadow = 0, radius = 1, twist = 0, pitch = 0) {
    this.at(
      new T.Vector3(x, y, sqrt(Math.max(0, 1 - x * x - y * y))).normalize().multiplyScalar(radius),
      size,
      shadow,
      twist,
      pitch,
    )
  }
  add(
    g: T.BufferGeometry,
    color: string,
    p: Point,
    scale: Point = [1, 1, 1],
    r: Point = [0, 0, 0],
    kind: Finish = 'clay',
  ) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(...r))
    m.scale(new T.Vector3(...scale)).setPosition(...p)
    if (!this.batches.has(kind)) this.batches.set(kind, new Batch())
    this.batches.get(kind)!.push(g, m.premultiply(this.frame), color, this.tag)
  }
  ball(c: string, p: Point, x: number, y = x, z = x, kind: Finish = 'clay', tilt = 0) {
    const sphere = this.close
      ? x > 0.106
        ? crown
        : x > 0.058
          ? lobe
          : x > 0.017
            ? fruit
            : bead
      : x > 0.27
        ? globe
        : x > 0.116
          ? orb
          : x > 0.041
            ? berry
            : x > 0.018
              ? bead
              : fleck
    this.add(sphere, c, p, [x, y, z], [0, 0, tilt], kind)
  }
  box(c: string, p: Point, size: Point, r = 0.012, tilt = 0, kind: Finish = 'clay') {
    this.add(
      new RoundedBoxGeometry(...size, r > 0.05 ? 3 : this.close && r >= 0.006 ? 2 : 1, r),
      c,
      p,
      [1, 1, 1],
      [0, 0, tilt],
      kind,
    )
  }
  drum(
    c: string,
    p: Point,
    top: number,
    bottom: number,
    height: number,
    kind: Finish = 'clay',
    sides = bottom < 0.055 ? 9 : bottom < 0.13 ? 13 : 18,
  ) {
    this.add(
      new T.CylinderGeometry(
        top,
        bottom,
        height,
        this.close ? Math.max(sides, bottom > 0.13 ? 40 : bottom > 0.033 ? 20 : 12) : sides,
      ),
      c,
      p,
      undefined,
      undefined,
      kind,
    )
  }
  ring(c: string, p: Point, radius: number, thickness: number, face = false) {
    this.add(
      new T.TorusGeometry(
        radius,
        thickness,
        this.close ? 10 : 6,
        this.close ? (radius > 0.12 ? 48 : 30) : 22,
      ),
      c,
      p,
      undefined,
      [face ? 0 : PI / 2, 0, 0],
      'ceramic',
    )
  }
  shadow(radius: number) {
    const g = new T.RingGeometry(0.0001, 1, 10, 4)
    const p = g.getAttribute('position'),
      alpha: number[] = []
    const arr = [0.62, 0.44, 0.22, 0.055, 0]
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j),
        y = p.getY(j)
      const len = Math.hypot(x, y)
      p.setZ(j, -radius * len ** 2 * 0.51)
      alpha.push(1, 1, 1, arr[Math.round(len * 4)]!)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(alpha, 4))
    // A slight offset prevents z-fighting on the irregular surface.
    this.add(g, '#34213e', [0.078 * radius, 0.013, 0], [radius, radius, radius], [-PI / 2, 0, 0], 'shadow')
  }
  finish(group: T.Group) {
    if (this.obstacles.length) group.userData.obstacles = this.obstacles
    for (const [kind, batch] of this.batches) group.add(batch.mesh(kind))
    return group
  }
}
