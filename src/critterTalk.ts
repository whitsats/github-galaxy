import { marks, percent, ratio, type Repo, type Theme } from './model.ts'

const PERSONALITY: Record<string, string> = {
  Python: '今天也在优雅地缩进呢',
  JavaScript: '事件循环全速运转中',
  TypeScript: '类型检查全部通过，稳得很',
  Java: '先喝口热咖啡，再跑一遍构建',
  PHP: '老牌好手，稳稳撑起这片地盘',
  Ruby: '代码写得顺手，心情就像宝石一样亮',
  Go: '并发协程排好队，干活不拖泥带水',
  'C++': '零开销抽象，细节全拉满',
  C: '贴近硬件底层的感觉最踏实',
  'C#': '强类型加上顺手语法，真香',
  HTML: '这颗星球的骨架都是我搭的',
  CSS: '配色和排布全交给我打理',
  Astro: '轻装上阵，首屏飞快',
  Swift: '掠过星空的风速就是我的编译速度',
  Rust: '内存安全零警告，放心踩过来',
  Shell: '一条管道指令就能搞定大半杂活',
  PowerShell: '对象管道走起，Windows 上最顺手',
  GDScript: '随时准备把想法变成能玩的世界',
  Kotlin: '简洁又安全，写起来很顺滑',
  Lua: '别看我小巧，嵌入哪里都能发光',
}

export type CritterSpeech = {
  id: string
  lang: string
  pet: string
  color: string
  line: string
  meta: string
  isNew: boolean
}

/**
 * Generate a grounded greeting from real repository facts (byte share, latest event,
 * creation year, fork origin, or archive state) for any arbitrary GitHub repository.
 */
export function buildCritterSpeech(
  repo: Repo,
  langName: string,
  id: string,
  turn: number,
  isNew: boolean,
): CritterSpeech {
  const info = marks[langName]
  const pet = info?.[2] || '星尘伙伴'
  const color = info?.[0] || '#9fb6ff'
  const found = repo.languages.find((l) => l.name === langName)
  const share = found ? ratio(repo, found) : 0
  const shareText = found && repo.bytes ? percent(share) : ''
  const rank = repo.languages.findIndex((l) => l.name === langName)

  const latest = repo.events
    .filter((e) => e.kind === 'commit' || e.kind === 'release' || e.kind === 'pr')
    .sort((a, b) => b.date.localeCompare(a.date))[0]

  const lines: string[] = []
  if (shareText) {
    if (rank === 0) {
      lines.push(`我撑起了 ${repo.name} 的 ${shareText} 代码量，是这里的头号主力！`)
    } else {
      lines.push(`我在这颗星球占了 ${shareText}，${PERSONALITY[langName] || '每天都在默默出力'}。`)
    }
  } else {
    lines.push(`${PERSONALITY[langName] || '欢迎来这颗星球串门'}，很高兴见到你！`)
  }

  if (latest?.title) {
    const clean = latest.title.length > 26 ? latest.title.slice(0, 25) + '…' : latest.title
    lines.push(`最近动态（${latest.date.slice(0, 10)}）：「${clean}」`)
  }

  if (repo.isFork && repo.parent) {
    lines.push(`这颗卫星源自 ${repo.parent}，带着上游星系的基因继续演化。`)
  } else if (repo.isArchived) {
    lines.push(`这颗星球已经归档封存，适合慢慢翻看当年的开发足迹。`)
  } else {
    lines.push(`${repo.createdAt.slice(0, 4)} 年这颗星球诞生时，我就在这里守着啦。`)
  }

  const line = lines[turn % lines.length]
  const meta = [langName, shareText, isNew ? '新发现!' : ''].filter(Boolean).join(' · ')
  return { id, lang: langName, pet, color, line, meta, isNew }
}

export type BadgeTone = 'gold' | 'cyan' | 'violet' | 'rose'

export type PassportBadge = {
  id: string
  title: string
  desc: string
  unlocked: boolean
  progress: string
  tone: BadgeTone
}

export type PassportSummary = {
  universes: number
  planets: number
  bookmarks: number
  speciesCount: number
  speciesTotal: number
  badges: PassportBadge[]
  unlockedCount: number
}

