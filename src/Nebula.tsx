import { catmull3D, clamp, projectGalaxy, type GalaxyCamera } from './galaxy3d'
import type { Theme } from './model'

type Cloud = {
  gx: number
  gy: number
  gz: number
  r: number
  alpha: number
  stamp: number
  dark: boolean
  spinFactor: number
}

type HeroStar = {
  gx: number
  gy: number
  gz: number
  r: number
  tint: string
  phase: number
  spinFactor: number
}

type GalaxyData = {
  seed: number
  clouds: Cloud[]
  // Packed Float32Arrays for zero-GC 60fps star projection
  starCount: number
  starGx: Float32Array
  starGy: Float32Array
  starGz: Float32Array
  starSize: Float32Array
  starAlpha: Float32Array
  starSpin: Float32Array
  starPhase: Float32Array
  starColor: Uint8Array
  heroes: HeroStar[]
}

const STAR_COLORS = ['#fff2d6', '#ffdca4', '#82e4ff', '#e4e0ff', '#ffbee9', '#c2d8ff'] as const

const STAMP_PALETTE = [
  '#273fa6', // 0: deep royal outer disc
  '#2482ea', // 1: sapphire spiral arm ridge
  '#745ef0', // 2: luminous galaxy violet
  '#9e4cd4', // 3: orchid nebula
  '#f07ec2', // 4: H-II rose-magenta knot
  '#f5a77d', // 5: warm inner arm apricot
  '#ffaa55', // 6: golden galactic bulge
  '#06071c', // 7: dark interstellar dust lane
  '#fff4dc', // 8: blazing white-gold nucleus
] as const

let cachedStamps: HTMLCanvasElement[] | undefined
let cachedGalaxy: GalaxyData | undefined
let cachedDeepSpace: { key: string; canvas: HTMLCanvasElement } | undefined

