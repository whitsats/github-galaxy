import * as T from 'three'
import { glowTexture } from './galaxy'

// One unlit, depth-tested batch per ground plane. Each quad carries its own
// opacity so that a lifting boot can fade without affecting the other foot.
export class ContactShadows extends T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> {
  private readonly foot = new T.Vector3()
  private fixed = 0
  private spots = 0

  constructor(capacity: number) {
    const geometry = new T.BufferGeometry()
    const positions = new T.BufferAttribute(new Float32Array(capacity * 12), 3)
    const colors = new T.BufferAttribute(new Float32Array(capacity * 16).fill(1), 4)
    const uv: number[] = []
    const indices: number[] = []
    for (let i = 0; i < capacity; i++) {
      const j = i * 4
      uv.push(0, 0, 1, 0, 1, 1, 0, 1)
      indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
    }
    geometry.setAttribute('position', positions.setUsage(T.DynamicDrawUsage))
    geometry.setAttribute('color', colors.setUsage(T.DynamicDrawUsage))
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setIndex(indices)
    geometry.setDrawRange(0, 0)
    super(
      geometry,
      new T.MeshBasicMaterial({
        color: '#201636',
        map: glowTexture(),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.raycast = () => {}
    this.frustumCulled = false
    this.renderOrder = -1
  }

  spot(x: number, z: number, rx: number, rz: number, opacity: number, y = 0.019) {
    if (opacity <= 0.002) return
    const { position, color } = this.geometry.attributes
    const i = 4 * this.spots++
    position.setXYZ(i, x - rx, y, z + rz)
    position.setXYZ(i + 1, x + rx, y, z + rz)
    position.setXYZ(i + 2, x + rx, y, z - rz)
    position.setXYZ(i + 3, x - rx, y, z - rz)
    for (let j = 0; j < 4; j++) color.setW(i + j, opacity)
  }

  suit(legs: T.Group[], x: number, z: number, yaw: number, size: number, lift = 0, slope = 0) {
    if (size < 0.001) return
    const altitude = Math.max(0, lift / size)
    const radius = size * (0.78 + 0.12 * Math.min(1, altitude))
    this.spot(x, z, radius, radius * 0.84, 0.5 / (1 + 2.8 * altitude))
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    for (const leg of legs) {
      // Sole centre in the astronaut's frame, before heading and ground tilt.
      const sole = this.foot.set(0, -0.408, 0.053).applyQuaternion(leg.quaternion).add(leg.position)
      const clearance = altitude + sole.y - (slope * leg.position.x) / 0.376
      const weight = 1 - T.MathUtils.smoothstep(clearance, 0.006, 0.14)
      this.spot(
        x + size * (c * sole.x + s * sole.z),
        z + size * (c * sole.z - s * sole.x),
        size * 0.29,
        size * 0.31,
        0.76 * weight,
      )
    }
  }

  // The immutable prefix contains the cabin, bench, planters and fixtures.
  commit(freeze = false) {
    if (freeze) this.fixed = this.spots
    this.geometry.setDrawRange(0, this.spots * 6)
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.color.needsUpdate = true
    this.spots = this.fixed
  }
}
