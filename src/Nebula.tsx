import { useEffect, useRef } from 'react'

// Retain one raster, even when switching between the orbit and the atlas.
// Discard the previous user's texture as soon as a different one is drawn.
let disk: { key: string; canvas: HTMLCanvasElement } | undefined

/** A broad dust disk under the chronological orbit. Build once per resize,
 * then pan and scale it with the worlds instead of redrawing every frame. */
export default function Nebula({
  width,
  height,
  zoom,
  seed,
}: {
  width: number
  height: number
  zoom: number
  seed: number
}) {
  const ref = useRef<HTMLDivElement>(null!)
  useEffect(() => {
    if (width < 10 || height < 10) return
    const w = width * 1.5,
      h = height * 1.58
    const d = Math.min(2, Math.max(1.5, devicePixelRatio || 1), 2560 / w, 2304 / h)
    const key = [width, height, d, seed].join('/')
    if (disk?.key === key) {
      ref.current.replaceChildren(disk.canvas)
      return
    }
    const canvas = document.createElement('canvas')
    const c = canvas.getContext('2d')!
    disk = { key, canvas }
    canvas.style.width = canvas.style.height = '100%'
    ref.current.replaceChildren(canvas)
    canvas.width = w * d
    canvas.height = h * d
    c.scale(d, d)
    c.translate(w / 2, h / 2)
    if (width < height) {
      c.rotate(-Math.PI / 2)
      c.scale(height / 1200, width / 640)
    } else c.scale(width / 1200, height / 640)
    c.rotate(-0.24)
    let s = seed
    function rnd() {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 4294967296
    }
    // Pre-render the dust kernels before layering them. On some GPUs many
    // low-opacity gradients accumulate the same dither pattern at every pixel.
    const stamps = new Map<string, HTMLCanvasElement>()
    const glow = (x: number, y: number, r: number, tint: string, power: number) => {
      let stamp = stamps.get(tint)
      if (!stamp) {
        stamp = document.createElement('canvas')
        stamp.width = stamp.height = 192
        const brush = stamp.getContext('2d')!
        const g = brush.createRadialGradient(96, 96, 0, 96, 96, 96)
        g.addColorStop(0, tint)
        g.addColorStop(0.4, tint + '70')
        g.addColorStop(1, tint + '00')
        brush.fillStyle = g
        brush.fillRect(0, 0, 192, 192)
        stamps.set(tint, stamp)
      }
      c.globalAlpha = power
      c.drawImage(stamp, x - r, y - r, 2 * r, 2 * r)
    }
    c.globalCompositeOperation = 'source-over'
    c.save()
    c.scale(1, 0.62)
    glow(0, 0, 507, '#2a399a', 0.29)
    glow(0, 0, 289, '#946def', 0.25)
    c.restore()
    // Archimedean arms, with varying widths and knots of interstellar dust.
    const normal = () => rnd() + rnd() + rnd() + rnd() - 2
    const colors = ['#705fea', '#227be3', '#9347c8', '#4a64d8', '#ee7fbd']
    for (let i = 0; i < 1320; i++) {
      const r = rnd() ** 1.14 * 715
      const a = 0.34 + r * 0.0114 + Math.sin(r * 0.019) * 0.18 + (i % 2) * Math.PI + normal() * 0.154
      const x = Math.cos(a) * r,
        y = Math.sin(a) * r * 0.578
      const power = Math.min(1, (715 - r) / 255, r / 120) * (0.69 + 0.31 * Math.sin(r * 0.037))
      glow(x, y, 22 + 68 * rnd(), colors[i % 5], 0.051 * power)
    }
    c.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 32400; i++) {
      const r = 9 + rnd() ** 0.954 * 680
      const angle = 0.34 + r * 0.0114 + Math.sin(r * 0.019) * 0.18 + (i % 2) * Math.PI
      const a = angle + normal() * (0.07 + rnd() * 0.34) + (i % 7 === 0 ? 1.35 : 0)
      const x = Math.cos(a) * r + normal() * 13,
        y = Math.sin(a) * r * 0.578 + normal() * 9
      const rad = 0.25 + rnd() ** 5 * 0.87
      c.globalAlpha = (0.06 + 0.63 * rnd() ** 3) * Math.min(1, (705 - r) / 264)
      c.fillStyle = r < 105 ? '#ffdfb5' : i % 4 === 0 ? '#ffbcea' : i % 3 === 0 ? '#80e1ff' : '#ddd7ff'
      c.fillRect(x, y, rad, rad)
      if (i % 137 === 0) glow(x, y, rad * 6 + 2, '#c8d7ff', 0.31)
    }
    c.save()
    c.scale(1, 0.62)
    glow(0, 0, 145, '#f8aa87', 0.22)
    glow(0, 0, 83, '#ff9951', 0.4)
    glow(0, 0, 40, '#ffb45c', 0.62)
    glow(0, 0, 22, '#fff3db', 0.97)
    c.scale(1, 0.041)
    glow(0, 0, 124, '#ffdaa1', 0.52)
    c.restore()
    for (let i = 0; i < 53; i++) {
      const x = (rnd() - 0.5) * 1440,
        y = (rnd() - 0.5) * 705
      const r = 1.7 + 4 * rnd()
      glow(x, y, r * 3, '#ffdb99', 0.26)
      c.fillStyle = i % 3 === 0 ? '#ffe795' : '#d2eeff'
      c.globalAlpha = 0.54 + 0.4 * rnd()
      c.beginPath()
      c.moveTo(x, y - r)
      c.quadraticCurveTo(x, y, x + r * 0.69, y)
      c.quadraticCurveTo(x, y, x, y + r)
      c.quadraticCurveTo(x, y, x - r * 0.69, y)
      c.quadraticCurveTo(x, y, x, y - r)
      c.fill()
    }
  }, [width, height, seed])
  return <div aria-hidden ref={ref} className="atlas-nebula" style={{ transform: 'scale(' + zoom + ')' }} />
}