function makeStamp(hex: string, coreWeight = 0.42): HTMLCanvasElement {
  const size = 64
  const c = document.createElement('canvas')
  c.width = c.height = size
  // These tiny sprites also feed the CPU-rendered background.
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  const half = size / 2
  const g = ctx.createRadialGradient(half, half, 0, half, half, half)
  g.addColorStop(0, hex + 'ff')
  g.addColorStop(coreWeight * 0.65, hex + 'b8')
  g.addColorStop(coreWeight, hex + '68')
  g.addColorStop(0.72, hex + '1e')
  g.addColorStop(1, hex + '00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return c
}

function getStamps(): HTMLCanvasElement[] {
  if (!cachedStamps) {
    cachedStamps = STAMP_PALETTE.map((hex, i) =>
      makeStamp(hex, i === 8 ? 0.34 : i === 7 ? 0.52 : 0.44),
    )
  }
  return cachedStamps
}

function buildGalaxyData(seed: number): GalaxyData {
  if (cachedGalaxy?.seed === seed) return cachedGalaxy

  let s = (seed ^ 0x9e3779b9) >>> 0
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  const normal = () => rnd() + rnd() + rnd() + rnd() - 2

  // Trailing spiral arm angle: increases outward (matches chronological repo spiral).
  const armAngle = (r: number, arm: number) =>
    0.34 + r * 2.55 + Math.sin(r * 5.1) * 0.14 + arm * Math.PI

  const clouds: Cloud[] = []

  // 1. Broad soft ambient halo clouds framing the galactic disc
  for (let i = 0; i < 42; i++) {
    const r = 0.25 + rnd() ** 0.85 * 1.25
    const a = rnd() * Math.PI * 2
    clouds.push({
      gx: Math.cos(a) * r,
      gy: normal() * 0.055,
      gz: Math.sin(a) * r,
      r: 0.24 + rnd() * 0.28,
      alpha: 0.036 * Math.min(1, (1.55 - r) / 0.55),
      stamp: i % 2 === 0 ? 0 : 2,
      dark: false,
      spinFactor: 0.72,
    })
  }

  // 2. Primary + secondary spiral arm luminous clouds (continuous from bar tips to outer rim)
  for (let i = 0; i < 390; i++) {
    const primary = i < 290
    const arm = primary ? i % 2 : (i % 2) + 0.5
    const r = primary ? 0.11 + rnd() ** 1.02 * 1.24 : 0.22 + rnd() ** 1.02 * 1.02
    const spread = primary ? 0.13 + r * 0.11 : 0.2 + r * 0.13
    const a = armAngle(r, arm) + normal() * spread
    const gy = normal() * (0.044 * Math.exp(-r * 0.9) + 0.02)
    const fade = Math.min(1, (1.42 - r) / 0.42, (r + 0.06) / 0.22)
    const pick = rnd()
    const stamp =
      r < 0.28 && pick < 0.36
        ? 5
        : pick < 0.3
          ? 1
          : pick < 0.62
            ? 2
            : pick < 0.8
              ? 3
              : pick < 0.93
                ? 4
                : 0
    clouds.push({
      gx: Math.cos(a) * r,
      gy,
      gz: Math.sin(a) * r,
      r: (primary ? 0.08 : 0.07) + rnd() * (primary ? 0.145 : 0.115),
      alpha: (primary ? 0.072 : 0.046) * fade * (0.74 + 0.26 * Math.sin(r * 11)),
      stamp,
      dark: false,
      spinFactor: 1,
    })
  }

  // 3. Rotating warm galactic bar + inner bulge clouds (delicate golden core, never overexposed)
  for (let i = 0; i < 42; i++) {
    const along = (rnd() - 0.5) * 0.44
    const across = normal() * 0.042
    const barAng = 0.34
    const gx = along * Math.cos(barAng) - across * Math.sin(barAng)
    const gz = along * Math.sin(barAng) + across * Math.cos(barAng)
    const r = Math.hypot(gx, gz)
    const gy = normal() * 0.048 * Math.max(0.22, 1 - r * 2.4)
    clouds.push({
      gx,
      gy,
      gz,
      r: 0.06 + rnd() * 0.085,
      alpha: 0.032 * Math.max(0.25, 1 - r * 2.1),
      stamp: r < 0.12 ? 6 : 5,
      dark: false,
      spinFactor: 1,
    })
  }

  // 4. Interstellar dark dust lanes nestled along the inner concave edge of the primary arms
  for (let i = 0; i < 66; i++) {
    const arm = i % 2
    const r = 0.16 + rnd() ** 1.04 * 0.96
    const a = armAngle(r, arm) - 0.14 - rnd() * 0.11 + normal() * 0.055
    const gy = normal() * 0.016
    const fade = Math.min(1, (1.18 - r) / 0.36, (r - 0.1) / 0.15)
    clouds.push({
      gx: Math.cos(a) * r,
      gy,
      gz: Math.sin(a) * r,
      r: 0.06 + rnd() * 0.085,
      alpha: 0.3 * fade,
      stamp: 7,
      dark: true,
      spinFactor: 1,
    })
  }

  // 5. 5,000 true-3D stars (bulge + lush spiral arms + outer 3D halo)
  const bulgeN = 750
  const armN = 3600
  const haloN = 650
  const starCount = bulgeN + armN + haloN
  const starGx = new Float32Array(starCount)
  const starGy = new Float32Array(starCount)
  const starGz = new Float32Array(starCount)
  const starSize = new Float32Array(starCount)
  const starAlpha = new Float32Array(starCount)
  const starSpin = new Float32Array(starCount)
  const starPhase = new Float32Array(starCount)
  const starColor = new Uint8Array(starCount)

  let idx = 0
  // 5a. 3D ellipsoidal galactic bulge stars (swirl slightly faster near core)
  for (let i = 0; i < bulgeN; i++, idx++) {
    const r = 0.015 + rnd() ** 1.45 * 0.29
    const a = rnd() * Math.PI * 2
    const maxY = 0.145 * Math.sqrt(Math.max(0.05, 1 - (r / 0.31) ** 2))
    starGx[idx] = Math.cos(a) * r
    starGz[idx] = Math.sin(a) * r
    starGy[idx] = normal() * maxY * 0.62
    starSize[idx] = 0.7 + rnd() ** 3.6 * 1.65
    starAlpha[idx] = (0.28 + rnd() ** 1.8 * 0.68) * clamp(1.15 - r * 2.2, 0.32, 1)
    starSpin[idx] = 1.2 + (1 - r / 0.32) * 0.42
    starPhase[idx] = rnd() * Math.PI * 2
    starColor[idx] = rnd() < 0.55 ? 0 : 1
  }

  // 5b. Spiral arm stars (coherently rotating with the spiral arms)
  for (let i = 0; i < armN; i++, idx++) {
    const primary = i < 2750
    const arm = primary ? i % 2 : (i % 2) + 0.5
    const r = 0.09 + rnd() ** 0.94 * (primary ? 1.36 : 1.12)
    const scatter = (primary ? 0.065 + rnd() * 0.22 : 0.13 + rnd() * 0.3) * (0.72 + r * 0.35)
    const a = armAngle(r, arm) + normal() * scatter + (i % 11 === 0 ? 1.15 : 0)
    const radialJitter = normal() * 0.022
    const rr = Math.max(0.07, r + radialJitter)
    starGx[idx] = Math.cos(a) * rr
    starGz[idx] = Math.sin(a) * rr
    starGy[idx] = normal() * (0.04 * Math.exp(-rr * 0.95) + 0.02)
    starSize[idx] = 0.65 + rnd() ** 4.0 * 1.95
    starAlpha[idx] = (0.2 + rnd() ** 2.1 * 0.78) * Math.min(1, (1.52 - rr) / 0.46)
    starSpin[idx] = 0.97 + rnd() * 0.06
    starPhase[idx] = rnd() * Math.PI * 2
    starColor[idx] = rr < 0.22 ? 1 : i % 5 === 0 ? 4 : i % 3 === 0 ? 2 : 3
  }

  // 5c. 3D spherical outer halo stars (slower orbital drift above & below disc)
  for (let i = 0; i < haloN; i++, idx++) {
    const r = 0.22 + rnd() ** 0.8 * 1.38
    const a = rnd() * Math.PI * 2
    starGx[idx] = Math.cos(a) * r
    starGz[idx] = Math.sin(a) * r
    starGy[idx] = normal() * (0.11 + 0.08 * rnd())
    starSize[idx] = 0.55 + rnd() ** 3.8 * 1.4
    starAlpha[idx] = (0.14 + rnd() ** 2.1 * 0.54) * Math.min(1, (1.65 - r) / 0.55)
    starSpin[idx] = 0.52 + rnd() * 0.26
    starPhase[idx] = rnd() * Math.PI * 2
    starColor[idx] = rnd() < 0.7 ? 5 : 3
  }

  // Sort stars by color bucket once so Canvas fillStyle only switches 6 times per frame.
  const counts = new Uint32Array(STAR_COLORS.length)
  for (let i = 0; i < starCount; i++) counts[starColor[i]]++
  const offsets = new Uint32Array(STAR_COLORS.length)
  for (let c = 1; c < STAR_COLORS.length; c++) offsets[c] = offsets[c - 1] + counts[c - 1]
  const sGx = new Float32Array(starCount)
  const sGy = new Float32Array(starCount)
  const sGz = new Float32Array(starCount)
  const sSize = new Float32Array(starCount)
  const sAlpha = new Float32Array(starCount)
  const sSpin = new Float32Array(starCount)
  const sPhase = new Float32Array(starCount)
  const sColor = new Uint8Array(starCount)
  for (let i = 0; i < starCount; i++) {
    const c = starColor[i]
    const dst = offsets[c]++
    sGx[dst] = starGx[i]
    sGy[dst] = starGy[i]
    sGz[dst] = starGz[i]
    sSize[dst] = starSize[i]
    sAlpha[dst] = starAlpha[i]
    sSpin[dst] = starSpin[i]
    sPhase[dst] = starPhase[i]
    sColor[dst] = c
  }

  // 6. Bright 4-point diamond hero stars embedded along the 3D spiral arms
  const heroes: HeroStar[] = []
  for (let i = 0; i < 28; i++) {
    const arm = i % 2
    const r = 0.2 + rnd() ** 0.9 * 1.12
    const a = armAngle(r, arm) + normal() * 0.22
    heroes.push({
      gx: Math.cos(a) * r,
      gy: normal() * 0.055,
      gz: Math.sin(a) * r,
      r: 2.2 + rnd() * 3.1,
      tint: i % 3 === 0 ? '#ffe79e' : i % 4 === 0 ? '#ffd0ef' : '#ccf0ff',
      phase: rnd() * Math.PI * 2,
      spinFactor: 1,
    })
  }

  cachedGalaxy = {
    seed,
    clouds,
    starCount,
    starGx: sGx,
    starGy: sGy,
    starGz: sGz,
    starSize: sSize,
    starAlpha: sAlpha,
    starSpin: sSpin,
    starPhase: sPhase,
    starColor: sColor,
    heroes,
  }
  return cachedGalaxy
}

function buildDeepSpace(w: number, h: number, dpr: number, seed: number): HTMLCanvasElement {
  const pad = 44
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round((w + pad * 2) * dpr))
  c.height = Math.max(1, Math.round((h + pad * 2) * dpr))
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.scale(dpr, dpr)

  let s = (seed * 2654435761 + 17) >>> 0
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
  const stamps = getStamps()
  const W = w + pad * 2
  const H = h + pad * 2

  // Cache the vignette with the distant stars instead of tiling gradients across the UI.
  ctx.save()
  ctx.scale(W, H)
  const shade = ctx.createRadialGradient(0.52, 0.48, 0, 0.52, 0.48, 0.6)
  shade.addColorStop(0, '#10143800')
  shade.addColorStop(1, '#070822d6')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 1, 1)
  ctx.restore()
  for (let i = 0; i < 540; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const sz = 0.6 + rnd() ** 3.6 * 1.4
    ctx.globalAlpha = 0.14 + rnd() ** 2.2 * 0.56
    ctx.fillStyle = i % 5 === 0 ? '#ffe8bd' : i % 3 === 0 ? '#b9d4ff' : '#eef1ff'
    ctx.fillRect(x, y, sz, sz)
  }
  for (let i = 0; i < 14; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const r = 1.6 + rnd() * 2.2
    ctx.globalAlpha = 0.22
    ctx.drawImage(stamps[8], x - r * 3, y - r * 3, r * 6, r * 6)
    ctx.globalAlpha = 0.45 + rnd() * 0.35
    ctx.fillStyle = i % 2 === 0 ? '#ffe8a8' : '#cfeaff'
    drawDiamond(ctx, x, y, r)
  }
  ctx.globalAlpha = 1
  return c
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r * 0.68, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r * 0.68, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.fill()
}

