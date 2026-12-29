import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'

// The archive is a DOM dialog and the WebGL canvas does not intercept drags.
// Project each actual model back to its keyboard-accessible button.
export function useMarker(id: string, target: T.Object3D, lift: number) {
  const point = useMemo(() => new T.Vector3(), [])
  useFrame(({ camera, size }) => {
    const button = document.getElementById(id)
    if (!button || !target.parent) return
    target.getWorldPosition(point)
    if (point.z <= 0) {
      button.style.visibility = 'hidden'
      return
    }
    target.parent.localToWorld(point.copy(target.position).multiplyScalar(1 + lift))
    point.project(camera)
    const transform =
      'translate3d(' +
      Math.round(((1 + point.x) * size.width) / 2) +
      'px,' +
      Math.round(((1 - point.y) * size.height) / 2) +
      'px,0)'
    if (button.style.transform !== transform) button.style.transform = transform
    button.style.visibility = 'visible'
  })
}