export function computePassport(input: {
  /** GitHub language names discovered on landing, including those sharing a fallback model. */
  species: string[]
  seen: string[]
  stars: string[]
  /** Owners of successfully visited galaxies, including visits restored from older saves. */
  visitedLogins: string[]
  albumCount?: number
  customFace?: boolean
}): PassportSummary {
  const speciesSet = new Set(input.species)
  const universeCount = new Set(
    input.visitedLogins.map((login) => login.trim().toLowerCase()).filter(Boolean),
  ).size
  const albumCount = input.albumCount ?? 0
  const customFace = !!input.customFace
  const countIn = (list: string[]) => list.filter((x) => speciesSet.has(x)).length

  const webCount = countIn(['JavaScript', 'TypeScript', 'HTML', 'CSS', 'Astro'])
  const sysCount = countIn(['C', 'C++', 'Rust', 'Go'])
  const scriptCount = countIn(['Python', 'Shell', 'PowerShell', 'Lua', 'Ruby'])
  const appCount = countIn(['Java', 'Kotlin', 'Swift', 'C#', 'GDScript'])

  const badges: PassportBadge[] = [
    {
      id: 'first-step',
      title: '初次着陆',
      desc: '踏上第 1 颗代码星球',
      unlocked: input.seen.length >= 1,
      progress: `${Math.min(1, input.seen.length)}/1`,
      tone: 'gold',
    },
    {
      id: 'explorer',
      title: '多星旅人',
      desc: '累计踏足 5 颗星球',
      unlocked: input.seen.length >= 5,
      progress: `${Math.min(5, input.seen.length)}/5`,
      tone: 'cyan',
    },
    {
      id: 'voyager',
      title: '星海远航者',
      desc: '累计踏足 15 颗星球',
      unlocked: input.seen.length >= 15,
      progress: `${Math.min(15, input.seen.length)}/15`,
      tone: 'violet',
    },
    {
      id: 'first-stamp',
      title: '首枚星系章',
      desc: '抵达第 1 个创作者星系',
      unlocked: universeCount >= 1,
      progress: `${Math.min(1, universeCount)}/1`,
      tone: 'gold',
    },
    {
      id: 'hopper',
      title: '跨星系漫游',
      desc: '造访 2 个以上星系',
      unlocked: universeCount >= 2,
      progress: `${Math.min(2, universeCount)}/2`,
      tone: 'violet',
    },
    {
      id: 'diplomat',
      title: '宇宙外交官',
      desc: '造访 5 个以上星系',
      unlocked: universeCount >= 5,
      progress: `${Math.min(5, universeCount)}/5`,
      tone: 'cyan',
    },
    {
      id: 'snap-first',
      title: '星空摄影师',
      desc: '拍下第 1 张星球明信片',
      unlocked: albumCount >= 1,
      progress: `${Math.min(1, albumCount)}/1`,
      tone: 'rose',
    },
    {
      id: 'album-keeper',
      title: '明信片藏家',
      desc: '相册珍藏 5 张明信片',
      unlocked: albumCount >= 5,
      progress: `${Math.min(5, albumCount)}/5`,
      tone: 'gold',
    },
    {
      id: 'collector',
      title: '星海收藏家',
      desc: '收藏 3 颗喜欢的星球',
      unlocked: input.stars.length >= 3,
      progress: `${Math.min(3, input.stars.length)}/3`,
      tone: 'rose',
    },
    {
      id: 'curious-face',
      title: '百变宇航员',
      desc: '换上专属可爱小脸或头像',
      unlocked: customFace,
      progress: customFace ? '1/1' : '0/1',
      tone: 'cyan',
    },
    {
      id: 'web-craft',
      title: '前端工坊',
      desc: '遇见 3 种 Web 伙伴',
      unlocked: webCount >= 3,
      progress: `${Math.min(3, webCount)}/3`,
      tone: 'gold',
    },
    {
      id: 'sys-core',
      title: '底层硬核',
      desc: '遇见 2 种系统语言伙伴',
      unlocked: sysCount >= 2,
      progress: `${Math.min(2, sysCount)}/2`,
      tone: 'cyan',
    },
    {
      id: 'script-master',
      title: '脚本大师',
      desc: '遇见 2 种脚本语言伙伴',
      unlocked: scriptCount >= 2,
      progress: `${Math.min(2, scriptCount)}/2`,
      tone: 'violet',
    },
    {
      id: 'app-artisan',
      title: '应用匠人',
      desc: '遇见 2 种应用语言伙伴',
      unlocked: appCount >= 2,
      progress: `${Math.min(2, appCount)}/2`,
      tone: 'rose',
    },
    {
      id: 'polyglot',
      title: '全栈图鉴家',
      desc: '遇见 8 种语言小生物',
      unlocked: speciesSet.size >= 8,
      progress: `${Math.min(8, speciesSet.size)}/8`,
      tone: 'gold',
    },
    {
      id: 'grand-master',
      title: '银河大满贯',
      desc: '遇见 14 种语言小生物',
      unlocked: speciesSet.size >= 14,
      progress: `${Math.min(14, speciesSet.size)}/14`,
      tone: 'violet',
    },
  ]

  return {
    universes: universeCount,
    planets: input.seen.length,
    bookmarks: input.stars.length,
    speciesCount: speciesSet.size,
    speciesTotal: new Set([...Object.keys(marks), ...speciesSet]).size,
    badges,
    unlockedCount: badges.filter((b) => b.unlocked).length,
  }
}

