import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { release } from './galaxy'
import { createAstronaut } from './mascots'

const size = 256

// Cards only own a 2D canvas and their current headshot. A single offscreen
// WebGL context lights and poses one reusable suit per trim colour.
class Studio {
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1.16, 1.16, 1.16, -1.16, 0.1, 12)
  private suits = new Map<string, ReturnType<typeof createAstronaut>>()
  private renderer: T.WebGLRenderer
  private environment: T.WebGLRenderTarget

  constructor() {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
    if (!context) throw new Error('WebGL unavailable')
    this.renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
    this.renderer.setSize(size, size, false)
    const room = new RoomEnvironment()
    const pmrem = new T.PMREMGenerator(this.renderer)
    try {
      this.environment = pmrem.fromScene(room, 0.04, 0.1, 100, { size: 64 })
    } finally {
      room.dispose()
      pmrem.dispose()
    }
    this.scene.environment = this.environment.texture
    this.scene.environmentIntensity = 0.38
    const key = new T.DirectionalLight('#ffeccc', 2.15)
    key.position.set(-4, 6, 5)
    const rim = new T.DirectionalLight('#9ccaff', 2.7)
    rim.position.set(3, 2, -3)
    this.scene.add(key, rim, new T.HemisphereLight('#fff7ff', '#bac5fa', 1.3))
    this.camera.position.set(0, 1.72, 6)
    this.camera.lookAt(0, 1.02, 0)
  }

  private suit(trim: string) {
    const cached = this.suits.get(trim)
    if (cached) return cached
    const suit = createAstronaut(undefined, { trim, swappable: true })
    // Keep the stage's shared materials free of references to this temporary
    // renderer. Releasing the studio must not dispose the main cast's shaders.
    const copies = new Map<T.Material, T.Material>()
    suit.root.traverse((part) => {
      if (!(part instanceof T.Mesh) || !part.material.userData.shared) return
      const original = part.material
      if (!copies.has(original)) {
        const copy = original.clone()
        copy.userData.shared = false
        copies.set(original, copy)
      }
      part.material = copies.get(original)
    })
    this.suits.set(trim, suit)
    return suit
  }

  draw(
    card: CanvasRenderingContext2D,
    trim: string,
    avatar: T.Texture | undefined,
    t: number,
    weight: number,
  ) {
    if (this.renderer.getContext().isContextLost()) throw new Error('WebGL context lost')
    const suit = this.suit(trim)
    const reset = suit.setPortrait(avatar)
    suit.root.rotation.y = -0.11 + 0.2 * weight
    suit.update(t, weight ? 'wave' : 'idle', {
      pitch: 0.08,
      balance: -0.045,
      jump: 0,
      slope: 0,
      pace: 0,
      cycle: 0,
      actionWeight: weight,
    })
    this.scene.add(suit.root)
    try {
      this.renderer.render(this.scene, this.camera)
      card.globalCompositeOperation = 'copy'
      card.drawImage(this.renderer.domElement, 0, 0)
    } finally {
      this.scene.remove(suit.root)
      reset?.()
    }
  }

  dispose() {
    for (const suit of this.suits.values()) release(suit.root)
    this.environment.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

let studio: Studio | undefined
let cards = 0
let teardown: number | undefined
const queue = new Set<FrameRequestCallback>()
let frame = 0

// A large roster should not synchronously create every suit during a page
// change. Static cards leave this queue until their avatar arrives or they wave.
function paintNext(time: number) {
  frame = 0
  const draw = queue.values().next().value
  if (!draw) return
  queue.delete(draw)
  draw(time)
  if (queue.size && !frame) frame = requestAnimationFrame(paintNext)
}

function invalidate(draw: FrameRequestCallback) {
  queue.add(draw)
  if (!frame) frame = requestAnimationFrame(paintNext)
}

type Props = { avatarUrl?: string; trim: string; active: boolean; fallback: ReactNode }

export default function CrewPortrait3D({ avatarUrl, trim, active, fallback }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const [portrait, setPortrait] = useState<{ url: string; map: T.Texture }>()
  const pose = useRef({ weight: 0, time: 0 })

  useEffect(() => {
    if (failed) return
    cards++
    clearTimeout(teardown)
    return () => {
      if (--cards) return
      // Keep the same context across filtering, paging and a quick return.
      teardown = window.setTimeout(() => {
        studio?.dispose()
        studio = undefined
      }, 5000)
    }
  }, [failed])

  useEffect(() => {
    if (!avatarUrl || failed) return
    let cancelled = false
    const texture = new T.TextureLoader().load(avatarUrl, (map) => {
      if (!cancelled) setPortrait({ url: avatarUrl, map })
    })
    return () => {
      cancelled = true
      texture.dispose()
    }
  }, [avatarUrl, failed])

  useEffect(() => {
    const card = canvas.current?.getContext('2d')
    if (failed) return
    if (!card) {
      setFailed(true)
      return
    }
    const avatar = portrait?.url === avatarUrl ? portrait?.map : undefined
    const motion = pose.current
    let last = 0
    const draw = (now: number) => {
      const dt = last ? Math.min(0.08, (now - last) / 1000) : 1 / 30
      if (dt < 1 / 32) return invalidate(draw)
      last = now
      motion.weight = T.MathUtils.clamp(motion.weight + (active ? 1 : -1) * dt * 5, 0, 1)
      motion.time = motion.weight ? motion.time + dt : 0
      try {
        studio ??= new Studio()
        studio.draw(card, trim, avatar, motion.time, motion.weight)
      } catch {
        setFailed(true)
        return
      }
      if (active || motion.weight) invalidate(draw)
    }
    invalidate(draw)
    return () => {
      queue.delete(draw)
    }
  }, [active, avatarUrl, failed, portrait, trim])

  return failed ? (
    fallback
  ) : (
    <canvas ref={canvas} className="crew-suit" aria-hidden="true" width={size} height={size} />
  )
}
