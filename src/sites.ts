import { Quaternion, Vector3, type Group } from 'three'
import { themeOf, ratio, type Repo, type Theme } from './model'
import { terrainProbe, walkerSpot } from './footing'
import { edge } from './planets'
import type { Regions } from './regions'

const anchors = {
  forest: [
    [0.461, 0.68],
    [-0.526, 0.581],
    [0.267, 0.066],
    [-0.67, -0.2],
  ],
  ice: [
    [0.515, 0.554],
    [-0.4, 0.59],
    [-0.22, 0.183],
    [0.63, 0.066],
  ],
  peach: [
    [0.379, 0.59],
    [-0.34, 0.66],
    [-0.5, 0.12],
    [0.62, 0.045],
  ],
}

// Evenly distributed candidates keep placements stable when a world changes
// detail level or moves between the atlas and the active landing site.
const sites = Array.from({ length: 2048 }, (_, i) => {
  const x = (i + 0.5) / 1024 - 1,
    a = i * 2.39996323,
    r = Math.sqrt(1 - x * x)
  return new Vector3(x, r * Math.sin(a), r * Math.cos(a))
})

export function locals(repo: Repo, planet: Group) {
  const theme = themeOf(repo),
    forest = theme === 'forest'
  const regions = planet.userData.regions as Regions | undefined
  const blockers: { center: Vector3; radius: number }[] = [...(planet.userData.obstacles ?? [])]
  const probe = terrainProbe(planet, theme, !!repo.isEmpty)
  return repo.languages.slice(0, 8).map((l, i) => {
    const [x, y] = anchors[theme][i] || [0.71 * Math.cos(i * 1.7), 0.61 * Math.sin(i * 1.7)]
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)) * (i > 3 ? -1 : 1)
    const anchor = new Vector3(x, y, z)
    const share = ratio(repo, l),
      scale = 0.122 + 0.088 * Math.sqrt(share)
    let best = Infinity,
      dir = anchor
    function consider(p: Vector3) {
      let score = p.distanceToSquared(anchor)
      if (score >= best) return
      if (i < 3 && p.z < 0.24) return
      const a = Math.atan2(forest ? p.y : p.x, p.z)
      const shore = Math.asin(forest ? p.x : p.y) - edge(theme, a)
      if (forest ? Math.abs(shore) < 0.18 : shore < 0.076) return
      if (blockers.some((b) => p.distanceToSquared(b.center) < (b.radius + scale * 0.57) ** 2)) return
      // A very small language may have no dry, clear site in its own band.
      // In that case prefer a neighbouring clearing over hiding the character.
      if (regions?.zone(p).name !== l.name) score += 0.26 + Math.min(0.55, share * 3)
      if (score < best) {
        best = score
        dir = p
      }
    }
    consider(anchor)
    if (best > 0) for (const candidate of sites) consider(candidate)
    blockers.push({ center: dir, radius: scale * 0.78 })
    return { name: l.name, dir, scale, floor: probe(dir) + 0.003 }
  })
}

// A creature can be visited from any direction. Turn the globe just enough
// to frame it alongside both walkers on open ground, away from steps and water.
export function meetAt(
  planet: Group,
  theme: Theme,
  sites: ReturnType<typeof locals>,
  index: number | Vector3,
  current: Quaternion,
) {
  const site = typeof index === 'number' ? sites[index] : { dir: index }
  if (!site) return null
  const obstacles: { center: Vector3; radius: number }[] = planet.userData.obstacles ?? []
  const feet = [walkerSpot(theme, false), walkerSpot(theme, true)]
  const from = site.dir.clone().applyQuaternion(current)
  const focus = new Vector3(),
    ground = new Vector3(),
    spin = new Quaternion(),
    view = new Quaternion(),
    inverse = new Quaternion()
  const best = new Quaternion()
  let cost = Infinity
  const forest = theme === 'forest'
  for (const x of [-0.24, -0.31, -0.17, -0.36, -0.11]) {
    for (const y of [0.59, 0.67, 0.51, 0.75]) {
      focus.set(x, y, Math.sqrt(1 - x * x - y * y))
      const aim = new Quaternion().setFromUnitVectors(from, focus).multiply(current)
      for (const turn of [0, 0.22, -0.22, 0.45, -0.45, 0.75, -0.75, 1.1, -1.1]) {
        let score = (x + 0.24) ** 2 + (y - 0.59) ** 2 + turn ** 2 * 0.053
        if (score >= cost) continue
        spin.setFromAxisAngle(focus, turn)
        view.multiplyQuaternions(spin, aim)
        inverse.copy(view).invert()
        for (const foot of feet) {
          ground.copy(foot).applyQuaternion(inverse)
          const a = Math.atan2(forest ? ground.y : ground.x, ground.z)
          const offset = Math.asin(forest ? ground.x : ground.y) - edge(theme, a)
          const bank = forest ? Math.abs(offset) - 0.15 : offset
          score += Math.max(0, 0.06 - bank) * 2
          for (const b of obstacles) {
            score +=
              Math.max(0, b.radius + (b.radius > 0.19 ? 0.15 : 0.09) - ground.distanceTo(b.center)) * 3
          }
          for (const other of sites)
            score += Math.max(0, 0.112 + other.scale * 0.72 - ground.distanceTo(other.dir)) * 3
        }
        if (score < cost) {
          best.copy(view)
          cost = score
        }
      }
    }
  }
  return best
}
