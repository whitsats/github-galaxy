import * as T from 'three'

// Local boot coordinates, +Z towards the toe. The recessed centre is cooler
// than the powder pushed up at the lip. Alpha lets the snow grain show through.
export function bootPrint() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const blue = new T.Color('#5181ad'),
    powder = new T.Color('#ffffff')
  const vertex = (x: number, z: number, color: T.Color, alpha: number) => {
    positions.push(x, 0, z)
    colors.push(color.r, color.g, color.b, alpha)
  }
  function pad(z: number, halfWidth: number, length: number) {
    const center = positions.length / 3
    vertex(0, z, blue, 0.38)
    const n = 16
    const rounded = (v: number) => Math.sign(v) * Math.abs(v) ** 0.59
    for (const r of [0.78, 0.93, 1.12, 1.25]) {
      const first = positions.length / 3
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n
        const x = halfWidth * rounded(Math.sin(a)) * r
        const y = length * rounded(Math.cos(a)) * r
        const shade = 0.5 + 0.28 * Math.sin(a) - 0.3 * Math.cos(a)
        const opacity = r < 1 ? 0.37 + 0.33 * shade : r > 1.2 ? 0 : 0.46 * (1 - shade)
        vertex(x, z + y, r < 1 ? blue : powder, opacity)
        const j = first + i,
          k = first + ((i + 1) % n)
        if (first === center + 1) indices.push(center, j, k)
        else indices.push(j - n, j, k, j - n, k, k - n)
      }
    }
  }
  pad(0.079, 0.136, 0.12)
  pad(-0.133, 0.112, 0.064)
  for (const z of [0.044, 0.117]) {
    const i = positions.length / 3
    for (const x of [-0.094, 0.094]) {
      vertex(x, z - 0.009, powder, 0.36)
      vertex(x, z + 0.009, powder, 0.36)
    }
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Both walkers share a bounded trail in planet space. Age only affects the
// per-instance alpha, so an idle scene never resubmits the footprint geometry.
const capacity = 24
export class SnowTrail extends T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial> {
  private readonly born = new T.InstancedBufferAttribute(new Float32Array(capacity), 1)
  private readonly stamp = new T.Object3D()
  private readonly across = new T.Vector3()
  private readonly forward = new T.Vector3()
  private readonly groundNormal = new T.Vector3()
  private cursor = 0
  private lastStep = -Infinity

  constructor() {
    super(
      bootPrint(),
      new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
      capacity,
    )
    this.count = 0
    this.frustumCulled = false
    this.raycast = () => {}
    this.geometry.setAttribute('born', this.born)
    this.material.onBeforeCompile = (shader) => {
      shader.uniforms.uNow = this.now
      shader.vertexShader =
        'attribute float born; uniform float uNow;\n' +
        shader.vertexShader.replace(
          '#include <color_vertex>',
          '#include <color_vertex>\nvColor.a *= 1. - smoothstep(4., 9., uNow - born);',
        )
    }
  }

  private readonly now = { value: 0 }

  updateTrail(time: number, active: boolean) {
    this.now.value = time
    if (!active || time - this.lastStep > 9) {
      this.count = 0
      this.cursor = 0
    }
    this.visible = this.count > 0
  }

  step(walker: T.Group, leg: T.Group, probe: (direction: T.Vector3) => number, now: number) {
    const m = this.stamp
    const n = m.position
      .set(0, -0.408, 0.053)
      .applyQuaternion(leg.quaternion)
      .add(leg.position)
      .multiplyScalar(walker.scale.x)
      .applyQuaternion(walker.quaternion)
      .add(walker.position)
      .normalize()
    const height = probe(n)
    if (height < 1.005) return
    // Probe the toe and side as well as the centre. Fit the sole to the local
    // slope once at touchdown, leaving the mark fixed to the turning planet.
    const sample = (point: T.Vector3) => {
      point.applyQuaternion(walker.quaternion).add(n).normalize()
      point.multiplyScalar(probe(point)).addScaledVector(n, -height)
    }
    sample(this.across.set(0.014, 0, 0))
    sample(this.forward.set(0, 0, 0.018))
    this.groundNormal.crossVectors(this.forward, this.across).normalize()
    this.across.crossVectors(this.groundNormal, this.forward).normalize()
    m.position.multiplyScalar(height + 0.0012)
    m.matrix.makeBasis(this.across, this.groundNormal, this.forward.normalize())
    m.quaternion.setFromRotationMatrix(m.matrix)
    m.rotateY(leg.rotation.y)
    m.scale.copy(walker.scale)
    m.updateMatrix()
    this.setMatrixAt(this.cursor, m.matrix)
    this.lastStep = now
    this.born.setX(this.cursor, now)
    this.born.needsUpdate = this.instanceMatrix.needsUpdate = true
    this.cursor = (this.cursor + 1) % capacity
    this.count = Math.min(capacity, this.count + 1)
  }
}