export type TrailNode = readonly [number, number, number]

// Prepare only the static layers. Opening immediately uses the same synchronous path.
export function prepareGalaxy(w: number, h: number, seed: number) {
  // Only the distant sky is resolution-limited. Planets, stars and paths stay sharp.
  const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1_600_000 / (w * h)))
  const key = `${w}/${h}/${dpr}/${seed}`
  if (cachedDeepSpace?.key !== key) {
    cachedDeepSpace = { key, canvas: buildDeepSpace(w, h, dpr, seed) }
    buildGalaxyData(seed)
  }
  return cachedDeepSpace.canvas
}

const haloColors = { forest: '#59d9af', peach: '#fa998e', ice: '#75abfe', current: '#ffdc5f' }
const halos: Partial<Record<keyof typeof haloColors, HTMLCanvasElement>> = {}

export class GalaxyRenderer {
  private main: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private glowCanvas: HTMLCanvasElement
  private glowCtx: CanvasRenderingContext2D
  private deepSpace: HTMLCanvasElement | null = null
  private seed?: number
  private w = 1
  private h = 1
  private dpr = 1
  private glowScale = 0.52

  constructor(canvas: HTMLCanvasElement) {
    this.main = canvas
    this.ctx = canvas.getContext('2d')!
    this.glowCanvas = document.createElement('canvas')
    this.glowCtx = this.glowCanvas.getContext('2d')!
  }

