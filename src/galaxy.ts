import * as T from 'three'
import { shadeCreases, finishTerrain } from './finishes'
import { createPlanet } from './planets'
import { seedOf, themeOf, type Repo } from './model'
import { Regions } from './regions'

export function release(root: T.Object3D) {
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  root.traverse((obj) => {
    if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Line) {
      obj.geometry.dispose()
      for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m)
    }
  })
  materials.forEach((m) => {
    if (m.userData.shared) return
    for (const v of Object.values(m)) if (v instanceof T.Texture && !v.userData.shared) textures.add(v)
    m.dispose()
  })
  textures.forEach((texture) => texture.dispose())
}
let cachedGlow: T.CanvasTexture | null = null
export function glowTexture() {
  if (cachedGlow) return cachedGlow
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.42, '#ffffff99')
  g.addColorStop(0.63, '#ffffff3b')
  g.addColorStop(0.85, '#ffffff0a')
  g.addColorStop(1, '#ffffff00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new T.CanvasTexture(c)
  tex.userData.shared = true
  cachedGlow = tex
  return tex
}
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export function at(base: T.Group, obj: T.Object3D, direction: T.Vector3, scale: number, r = 1) {
  const normal = direction.normalize()
  obj.quaternion.setFromUnitVectors(v(0, 1, 0), normal)
  obj.position.copy(normal).multiplyScalar(r)
  obj.scale.setScalar(scale)
  base.add(obj)
  return obj
}
export function buildPlanet(r: Repo) {
  const seed = seedOf(r.url),
    theme = themeOf(r)
  const regions = r.languages.length ? new Regions(r, theme, seed) : undefined
  const planet = r.isEmpty ? new T.Group() : createPlanet(theme, seed, regions)
  if (r.isEmpty) {
    planet.add(
      new T.Mesh(
        new T.SphereGeometry(1, 64, 40),
        new T.MeshStandardMaterial({ color: '#afb6d4', roughness: 0.99 }),
      ),
    )
    for (let i = 0; i < 12; i++)
      at(
        planet,
        new T.Mesh(
          new T.TorusGeometry(1, 0.12, 8, 30).rotateX(-Math.PI / 2),
          new T.MeshStandardMaterial({ color: '#adb4ce' }),
        ),
        v(Math.sin(i * 12), Math.cos(i * 81), Math.sin(i * 23)),
        0.06 + 0.08 * (i % 3),
        0.99,
      )
  }
  if (!r.isEmpty) {
    shadeCreases(planet)
    finishTerrain(planet, theme)
  }
  if (r.isFork) {
    const ring = new T.Mesh(
      new T.RingGeometry(1.34, 1.55, 100),
      new T.MeshStandardMaterial({ color: '#ffd883', side: T.DoubleSide, roughness: 0.39 }),
    )
    ring.rotation.set(1.29, 0.1, -0.3)
    planet.add(ring)
  }
  return planet
}

export function distantPlanet(c: string, c2: string) {
  const root = new T.Group()
  const g = new T.SphereGeometry(1, 48, 32)
  const p = g.getAttribute('position'),
    colors = []
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      t = 0.5 + 0.24 * Math.sin(y * 13) + 0.24 * Math.sin(24 * y) + 0.09 * Math.sin(53 * y)
    colors.push(...new T.Color(c).lerp(new T.Color(c2), t).toArray())
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  root.add(new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true })))
  for (const [size, thick] of [
    [1.3, 0.27],
    [1.61, 0.052],
    [1.73, 0.028],
  ]) {
    const ring = new T.Mesh(
      new T.RingGeometry(size, size + thick, 90),
      new T.MeshBasicMaterial({ color: c2, side: T.DoubleSide, transparent: true, opacity: 0.67 }),
    )
    ring.rotation.x = 1.32
    root.add(ring)
  }
  return root
}
export function luckyStar() {
  const s = new T.Shape()
  for (let i = 0; i <= 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 0.47 : 0.93
    if (!i) s.moveTo(0, r)
    else s.lineTo(r * Math.sin(a), r * Math.cos(a))
  }
  const g = new T.ExtrudeGeometry(s, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSize: 0.13,
    bevelThickness: 0.16,
    bevelSegments: 6,
  })
  g.center()
  return new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      color: '#ffcb51',
      emissive: '#bf5709',
      emissiveIntensity: 0.29,
      roughness: 0.46,
      metalness: 0.18,
    }),
  )
}
