export type FaceId = 'cyber' | 'cat' | 'bunny' | 'shiba' | 'bear' | 'star' | 'github'

export type FaceOption = {
  id: Exclude<FaceId, 'github'>
  label: string
  bg: string
}

export const CUTE_FACES: readonly FaceOption[] = [
  { id: 'cyber', label: '呆萌小机', bg: '#132742' },
  { id: 'cat', label: '软萌橘猫', bg: '#ffe6b8' },
  { id: 'bunny', label: '草莓小兔', bg: '#ffe3ec' },
  { id: 'shiba', label: '微笑柴犬', bg: '#f6d29c' },
  { id: 'bear', label: '蜂蜜小熊', bg: '#d9a477' },
  { id: 'star', label: '星星精灵', bg: '#2d2666' },
]

const cache = new Map<string, string>()

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.quadraticCurveTo(x, y, x, y + r)
  ctx.quadraticCurveTo(x, y, x - r, y)
  ctx.quadraticCurveTo(x, y, x, y - r)
  ctx.fill()
  ctx.restore()
}

function drawBlush(ctx: CanvasRenderingContext2D, cx: number, y: number, rx = 18, ry = 10, color = 'rgba(255,126,154,0.48)') {
  ctx.save()
  ctx.fillStyle = color
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.ellipse(cx + s * 56, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// Draw thumbnails directly. Only the selected helmet texture needs a PNG.
export function drawFace(canvas: HTMLCanvasElement, id: FaceOption['id']) {
  const size = 256
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return
  ctx.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0)

  const cx = size / 2
  const cy = size / 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (id === 'cyber') {
    const g = ctx.createRadialGradient(cx, cy - 20, 12, cx, cy, 130)
    g.addColorStop(0, '#1c3b63')
    g.addColorStop(1, '#0e1d34')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
    ctx.fillStyle = '#86ffff'
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.roundRect(cx + s * 36 - 11, cy - 28, 22, 46, 11)
      ctx.fill()
    }
    ctx.strokeStyle = '#86ffff'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.moveTo(cx - 20, cy + 28)
    ctx.quadraticCurveTo(cx, cy + 44, cx + 20, cy + 28)
    ctx.stroke()
  } else if (id === 'cat') {
    const g = ctx.createRadialGradient(cx, cy - 10, 18, cx, cy, 132)
    g.addColorStop(0, '#fff3d4')
    g.addColorStop(0.75, '#ffd796')
    g.addColorStop(1, '#efb56b')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)

    // Cute rounded cat ears peeking inside visor
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#f2a858'
      ctx.beginPath()
      ctx.moveTo(cx + s * 34, 62)
      ctx.quadraticCurveTo(cx + s * 76, 16, cx + s * 86, 86)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#ffb8c6'
      ctx.beginPath()
      ctx.moveTo(cx + s * 44, 62)
      ctx.quadraticCurveTo(cx + s * 68, 36, cx + s * 74, 78)
      ctx.closePath()
      ctx.fill()
    }
    // Forehead tabby stripes
    ctx.strokeStyle = '#d9843b'
    ctx.lineWidth = 8
    for (const dx of [-16, 0, 16]) {
      ctx.beginPath()
      ctx.moveTo(cx + dx, 54)
      ctx.lineTo(cx + dx * 0.7, 74)
      ctx.stroke()
    }
    // Happy crescent eyes
    ctx.strokeStyle = '#3b261d'
    ctx.lineWidth = 10
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.arc(cx + s * 40, cy + 6, 16, Math.PI * 1.12, Math.PI * 1.88)
      ctx.stroke()
    }
    drawBlush(ctx, cx, cy + 28, 19, 10)
    // Cute nose & w-mouth
    ctx.fillStyle = '#ff859d'
    ctx.beginPath()
    ctx.moveTo(cx - 8, cy + 20)
    ctx.lineTo(cx + 8, cy + 20)
    ctx.lineTo(cx, cy + 29)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#4a2e22'
    ctx.lineWidth = 6.5
    ctx.beginPath()
    ctx.moveTo(cx - 18, cy + 36)
    ctx.quadraticCurveTo(cx - 9, cy + 47, cx, cy + 34)
    ctx.quadraticCurveTo(cx + 9, cy + 47, cx + 18, cy + 36)
    ctx.stroke()
    // Whiskers
    ctx.strokeStyle = 'rgba(130, 82, 46, 0.5)'
    ctx.lineWidth = 4
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(cx + s * 64, cy + 20)
      ctx.lineTo(cx + s * 92, cy + 14)
      ctx.moveTo(cx + s * 65, cy + 32)
      ctx.lineTo(cx + s * 92, cy + 34)
      ctx.stroke()
    }
  } else if (id === 'bunny') {
    const g = ctx.createRadialGradient(cx, cy - 10, 15, cx, cy, 134)
    g.addColorStop(0, '#fff9fb')
    g.addColorStop(0.78, '#ffe7f0')
    g.addColorStop(1, '#f4c7d8')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)

    // Soft bunny ears
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#fff5f8'
      ctx.strokeStyle = '#f2b8cb'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.ellipse(cx + s * 36, 52, 18, 42, s * 0.14, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#ffa8c4'
      ctx.beginPath()
      ctx.ellipse(cx + s * 36, 56, 9, 26, s * 0.14, 0, Math.PI * 2)
      ctx.fill()
    }
    // Sparkling big round eyes
    for (const s of [-1, 1]) {
      const ex = cx + s * 38
      const ey = cy + 6
      ctx.fillStyle = '#332238'
      ctx.beginPath()
      ctx.ellipse(ex, ey, 14, 17, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(ex - 4, ey - 5, 5.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(ex + 5, ey + 5, 2.8, 0, Math.PI * 2)
      ctx.fill()
    }
    drawBlush(ctx, cx, cy + 30, 20, 11, 'rgba(255,120,160,0.45)')
    // Little pink nose & gentle smile
    ctx.fillStyle = '#ff7da4'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 23, 7, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#523449'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(cx - 14, cy + 37)
    ctx.quadraticCurveTo(cx - 7, cy + 46, cx, cy + 35)
    ctx.quadraticCurveTo(cx + 7, cy + 46, cx + 14, cy + 37)
    ctx.stroke()
  } else if (id === 'shiba') {
    const g = ctx.createRadialGradient(cx, cy - 16, 15, cx, cy, 134)
    g.addColorStop(0, '#f5ba6e')
    g.addColorStop(0.7, '#e29845')
    g.addColorStop(1, '#c27428')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)

    // Cream Shiba lower cheek mask
    ctx.fillStyle = '#fff6e4'
    ctx.beginPath()
    ctx.ellipse(cx - 32, cy + 36, 54, 46, -0.1, 0, Math.PI * 2)
    ctx.ellipse(cx + 32, cy + 36, 54, 46, 0.1, 0, Math.PI * 2)
    ctx.ellipse(cx, cy + 56, 66, 48, 0, 0, Math.PI * 2)
    ctx.fill()

    // Signature cream Shiba eyebrows
    ctx.fillStyle = '#fff5df'
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(cx + s * 34, cy - 28, 13, 8, s * -0.25, 0, Math.PI * 2)
      ctx.fill()
    }
    // Cheerful Shiba eyes
    for (const s of [-1, 1]) {
      const ex = cx + s * 40
      const ey = cy - 2
      ctx.fillStyle = '#2d1c14'
      ctx.beginPath()
      ctx.arc(ex, ey, 11.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(ex - 3.5, ey - 3.5, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    drawBlush(ctx, cx, cy + 20, 17, 9, 'rgba(255,134,126,0.44)')
    // Cute nose + happy smile + tiny pink tongue
    ctx.fillStyle = '#362118'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 16, 11, 8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ff879c'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 43, 10, 12, 0, 0, Math.PI)
    ctx.fill()
    ctx.strokeStyle = '#3d251b'
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(cx - 19, cy + 32)
    ctx.quadraticCurveTo(cx - 9, cy + 45, cx, cy + 31)
    ctx.quadraticCurveTo(cx + 9, cy + 45, cx + 19, cy + 32)
    ctx.stroke()
  } else if (id === 'bear') {
    const g = ctx.createRadialGradient(cx, cy - 12, 16, cx, cy, 134)
    g.addColorStop(0, '#c88c5c')
    g.addColorStop(0.75, '#a86e42')
    g.addColorStop(1, '#84502b')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)

    // Round bear ears
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#996037'
      ctx.beginPath()
      ctx.arc(cx + s * 62, 62, 24, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#e8bd92'
      ctx.beginPath()
      ctx.arc(cx + s * 62, 64, 13, 0, Math.PI * 2)
      ctx.fill()
    }
    // Warm cream muzzle
    ctx.fillStyle = '#fae7cd'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 28, 38, 29, 0, 0, Math.PI * 2)
    ctx.fill()
    // Shiny dark button eyes
    for (const s of [-1, 1]) {
      const ex = cx + s * 39
      const ey = cy - 4
      ctx.fillStyle = '#2a1810'
      ctx.beginPath()
      ctx.arc(ex, ey, 11.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(ex - 3.5, ey - 3.5, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    drawBlush(ctx, cx, cy + 19, 17, 9, 'rgba(255,140,136,0.42)')
    ctx.fillStyle = '#3d2216'
    ctx.beginPath()
    ctx.ellipse(cx, cy + 17, 11, 8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#3d2216'
    ctx.lineWidth = 5.5
    ctx.beginPath()
    ctx.moveTo(cx, cy + 24)
    ctx.lineTo(cx, cy + 33)
    ctx.moveTo(cx - 14, cy + 34)
    ctx.quadraticCurveTo(cx, cy + 45, cx + 14, cy + 34)
    ctx.stroke()
  } else {
    // 'star': dreamy cosmic sprite with glowing gold star eyes
    const g = ctx.createRadialGradient(cx, cy - 18, 12, cx, cy, 134)
    g.addColorStop(0, '#443a96')
    g.addColorStop(0.7, '#272061')
    g.addColorStop(1, '#141138')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)

    // Tiny stardust dots
    ctx.fillStyle = 'rgba(255, 240, 170, 0.55)'
    for (const [x, y, r] of [
      [58, 66, 3],
      [196, 62, 3.5],
      [74, 184, 2.5],
      [186, 180, 3],
    ]) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    // Bright golden sparkle eyes
    for (const s of [-1, 1]) {
      drawSparkle(ctx, cx + s * 39, cy - 4, 23, '#ffe787')
      drawSparkle(ctx, cx + s * 39, cy - 4, 11, '#ffffff')
    }
    drawBlush(ctx, cx, cy + 24, 18, 9, 'rgba(255,148,205,0.44)')
    ctx.strokeStyle = '#ffefaa'
    ctx.lineWidth = 7.5
    ctx.beginPath()
    ctx.moveTo(cx - 20, cy + 28)
    ctx.quadraticCurveTo(cx, cy + 46, cx + 20, cy + 28)
    ctx.stroke()
  }
}

function renderFaceDataUrl(id: FaceOption['id']): string {
  if (typeof document === 'undefined') return ''
  const hit = cache.get(id)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  drawFace(canvas, id)
  const url = canvas.toDataURL('image/png')
  cache.set(id, url)
  return url
}

/**
 * Resolves the helmet texture URL for the traveler astronaut.
 * Returns `undefined` for `'cyber'` so the default 3D animated blinking LED visor is used!
 */
export function resolveTravelerAvatar(face: FaceId, githubAvatar?: string): string | undefined {
  if (face === 'github') return githubAvatar || undefined
  if (face === 'cyber') return undefined
  return renderFaceDataUrl(face)
}