  resize(w: number, h: number, seed: number) {
    if (w < 4 || h < 4) return
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
    if (this.seed === seed && this.w === w && this.h === h && this.dpr === dpr) return
    this.seed = seed
    this.w = w
    this.h = h
    this.dpr = dpr
    const pw = Math.round(w * dpr)
    const ph = Math.round(h * dpr)
    if (this.main.width !== pw || this.main.height !== ph) {
      this.main.width = pw
      this.main.height = ph
    }
    const gw = Math.max(64, Math.round(w * this.glowScale))
    const gh = Math.max(64, Math.round(h * this.glowScale))
    if (this.glowCanvas.width !== gw || this.glowCanvas.height !== gh) {
      this.glowCanvas.width = gw
      this.glowCanvas.height = gh
    }
    this.deepSpace = prepareGalaxy(w, h, seed)
  }

  draw(cam: GalaxyCamera, seed: number, trailPoints: TrailNode[], timeSec: number) {
    const { w, h, dpr } = this
    if (w < 4 || h < 4) return
    const ctx = this.ctx
    const gctx = this.glowCtx
    const gs = this.glowScale
    const stamps = getStamps()
    const data = buildGalaxyData(seed)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    // 1. Deep cosmos starfield with subtle camera parallax
    if (this.deepSpace) {
      const px = clamp(Math.sin(cam.spin * 0.25) * 14, -22, 22)
      const py = clamp((cam.elev - 0.455) * 24, -22, 22)
      ctx.globalAlpha = 0.9
      ctx.drawImage(this.deepSpace, -44 + px, -44 + py, w + 88, h + 88)
      ctx.globalAlpha = 1
    }

    // 2. Volumetric 3D nebula arms + dark dust lanes + 3D golden galactic bulge
    const gw = this.glowCanvas.width
    const gh = this.glowCanvas.height
    gctx.setTransform(1, 0, 0, 1, 0, 0)
    gctx.clearRect(0, 0, gw, gh)

    const farLight: Array<{ x: number; y: number; r: number; a: number; st: number }> = []
    const farDark: Array<{ x: number; y: number; r: number; a: number }> = []
    const nearLight: Array<{ x: number; y: number; r: number; a: number; st: number }> = []
    const nearDark: Array<{ x: number; y: number; r: number; a: number }> = []

    const sinE = Math.sin(cam.elev)
    const cosE = Math.cos(cam.elev)
    const sinR = Math.sin(cam.roll)
    const cosR = Math.cos(cam.roll)
    const spinCos1 = Math.cos(cam.spin)
    const spinSin1 = Math.sin(cam.spin)
    const spinCosSlow = Math.cos(cam.spin * 0.72)
    const spinSinSlow = Math.sin(cam.spin * 0.72)
    const dist = cam.dist
    const rad = cam.radius
    const cx = cam.cx
    const cy = cam.cy

    const clouds = data.clouds
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i]
      const cs = cl.spinFactor === 1 ? spinCos1 : spinCosSlow
      const sn = cl.spinFactor === 1 ? spinSin1 : spinSinSlow
      const rx = cl.gx * cs + cl.gz * sn
      const rz = -cl.gx * sn + cl.gz * cs
      const viewZ = dist - (cl.gy * sinE + rz * cosE)
      if (viewZ < 0.65) continue
      const persp = dist / viewZ
      const ux = rx * persp
      const uy = (rz * sinE - cl.gy * cosE) * persp
      const x = (cx + (ux * cosR - uy * sinR) * rad) * gs
      const y = (cy + (ux * sinR + uy * cosR) * rad) * gs
      const rr = cl.r * rad * persp * gs
      if (x + rr < -10 || x - rr > gw + 10 || y + rr < -10 || y - rr > gh + 10) continue

