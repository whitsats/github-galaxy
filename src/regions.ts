import { Color, MathUtils, type Matrix4, type Vector3 } from 'three'
import { marks, ratio, type Repo, type Theme } from './model.ts'

// Surface, lower layer, crown or crystal, fruit. Colors are in sRGB and all
// blending is done in the same linear color space as the terrain vertices.
const dyes: Record<string, [string, string, string, string]> = {
  Python: ['#6eda59', '#37bc73', '#18be68', '#ff9a26'],
  PHP: ['#83e7b0', '#4cbbad', '#ad85ec', '#ecd0ff'],
  CSS: ['#a7d557', '#70c5a6', '#ec68ab', '#ffe872'],
  Go: ['#79e0aa', '#22b9bb', '#0cbeae', '#fff18b'],
  Shell: ['#a3cf3c', '#6cba36', '#78ae25', '#f58751'],
  JavaScript: ['#ffed99', '#ffae43', '#ffb724', '#ffff97'],
  HTML: ['#ffa7bf', '#f24c76', '#fb436d', '#ffd5ae'],
  Java: ['#ffd99c', '#ad6846', '#e47739', '#743d30'],
  Ruby: ['#ff98aa', '#cb174f', '#e71854', '#ffbdc5'],
  Swift: ['#ffc483', '#f54a35', '#f45638', '#ffe882'],
  Rust: ['#ffbf84', '#c04f27', '#dd592a', '#a9efdc'],
  Kotlin: ['#fbbcdf', '#a057c5', '#be53e6', '#ffb231'],
  TypeScript: ['#cceaff', '#2999ea', '#39abff', '#b3faff'],
  'C++': ['#c2f7ff', '#25b4cd', '#1eb8eb', '#b1ffff'],
  C: ['#def0ff', '#738fc4', '#6f80cf', '#d9f7ff'],
  'C#': ['#e4dcff', '#8652dc', '#a457fd', '#ffcdf6'],
  Astro: ['#ffd8d3', '#7555c5', '#ff834e', '#ffeeb1'],
  Lua: ['#d0daff', '#4041a8', '#656bef', '#f6efaa'],
  GDScript: ['#b7f3fa', '#0d8fa9', '#18b8c4', '#b5ffda'],
}

function pigment(name: string, fallback: string, share: number, theme: Theme, hue: number) {
  const [surface, base, canopy, fruit] = dyes[name] ?? [fallback, fallback, fallback, '#ffe382']
  const biome = marks[name]?.[1] ?? theme
  const native = biome === theme
  const dye = (hex: string) => new Color(hex).offsetHSL(hue, 0, 0)
  const strength = native ? (theme === 'forest' ? 0.54 : 0.76) : 0.84
  return {
    name,
    biome,
    share,
    surface: dye(surface),
    base: dye(base),
    canopy: dye(canopy),
    fruit,
    strength,
    native,
  }
}

type Region = ReturnType<typeof pigment> & { end: number }

export class Regions {
  private theme: Theme
  private bands: Region[] = []
  private phase: number
  private tilt: number
  private pigment = new Color()

  constructor(repo: Repo, theme: Theme, seed: number) {
    this.theme = theme
    // A stable shift per repository keeps two single-language worlds distinct.
    this.phase = (seed % 251) * 0.11
    this.tilt = (((seed >>> 6) % 59) - 29) * 0.004
    const hue = (((seed >>> 13) % 51) - 25) * 0.0011
    const langs = [...repo.languages]
    // Put the two largest regions on opposite banks near the two main toys.
    if (langs.length > 2) langs.push(...langs.splice(1, 1))
    let end = 0
    for (const l of langs) {
      const share = ratio(repo, l)
      if (!(share > 0)) continue
      end += share
      this.bands.push({ ...pigment(l.name, l.color, share, theme, hue), end })
    }
    // GitHub can return only the leading languages. Keep the remainder neutral.
    if (end < 0.9999) {
      this.bands.push({ ...pigment('', '#c1cbec', 0, theme, 0), strength: 0, end: 1 })
    }
  }

  private fraction(x: number, y: number, z: number) {
    // The x-coordinate of a unit sphere has uniform area density. Twisting each
    // horizontal circle by the same angle at a given height preserves that area.
    const inv = 1 / Math.sqrt(x * x + y * y + z * z)
    const h = y * inv
    const a = this.tilt + 0.14 * Math.sin(6 * h + this.phase) + 0.06 * Math.cos(13 * h)
    return 0.5 - 0.5 * (x * Math.cos(a) + z * Math.sin(a)) * inv
  }

  private index(f: number) {
    let i = 0
    while (i < this.bands.length - 1 && f > this.bands[i].end) i++
    return i
  }

  // Tint the terrain before applying local grain, relief and ambient shadows.
  tint(p: Vector3, color: Color, side: number, offset: number) {
    const f = this.fraction(p.x, p.y, p.z)
    const forest = this.theme === 'forest'
    const top = forest || (side || offset) > 0
    const layer = top ? 'surface' : 'base'
    // Leave the middle of the cross-section intact: icing, river gravel and snow lip.
    const edge = side
      ? 1
      : forest
        ? MathUtils.smoothstep(Math.abs(offset), 1.18, 1.55)
        : MathUtils.smoothstep(Math.abs(offset), 0.035, top ? 0.078 : this.theme === 'ice' ? 0.14 : 0.255)
    if (!edge) return
    // Integrate the falloff over each interval. Even the very narrow strips of
    // a polyglot repository contribute smoothly, without hard borders.
    const radius = 0.052
    let sum = 0,
      previous = 0
    this.pigment.setRGB(0, 0, 0)
    for (let i = this.index(f - radius); i < this.bands.length; i++) {
      const band = this.bands[i]
      const next = i === this.bands.length - 1 ? 1 : MathUtils.smoothstep(band.end, f - radius, f + radius)
      const weight = (next - previous) * band.strength * edge
      this.pigment.r += band[layer].r * weight
      this.pigment.g += band[layer].g * weight
      this.pigment.b += band[layer].b * weight
      sum += weight
      if (next === 1) break
      previous = next
    }
    color.multiplyScalar(1 - sum).add(this.pigment)
  }

  // Sample once per prop rather than tinting every leaf vertex on every frame.
  zone(p: Vector3) {
    return this.bands[this.index(this.fraction(p.x, p.y, p.z))]
  }
  at(frame: Matrix4) {
    const m = frame.elements
    return this.bands[this.index(this.fraction(m[12], m[13], m[14]))]
  }
}
