import { useEffect, useRef } from 'react'
import { trail, type UI } from './layout'
import { planetScale, type Universe } from './model'
import { miniature } from './portrait'

function paint(canvas: HTMLCanvasElement, w: number, h: number) {
  const ctx = canvas.getContext('2d')!
  const rnd = (() => {
    let s = 4112
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0
      return s / 4294967296
    }
  })()
  const noise = Array.from({ length: 65536 }, rnd)
  const smooth = (x: number) => x * x * (3 - 2 * x)
  function value(x: number, y: number) {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      fx = smooth(x - ix),
      fy = smooth(y - iy)
    const m = (ix + iy * 256) & 65535
    return (
      ((1 - fx) * noise[m] + fx * noise[(m + 1) & 65535]) * (1 - fy) +
      ((1 - fx) * noise[(m + 256) & 65535] + fx * noise[(m + 257) & 65535]) * fy
    )
  }
  const d = Math.min(devicePixelRatio || 1, 1.75)
  canvas.width = w * d
  canvas.height = h * d
  ctx.scale(d, d)
  const fog = document.createElement('canvas')
  fog.width = Math.ceil(w * 0.54)
  fog.height = Math.ceil(h * 0.54)
  const f = fog.getContext('2d')!,
    data = f.createImageData(fog.width, fog.height)
  for (let j = 0, i = 0; j < fog.height; j++) {
    for (let k = 0; k < fog.width; k++, i += 4) {
      const x = k / fog.width,
        y = j / fog.height
      const X = x * 5.7,
        Y = y * 3.9
      let n = 0
      for (let a = 1; a < 96; a *= 2.13) n += (value(X * a + 71, Y * a + 34) - 0.5) / a ** 0.8
      const river = Math.exp(-((y - 0.9 + x * 0.69 + n * 0.185) ** 2) * 15)
      const cloud = river * Math.max(0.04, 0.46 + n * 0.78) ** 1.72
      const blue = Math.exp(-((x - 0.27) ** 2 * 9 + (y - 0.37) ** 2 * 8))
      const rose = Math.exp(-((x - 0.86) ** 2 * 14 + (y - 0.62) ** 2 * 7))
      const light = 1 - Math.min(1, ((x - 0.5) ** 2 + (y - 0.5) ** 2) * 2.4)
      const dust = (rnd() - 0.5) * 4 + n * 7
      data.data[i] = 11 + light * 11 + rose * 23 + cloud * 69 + n * 8 + dust
      data.data[i + 1] = 13 + light * 14 + blue * 15 + cloud * 46 + dust
      data.data[i + 2] = 39 + light * 36 + rose * 30 + blue * 30 + cloud * 99 + dust
      data.data[i + 3] = 255
    }
  }
  f.putImageData(data, 0, 0)
  ctx.drawImage(fog, 0, 0, w, h)
  const colors = ['#fff5de', '#bbd5ff', '#c3abfa', '#ffe8ac', '#f4fcff']
  function flare(x: number, y: number, r: number, c: string, shine = false) {
    ctx.globalAlpha = shine ? 0.92 : 0.1 + rnd() * 0.7
    if (r > 1.19 || shine) {
      const rad = shine ? r * 2.8 : r * 5.4
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
      g.addColorStop(0, c + '80')
      g.addColorStop(0.4, c + '31')
      g.addColorStop(1, c + '00')
      ctx.fillStyle = g
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
    ctx.fillStyle = c
    ctx.beginPath()
    if (!shine) ctx.arc(x, y, r, 0, Math.PI * 2)
    else {
      ctx.moveTo(x, y - r)
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2
        ctx.quadraticCurveTo(x, y, x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r)
      }
    }
    ctx.fill()
  }
  for (let i = 0; i < (w * h) / 620; i++)
    flare(rnd() * w, rnd() * h, 0.28 + rnd() ** 5 * 1.28, colors[i % 5])
  for (let i = 0; i < (w * h) / 148; i++) {
    const x = rnd(),
      y = 0.9 - 0.69 * x + (rnd() + rnd() + rnd() - 1.5) * 0.17
    flare(x * w, y * h, 0.18 + rnd() ** 4 * 0.52, colors[i % 5])
  }
  for (let i = 0; i < Math.max(13, (w * h) / 33000); i++)
    flare(rnd() * w, rnd() * h, 2.3 + rnd() * 4, colors[i % 5], true)
  for (const [x, y, r] of [
    [0.072, 0.32, 8],
    [0.37, 0.57, 7],
    [0.577, 0.147, 7],
    [0.925, 0.236, 8],
    [0.745, 0.774, 9],
    [0.261, 0.7, 6],
    [0.494, 0.86, 4.4],
  ])
    flare(w * x, h * y, r, '#ffe8a4', true)
}
// As the camera pulls back, show the next few real projects on a second orbit.
// Use the atlas previews so this adds no meshes or requests to GitHub.
export function OuterOrbit({
  universe,
  index,
  choose,
  zoom,
}: {
  universe: Universe
  index: number
  choose: (i: number) => void
  zoom: number
}) {
  const { repos, snapshot } = universe
  const depth = Math.min(1, (1 - zoom) / 0.28)
  const slots = [2.2, -1.56, 0.9, -2.34, 2.5, -1.25, 1.1, -2.66, 1.3, -1.78]
  return (
    <div
      className="outer-orbit"
      style={{ opacity: depth, transform: 'scale(' + (1.16 - 0.16 * depth) + ')' }}
    >
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
        <ellipse
          cx="500"
          cy="445"
          rx="464"
          ry="312"
          transform="rotate(-5 500 445)"
          stroke="#abbeff"
          strokeWidth="7"
          opacity=".18"
          fill="none"
          style={{ filter: 'blur(8px)' }}
        />
        <ellipse
          cx="500"
          cy="445"
          rx="464"
          ry="312"
          transform="rotate(-5 500 445)"
          stroke="#c9dcff"
          opacity=".35"
          fill="none"
          strokeDasharray="1 5"
        />
      </svg>
      {slots.slice(0, repos.length - 3).map((a, i) => {
        const next =
          (index + repos.length + (i % 2 === 0 ? 1 : -1) * (2 + Math.floor(i / 2))) % repos.length
        const r = repos[next]
        const x = 46.4 * Math.cos(a),
          y = 31.2 * Math.sin(a),
          k = (-5 * Math.PI) / 180
        const size = (5.2 + Math.sin(a) * 1.45) * planetScale(r)
        return (
          <button
            key={r.url}
            aria-label={'前往 ' + r.name}
            onClick={() => choose(next)}
            style={{
              width: size + 'vmin',
              left: 50 + x * Math.cos(k) - y * Math.sin(k) + '%',
              top: 44.5 + x * Math.sin(k) + y * Math.cos(k) + '%',
            }}
          >
            <img src={miniature(r, snapshot)} alt="" draggable={false} />
            <span>{r.name}</span>
          </button>
        )
      })}
    </div>
  )
}

export default function Sky({ ui, show }: { ui: UI; show: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    paint(canvas.current!, ui.w, ui.h)
  }, [ui.w, ui.h])
  return (
    <div className="sky">
      <canvas ref={canvas} />
      <svg width={ui.w} height={ui.h} opacity={show ? 1 : 0} aria-hidden>
        <g fill="none" strokeLinecap="round">
          <path d={trail(ui)} stroke="#dccfff" strokeWidth="1.8" opacity=".53" strokeDasharray="5 9" />
          <g
            transform={`translate(${ui.w * 0.47} ${ui.h * 0.44}) rotate(-14)`}
            stroke="#cecfff"
            opacity=".12"
          >
            <ellipse rx={ui.w * 0.612} ry={ui.h * 0.238} />
            <ellipse rx={ui.w * 0.64} ry={ui.h * 0.258} />
          </g>
        </g>
      </svg>
    </div>
  )
}
