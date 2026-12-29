import { useMemo, useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { glowTexture, release, v } from './galaxy'
import { createCritter } from './critters'
import type { locals } from './sites'
function Friend({
  data,
  reduce,
  focus,
}: {
  data: ReturnType<typeof locals>[number]
  reduce: boolean
  focus: boolean
}) {
  const model = useMemo(() => {
    const obj = createCritter(data.name)
    obj.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.castShadow = true
        m.receiveShadow = true
      }
    })
    return obj
  }, [data.name])
  useEffect(() => () => release(model), [model])
  const base = useRef<T.Group>(null!)
  const frame = useMemo(
    () => ({ q: new T.Quaternion(), n: v(), x: v(), z: v(), basis: new T.Matrix4() }),
    [],
  )
  useFrame(({ clock }) => {
    const t = reduce ? 0 : clock.elapsedTime + data.dir.x * 8
    const { n, q, x, z, basis } = frame
    n.copy(data.dir)
    n.x += reduce ? 0 : 0.012 * Math.sin(t * 0.78)
    n.normalize()
    base.current.position.copy(n).multiplyScalar(data.floor)
    // Keep feet on the tangent plane, with the face turned toward the visitor.
    q.copy(base.current.parent!.quaternion)
    n.applyQuaternion(q)
    z.set(1, 0, 0).cross(n).normalize()
    x.crossVectors(n, z)
    base.current.quaternion.setFromRotationMatrix(basis.makeBasis(x, n, z)).premultiply(q.invert())
    model.rotation.set(
      -Math.min(0.82, Math.max(0, n.z * 0.84)) + Math.sin(t * 2) * 0.028,
      -n.x * 0.48 + Math.sin(t * 0.87) * 0.17,
      Math.cos(t * 1.65) * 0.048,
    )
    model.position.y = reduce ? 0 : 0.03 * Math.abs(Math.sin(t * 3.4))
  })
  return (
    <group ref={base} scale={data.scale * (focus ? 1 : 1.03)}>
      <Contact size={1.6} opacity={0.5} plane />
      <primitive object={model} />
    </group>
  )
}
export function Friends({
  cluster,
  reduce,
  focus,
}: {
  cluster: ReturnType<typeof locals>
  reduce: boolean
  focus: boolean
}) {
  return (
    <>
      {cluster.slice(0, focus ? 8 : 3).map((d) => (
        <Friend key={d.name} data={d} reduce={reduce} focus={focus} />
      ))}
    </>
  )
}
export function Contact({
  size,
  plane = false,
  opacity = 0.53,
}: {
  size: number
  plane?: boolean
  opacity?: number
}) {
  const map = useMemo(glowTexture, [])
  useEffect(() => () => map.dispose(), [map])
  return (
    <mesh
      rotation-x={plane ? -Math.PI / 2 : 0}
      position-y={plane ? 0.01 : 0}
      scale={[size, size * (plane ? 0.93 : 0.38), 1]}
    >
      <planeGeometry />
      <meshBasicMaterial transparent opacity={opacity} map={map} color="#241231" depthWrite={false} />
    </mesh>
  )
}
export { Records } from './TimelineLandmarks'
