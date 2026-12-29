import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as T from 'three'
import type { Repo } from './model'
import { hasMiniature, rememberMiniature, stampName } from './portrait'

const size = 176

async function capture(gl: T.WebGLRenderer, scene: T.Scene, planet: T.Group) {
  // Clone transforms only. Geometry, materials and the environment map belong
  // to the main scene, so only the temporary color/depth target is disposable.
  const studio = new T.Scene(),
    world = planet.clone()
  studio.environment = scene.environment
  studio.environmentIntensity = scene.environmentIntensity
  world.rotation.set(0.13, -0.09, 0)
  const key = new T.DirectionalLight('#fff0d8', 2.3)
  key.position.set(-4, 6, 5)
  const rim = new T.DirectionalLight('#b6ceff', 2.6)
  rim.position.set(3, 1.6, -3)
  studio.add(world, key, rim, new T.HemisphereLight('#fff7f2', '#d1bfea', 1.4))
  const camera = new T.OrthographicCamera(-1.62, 1.62, 1.62, -1.62, 0.1, 20)
  camera.position.set(0, 0.04, 8)
  const target = new T.WebGLRenderTarget(size, size, { colorSpace: T.SRGBColorSpace, samples: 4 })
  const pixels = new Uint8Array(size * size * 4)
  try {
    const before = gl.getRenderTarget()
    try {
      gl.setRenderTarget(target)
      gl.render(studio, camera)
    } finally {
      // Restore before yielding to the next animation frame.
      gl.setRenderTarget(before)
    }
    await gl.readRenderTargetPixelsAsync(target, 0, 0, size, size, pixels)
  } finally {
    target.dispose()
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(size, size)
  // WebGL rows start at the bottom of the framebuffer.
  const stride = size * 4
  for (let i = 0; i < size; i++)
    image.data.set(pixels.subarray(i * stride, (i + 1) * stride), (size - 1 - i) * stride)
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL('image/webp', 0.92)
}

export function LiveMiniature({ planet, repo }: { planet: T.Group; repo: Repo }) {
  const gl = useThree((s) => s.gl),
    scene = useThree((s) => s.scene)
  useEffect(() => {
    if (!repo.bytes || repo.languages.length < 2) return
    const key = stampName(repo)
    if (hasMiniature(key)) return
    // Skip projects the traveler merely passes while browsing.
    const timer = setTimeout(() => {
      capture(gl, scene, planet)
        .then((src) => rememberMiniature(key, src))
        .catch(() => {
          // The static language thumbnail is still available after context loss.
        })
    }, 120)
    return () => clearTimeout(timer)
  }, [gl, scene, planet, repo])
  return null
}