      const depthBoost = clamp(0.62 + 0.42 * persp, 0.52, 1.2)
      const a = cl.alpha * depthBoost
      if (viewZ > dist) {
        if (cl.dark) farDark.push({ x, y, r: rr, a })
        else farLight.push({ x, y, r: rr, a, st: cl.stamp })
      } else {
        if (cl.dark) nearDark.push({ x, y, r: rr, a })
        else nearLight.push({ x, y, r: rr, a, st: cl.stamp })
      }
    }

    // 2a. Far-side spiral arm nebula
    gctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < farLight.length; i++) {
      const p = farLight[i]
      gctx.globalAlpha = p.a
      gctx.drawImage(stamps[p.st], p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)
    }
    gctx.globalCompositeOperation = 'source-over'
    for (let i = 0; i < farDark.length; i++) {
      const p = farDark[i]
      gctx.globalAlpha = p.a * 0.72
      gctx.drawImage(stamps[7], p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)
    }

    // 2b. 3D Volumetric Golden Galactic Bulge at (0, 0, 0)
    const core = projectGalaxy(0, 0, 0, cam, 1)
    const coreX = core.x * gs
    const coreY = core.y * gs
    const coreR = rad * core.persp * gs
    // Physical oblate spheroid aspect: slightly flattened edge-on (0.62), round top-down (1.0)
    const bulgeY = 0.62 + 0.38 * sinE

    gctx.save()
    gctx.translate(coreX, coreY)
    gctx.rotate(cam.roll)
    gctx.scale(1, bulgeY)
    gctx.globalCompositeOperation = 'lighter'
    const drawBulge = (rScale: number, st: number, alpha: number) => {
      const r = coreR * rScale
      gctx.globalAlpha = alpha
      gctx.drawImage(stamps[st], -r, -r, r * 2, r * 2)
    }
    drawBulge(0.28, 5, 0.2)
    drawBulge(0.16, 6, 0.34)
    drawBulge(0.085, 6, 0.52)
    drawBulge(0.042, 8, 0.88)
    // Subtle luminous equatorial gleam across the golden nucleus
    gctx.scale(1, 0.14)
    drawBulge(0.24, 8, 0.32)
    gctx.restore()

    // 2c. Near-side interstellar dark dust lanes sweeping IN FRONT OF the golden bulge
    gctx.globalCompositeOperation = 'source-over'
    for (let i = 0; i < nearDark.length; i++) {
      const p = nearDark[i]
      gctx.globalAlpha = p.a
      gctx.drawImage(stamps[7], p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)
    }
    // 2d. Near-side luminous spiral arms
    gctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < nearLight.length; i++) {
      const p = nearLight[i]
      gctx.globalAlpha = p.a
      gctx.drawImage(stamps[p.st], p.x - p.r, p.y - p.r, p.r * 2, p.r * 2)
    }
    gctx.globalAlpha = 1
    gctx.globalCompositeOperation = 'source-over'

    // Composite volumetric nebula layer onto full-res canvas
    ctx.drawImage(this.glowCanvas, 0, 0, w, h)

    // 3. Crisp 3,800 true-3D stars (bulge + spiral arms + outer 3D halo)
    ctx.globalCompositeOperation = 'lighter'
    const n = data.starCount
    const gxArr = data.starGx
    const gyArr = data.starGy
    const gzArr = data.starGz
    const szArr = data.starSize
    const alArr = data.starAlpha
    const spArr = data.starSpin
    const phArr = data.starPhase
    const coArr = data.starColor

    // Batch stars by color to avoid repeated fillStyle parsing
    let lastColor = -1
    for (let i = 0; i < n; i++) {
      const theta = cam.spin * spArr[i]
      const cs = Math.cos(theta)
      const sn = Math.sin(theta)
      const gx = gxArr[i]
      const gy = gyArr[i]
      const gz = gzArr[i]
      const rx = gx * cs + gz * sn
      const rz = -gx * sn + gz * cs
      const viewZ = dist - (gy * sinE + rz * cosE)
      if (viewZ < 0.65) continue
      const persp = dist / viewZ
      const ux = rx * persp
      const uy = (rz * sinE - gy * cosE) * persp
      const sx = cx + (ux * cosR - uy * sinR) * rad
      const sy = cy + (ux * sinR + uy * cosR) * rad
      if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue

      const ci = coArr[i]
      if (ci !== lastColor) {
        ctx.fillStyle = STAR_COLORS[ci]
        lastColor = ci
      }
      const twinkle = 0.8 + 0.2 * Math.sin(timeSec * 2.1 + phArr[i])
      const depthFade = clamp(0.42 + 0.58 * persp, 0.32, 1.15)
      ctx.globalAlpha = Math.min(1, alArr[i] * depthFade * twinkle)
      const sz = szArr[i] * clamp(persp, 0.7, 1.38)
      ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz)
    }

    // 4. Crisp 4-point hero diamond stars embedded in the 3D arms
    const heroes = data.heroes
    for (let i = 0; i < heroes.length; i++) {
      const hr = heroes[i]
      const p = projectGalaxy(hr.gx, hr.gy, hr.gz, cam, hr.spinFactor)
      if (p.viewZ < 0.7 || p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) continue
      const twinkle = 0.76 + 0.24 * Math.sin(timeSec * 2.6 + hr.phase)
      const r = hr.r * clamp(p.persp, 0.72, 1.35) * twinkle
      ctx.globalAlpha = 0.28 * twinkle
      ctx.drawImage(stamps[8], p.x - r * 3.1, p.y - r * 3.1, r * 6.2, r * 6.2)
      ctx.globalAlpha = clamp(0.52 + 0.4 * p.persp, 0.4, 0.96) * twinkle
      ctx.fillStyle = hr.tint
      drawDiamond(ctx, p.x, p.y, r)
    }

    // 5. 3D Projected Chronological Orbital Spline connecting repo planets
    ctx.globalCompositeOperation = 'source-over'
    if (trailPoints.length >= 2) {
      this.drawTrail3D(ctx, cam, trailPoints)
    }
    ctx.globalAlpha = 1
  }

  drawHalo(x: number, y: number, diameter: number, key: Theme | 'current') {
    const radius = diameter * 0.82
    if (x < -radius || x > this.w + radius || y < -radius || y > this.h + radius) return
    const sprite = (halos[key] ??= makeStamp(haloColors[key], 0.55))
    this.ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2)
  }

  private drawTrail3D(ctx: CanvasRenderingContext2D, cam: GalaxyCamera, nodes: TrailNode[]) {
    const subs = 7
    const pts: Array<{ x: number; y: number; persp: number }> = []
    for (let i = 0; i < nodes.length - 1; i++) {
      const p0 = nodes[Math.max(0, i - 1)]
      const p1 = nodes[i]
      const p2 = nodes[i + 1]
      const p3 = nodes[Math.min(nodes.length - 1, i + 2)]
      const start = i === 0 ? 0 : 1
      for (let k = start; k <= subs; k++) {
        const [gx, gy, gz] = catmull3D(p0, p1, p2, p3, k / subs)
        const pr = projectGalaxy(gx, gy, gz, cam, 1)
        pts.push({ x: pr.x, y: pr.y, persp: pr.persp })
      }
    }
    if (pts.length < 2) return

    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    // Pass A: soft luminous orbital aura ribbon (depth-modulated)
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const pm = (a.persp + b.persp) * 0.5
      ctx.strokeStyle = '#9c90ff'
      ctx.globalAlpha = clamp(0.08 + 0.12 * pm, 0.08, 0.24)
      ctx.lineWidth = clamp(5.5 * pm, 3, 9)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }

    // Pass B: crisp hair-thin orbital filament
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const pm = (a.persp + b.persp) * 0.5
      ctx.strokeStyle = '#d2c6ff'
      ctx.globalAlpha = clamp(0.12 + 0.22 * pm, 0.12, 0.42)
      ctx.lineWidth = clamp(1.05 * pm, 0.7, 1.65)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.stroke()
    }

    // Pass C: evenly spaced 3D perspective stardust beads along the trajectory
    const spacing = 10.5
    let carry = 0
    ctx.fillStyle = '#ebe8ff'
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const seg = Math.hypot(dx, dy)
      if (seg < 0.01) continue
      let d = spacing - carry
      while (d <= seg) {
        const t = d / seg
        const px = a.x + dx * t
        const py = a.y + dy * t
        const pm = a.persp + (b.persp - a.persp) * t
        const r = clamp(1.2 * pm, 0.75, 1.95)
        ctx.globalAlpha = clamp(0.32 + 0.48 * pm, 0.28, 0.9)
        ctx.beginPath()
        ctx.arc(px, py, r, 0, Math.PI * 2)
        ctx.fill()
        d += spacing
      }
      carry = seg - (d - spacing)
    }
  }
}