export type SkyMood = 'day' | 'dusk' | 'night'

/**
 * Infer natural planet sky mood from repository activity:
 * archived -> serene starry night; >180 days quiet -> warm sunset dusk; active -> bright day.
 */
export function resolveSkyMood(repo: Repo): SkyMood {
  if (repo.isArchived) return 'night'
  const latestIso =
    repo.events
      .map((e) => e.date)
      .sort()
      .at(-1) || repo.createdAt
  const ts = Date.parse(latestIso)
  if (Number.isFinite(ts)) {
    const daysAgo = (Date.now() - ts) / 86400000
    if (daysAgo > 180) return 'dusk'
  }
  return 'day'
}

export const SKY_LABELS: Record<SkyMood, string> = {
  day: '晴天',
  dusk: '黄昏',
  night: '星空夜',
}

/**
 * Render a 1600x1000 high-DPI Planet Postcard PNG combining the live 3D WebGL frame
 * with repository metadata, real language proportion bar, and a celestial postmark stamp.
 */
export function renderPlanetPostcard(opts: {
  sourceCanvas: HTMLCanvasElement | null
  repo: Repo
  login: string
  theme: Theme
  mood?: SkyMood
}): string {
  const W = 1600
  const H = 1000
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const ctx = out.getContext('2d')!

  // 1. Rich deep-space gradient matching the active sky mood and biome
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.52, 60, W * 0.5, H * 0.5, W * 0.72)
  if (opts.mood === 'dusk') {
    bg.addColorStop(0, '#5a3356')
    bg.addColorStop(0.5, '#2b1e4d')
    bg.addColorStop(1, '#0d0c28')
  } else if (opts.mood === 'night') {
    bg.addColorStop(0, '#101d48')
    bg.addColorStop(0.55, '#09102d')
    bg.addColorStop(1, '#040614')
  } else if (opts.theme === 'forest') {
    bg.addColorStop(0, '#1e2c5c')
    bg.addColorStop(0.55, '#12173c')
    bg.addColorStop(1, '#080920')
  } else if (opts.theme === 'peach') {
    bg.addColorStop(0, '#2c2254')
    bg.addColorStop(0.55, '#18143b')
    bg.addColorStop(1, '#090922')
  } else {
    bg.addColorStop(0, '#1a2c5a')
    bg.addColorStop(0.55, '#10183c')
    bg.addColorStop(1, '#070a20')
  }
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Subtle decorative starfield
  let seed = 42
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 160; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const r = 0.8 + rnd() ** 3 * 2.2
    ctx.globalAlpha = 0.2 + rnd() * 0.65
    ctx.fillStyle = i % 4 === 0 ? '#ffe7b3' : i % 3 === 0 ? '#b7dcff' : '#ffffff'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // 2. Draw live WebGL 3D planet scene fitted cleanly (cover)
  if (opts.sourceCanvas && opts.sourceCanvas.width > 0 && opts.sourceCanvas.height > 0) {
    const sw = opts.sourceCanvas.width
    const sh = opts.sourceCanvas.height
    const scale = Math.max(W / sw, H / sh)
    const dw = sw * scale
    const dh = sh * scale
    ctx.drawImage(opts.sourceCanvas, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh)
  }

  // Soft bottom vignette for crisp typography legibility
  const vig = ctx.createLinearGradient(0, H * 0.62, 0, H)
  vig.addColorStop(0, 'rgba(8, 10, 32, 0)')
  vig.addColorStop(1, 'rgba(8, 10, 32, 0.82)')
  ctx.fillStyle = vig
  ctx.fillRect(0, H * 0.62, W, H * 0.38)

  // Subtle inner postcard frame border
  ctx.strokeStyle = 'rgba(220, 228, 255, 0.22)'
  ctx.lineWidth = 2
  roundRect(ctx, 28, 28, W - 56, H - 56, 28)
  ctx.stroke()

  // 3. Top-right celestial postmark stamp
  ctx.save()
  ctx.translate(W - 146, 134)
  ctx.rotate(-0.14)
  ctx.strokeStyle = 'rgba(255, 224, 140, 0.72)'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(0, 0, 62, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.arc(0, 0, 52, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#ffe294'
  ctx.font = '800 13px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('CODEORBIT', 0, -16)
  ctx.font = '900 17px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(new Date().toISOString().slice(0, 10), 0, 7)
  ctx.font = '700 12px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillStyle = 'rgba(255, 232, 170, 0.85)'
  ctx.fillText('POSTMARK · 3D', 0, 27)
  ctx.restore()

  // 4. Bottom-left info card
  const cardX = 56
  const cardY = H - 224
  const cardW = 760
  const cardH = 166
  ctx.fillStyle = 'rgba(18, 22, 54, 0.76)'
  roundRect(ctx, cardX, cardY, cardW, cardH, 24)
  ctx.fill()
  ctx.strokeStyle = 'rgba(196, 206, 255, 0.34)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffdf88'
  ctx.font = '800 18px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(`@${opts.login} · ${opts.repo.createdAt.slice(0, 10)}`, cardX + 28, cardY + 38)

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 34px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
  const title = opts.repo.name.length > 28 ? opts.repo.name.slice(0, 27) + '…' : opts.repo.name
  ctx.fillText(title, cardX + 28, cardY + 80)

  const rawDesc = opts.repo.description || '星码漫游 · CodeOrbit 公开星球明信片'
  const desc = rawDesc.length > 44 ? rawDesc.slice(0, 43) + '…' : rawDesc
  ctx.fillStyle = '#cdd4f5'
  ctx.font = '500 16px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(desc, cardX + 28, cardY + 110)

  // Language proportion color bar + legend
  const langs = opts.repo.languages.slice(0, 5)
  const barX = cardX + 28
  const barY = cardY + 128
  const barW = cardW - 56
  const barH = 10
  if (langs.length) {
    ctx.save()
    roundRect(ctx, barX, barY, barW, barH, 5)
    ctx.clip()
    let cursor = barX
    const total = langs.reduce((s, l) => s + Math.max(0.01, ratio(opts.repo, l)), 0)
    for (const l of langs) {
      const w = (Math.max(0.01, ratio(opts.repo, l)) / total) * barW
      ctx.fillStyle = l.color
      ctx.fillRect(cursor, barY, w + 1, barH)
      cursor += w
    }
    ctx.restore()

    let lx = barX
    ctx.font = '700 13px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
    for (const l of langs.slice(0, 4)) {
      const text = l.name + (opts.repo.bytes ? ' ' + percent(ratio(opts.repo, l)) : '')
      ctx.fillStyle = l.color
      ctx.beginPath()
      ctx.arc(lx + 5, barY + 23, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#e5eaff'
      ctx.fillText(text, lx + 14, barY + 27)
      lx += ctx.measureText(text).width + 32
    }
  }

  // Bottom-right subtle brand tag
  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(218, 224, 255, 0.72)'
  ctx.font = '700 17px "Nunito", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText('星码漫游 · CodeOrbit', W - 58, H - 56)

  return out.toDataURL('image/png')
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
