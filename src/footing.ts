import * as T from 'three'
import type { Theme } from './model'
import { edge, surface } from './planets'

// Both walking and guided visits use these points in camera space.
export function walkerSpot(theme: Theme, pilot: boolean, out = new T.Vector3()) {
  const ice = theme === 'ice'
  const x = ice ? (pilot ? 0.186 : -0.09) : pilot ? 0.281 : 0.114
  const y = ice ? (pilot ? 0.569 : 0.654) : pilot ? 0.726 : 0.682
  return out.set(x, y, Math.sqrt(1 - x * x - y * y))
}

// The landscape is made of strips of longitude. Each radial ray only needs
// the triangles in one strip, even when the planet fills the screen.
export function terrainProbe(planet: T.Group, theme: Theme, empty: boolean) {
  const forest = theme === 'forest'
  const shells = planet.children.slice(0, forest ? 5 : 3) as T.Mesh<T.BufferGeometry>[]
  const beam = new T.Ray()
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone(),
    hit = a.clone()
  const deck = surface('forest', 0.45, edge('forest', 0.45))
  const across = new T.Vector3(1, 0, 0).cross(deck).normalize()
  const bridge = new T.Matrix4()
    .makeBasis(deck.clone().cross(across), deck, across)
    .multiply(new T.Matrix4().makeRotationY(-0.12))
    .invert()
  return function at(n: T.Vector3) {
    if (empty) return 1
    const bearing = Math.atan2(forest ? n.y : n.x, n.z)
    beam.direction.copy(n)
    let r = 0
    for (const { geometry } of shells) {
      const positions = geometry.attributes.position
      const index = geometry.index!
      const cols = geometry.userData.columns,
        span = index.count / cols
      const base = Math.floor(((1 + bearing / (Math.PI * 2)) % 1) * cols) * span
      for (let i = base; i < base + span; i += 3) {
        a.fromBufferAttribute(positions, index.getX(i))
        b.fromBufferAttribute(positions, index.getX(i + 1))
        c.fromBufferAttribute(positions, index.getX(i + 2))
        if (beam.intersectTriangle(a, b, c, false, hit)) {
          r = Math.max(r, hit.length())
          break
        }
      }
    }
    if (forest && n.dot(deck) > 0.957) {
      const local = hit.copy(n).applyMatrix4(bridge)
      const x = local.x / local.y,
        z = local.z / local.y
      if (Math.abs(x) < 0.225 && Math.abs(z) < 0.134) {
        const deckHeight = (1.103 - 1.87 * x * x) / local.y
        const falloff = 1 - T.MathUtils.smoothstep(Math.abs(z), 0.106, 0.134)
        r += Math.max(0, deckHeight - r) * falloff
      }
    }
    return r || 1
  }
}
