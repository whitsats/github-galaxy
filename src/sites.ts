import { Euler, Quaternion, Vector3, type Group } from 'three'
import { critterFootRadius, critterRadius } from './critters'
import { terrainProbe, walkerSpot } from './footing'
import { clamp } from './layout'
import { planetScale, ratio, themeOf, type Repo, type Theme } from './model'
import { edge, surface } from './planets'
import type { Regions } from './regions'

export type Obstacle = { center: Vector3; radius: number; gate?: number }
export type LandingPad = {
  dir: Vector3
  floor: number
  radius: number
  hatch: Vector3
}
export type Resident = {
  id: string
  name: string
  langIndex: number
  dir: Vector3
  scale: number
  radius: number
  floor: number
  phase: number
}

const BRIDGE_CENTER = surface('forest', 0.45, edge('forest', 0.45)).normalize()

export function arrivalRotation(theme: Theme) {
  return new Quaternion().setFromEuler(
    theme === 'forest'
      ? new Euler(0.349, -0.286, 0.077)
      : theme === 'ice'
        ? new Euler(0.209, -0.566, 0.185)
        : new Euler(0.165, -0.455, 0.039),
  )
}

export function allObstacles(planet: Group, includeShip = false): Obstacle[] {
  const base = (planet.userData.obstacles as Obstacle[] | undefined) ?? []
  const critters = (planet.userData.critters as Obstacle[] | undefined) ?? []
  const ship = includeShip ? (planet.userData.shipObstacle as Obstacle | undefined) : undefined
  return ship ? [...base, ...critters, ship] : [...base, ...critters]
}

const anchors: Record<Theme, [number, number][]> = {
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

export function dryEnough(theme: Theme, p: Vector3, extra = 0) {
  const forest = theme === 'forest'
  const a = Math.atan2(forest ? p.y : p.x, p.z)
  const shore = Math.asin(forest ? p.x : p.y) - edge(theme, a)
  if (forest) {
    if (Math.abs(shore) < 0.21 + extra) return false
    if (p.distanceTo(BRIDGE_CENTER) < 0.28 + extra) return false
    return true
  }
  if (theme === 'ice') return shore >= 0.13 + extra
  // Peach worlds have solid frosting above and solid cake below; only the rolled cliff rim is off-limits.
  return shore >= 0.13 + extra || shore <= -(0.28 + extra)
}

const sampleX = new Vector3()
const sampleZ = new Vector3()
const samplePt = new Vector3()

function levelFloor(
  probe: (n: Vector3) => number,
  dir: Vector3,
  footRadius: number,
  maxSpread: number,
): number | null {
  const center = probe(dir)
  if (footRadius <= 0.005) return center
  if (Math.abs(dir.x) < 0.92) sampleZ.set(1, 0, 0).cross(dir).normalize()
  else sampleZ.set(0, 0, 1).cross(dir).normalize()
  sampleX.crossVectors(dir, sampleZ).normalize()
  let min = center,
    max = center
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    samplePt
      .copy(dir)
      .addScaledVector(sampleX, dx * footRadius)
      .addScaledVector(sampleZ, dz * footRadius)
      .normalize()
    const h = probe(samplePt)
    if (h < min) min = h
    if (h > max) max = h
  }
  if (max - min > maxSpread) return null
  return max
}

function initialCrewLocal(theme: Theme) {
  const inv = arrivalRotation(theme).invert()
  return {
    visitor: walkerSpot(theme, false).applyQuaternion(inv).normalize(),
    pilot: walkerSpot(theme, true).applyQuaternion(inv).normalize(),
  }
}

export const SHIP_PAD_RADIUS = 0.108

// Pick a flat, dry, obstacle-free touchdown pad near the explorers in the arrival view.
export function landingPad(repo: Repo, planet: Group): LandingPad {
  const theme = themeOf(repo)
  const probe = terrainProbe(planet, theme, !!repo.isEmpty)
  const obstacles = (planet.userData.obstacles as Obstacle[] | undefined) ?? []
  const { visitor, pilot } = initialCrewLocal(theme)
  const inv = arrivalRotation(theme).invert()
  // Aim just behind and to the side of the arrival walkers so touchdown is framed cleanly.
  const preferredCam =
    theme === 'ice'
      ? new Vector3(-0.34, 0.56, Math.sqrt(1 - 0.34 * 0.34 - 0.56 * 0.56))
      : theme === 'forest'
        ? new Vector3(0.42, 0.65, Math.sqrt(1 - 0.42 * 0.42 - 0.65 * 0.65))
        : new Vector3(0.42, 0.63, Math.sqrt(1 - 0.42 * 0.42 - 0.63 * 0.63))
  const anchor = preferredCam.clone().applyQuaternion(inv).normalize()
  let best = Infinity
  let chosen = anchor.clone()
  let chosenFloor = probe(anchor)

  const search = (margin: number, maxSpread: number) => {
    const candidates: { p: Vector3; score: number }[] = []
    for (const p of sites) {
      const dVisitor = p.distanceTo(visitor)
      const dPilot = p.distanceTo(pilot)
      if (dVisitor < 0.19 || dVisitor > 0.52 || dPilot < 0.16) continue
      if (theme === 'forest' && p.distanceTo(BRIDGE_CENTER) < 0.34) continue
      if (!repo.isEmpty && !dryEnough(theme, p, 0.015)) continue
      if (obstacles.some((b) => p.distanceToSquared(b.center) < (b.radius + SHIP_PAD_RADIUS + margin) ** 2))
        continue
      const cam = p.clone().applyQuaternion(arrivalRotation(theme))
      if (cam.z < 0.25 || cam.y < 0.2) continue
      const score = p.distanceToSquared(anchor) + Math.abs(dVisitor - 0.28) * 0.35
      candidates.push({ p, score })
    }
    candidates.sort((a, b) => a.score - b.score)
    for (let i = 0; i < Math.min(24, candidates.length); i++) {
      const { p, score } = candidates[i]
      const floor = repo.isEmpty ? 1 : levelFloor(probe, p, 0.085, maxSpread)
      if (floor == null) continue
      best = score
      chosen = p.clone()
      chosenFloor = floor
      return
    }
  }
  search(0.055, 0.018)
  if (!Number.isFinite(best)) search(0.025, 0.032)

  // Hatch sits on the side of the rocket facing the visitor's standing spot.
  const hatch = chosen.clone().lerp(visitor, 0.34).normalize()
  return { dir: chosen, floor: chosenFloor, radius: SHIP_PAD_RADIUS, hatch }
}

function allocateCounts(repo: Repo, langs: Repo['languages']) {
  const scale = planetScale(repo)
  const target = repo.isFork
    ? Math.max(langs.length, 8)
    : Math.max(langs.length, Math.round(9 + 5 * clamp((scale - 0.58) / 0.55)))
  const counts = langs.map(() => 1)
  let remaining = Math.max(0, target - langs.length)
  if (!remaining) return counts
  const shares = langs.map((l) => Math.max(0.001, ratio(repo, l)))
  const totalShare = shares.reduce((a, b) => a + b, 0)
  const remainders: { i: number; rem: number }[] = []
  for (let i = 0; i < langs.length; i++) {
    const exact = (shares[i] / totalShare) * remaining
    const whole = Math.floor(exact)
    counts[i] += whole
    remainders.push({ i, rem: exact - whole })
  }
  let assigned = counts.reduce((a, b) => a + b, 0)
  remainders.sort((a, b) => b.rem - a.rem || a.i - b.i)
  for (let k = 0; assigned < target && k < remainders.length; k++) {
    counts[remainders[k].i]++
    assigned++
  }
  return counts
}

export function locals(repo: Repo, planet: Group, pad?: LandingPad, limit?: number): Resident[] {
  const langs = repo.languages.slice(0, 8)
  if (!langs.length) return []
  const theme = themeOf(repo)
  const regions = planet.userData.regions as Regions | undefined
  const probe = terrainProbe(planet, theme, !!repo.isEmpty)
  const { visitor, pilot } = initialCrewLocal(theme)
  const blockers: Obstacle[] = [...((planet.userData.obstacles as Obstacle[] | undefined) ?? [])]
  if (pad) blockers.push({ center: pad.dir, radius: pad.radius + 0.045 })
  // Keep the forest bridge deck and both bridge entrances wide open for smooth crossing.
  if (theme === 'forest') blockers.push({ center: BRIDGE_CENTER, radius: 0.28 })
  // Reserve standing room around the initial arrival walkers so critters never spawn on top of them.
  blockers.push({ center: visitor, radius: 0.12 }, { center: pilot, radius: 0.115 })

  const counts = allocateCounts(repo, langs)
  // Put each language's primary representative first so language index lookup stays stable,
  // followed by companion residents distributed round-robin across the globe.
  const queue: { lang: (typeof langs)[number]; langIndex: number; copy: number }[] = []
  const maxCopy = Math.max(...counts)
  for (let copy = 0; copy < maxCopy; copy++) {
    for (let langIndex = 0; langIndex < langs.length; langIndex++) {
      if (copy < counts[langIndex]) queue.push({ lang: langs[langIndex], langIndex, copy })
    }
  }
  const activeQueue = limit ? queue.slice(0, limit) : queue

  const placed: Resident[] = []
  activeQueue.forEach(({ lang, langIndex, copy }, order) => {
    const share = ratio(repo, lang)
    const primaryScale = 0.116 + 0.064 * Math.sqrt(share)
    const copyFactor = copy === 0 ? 1 : 0.8 + ((order * 37 + langIndex * 13) % 17) / 100
    const scale = primaryScale * copyFactor
    const radius = critterRadius(lang.name) * scale
    const footRadius = Math.max(0.025, critterFootRadius(lang.name) * scale * 0.72)

    let anchor: Vector3
    if (copy === 0 && anchors[theme][langIndex]) {
      const [ax, ay] = anchors[theme][langIndex]
      anchor = new Vector3(ax, ay, Math.sqrt(Math.max(0, 1 - ax * ax - ay * ay)))
    } else {
      // Spread companions across both front and back hemispheres using a golden-angle spiral.
      const y = clamp(0.76 - ((order * 0.6180339887) % 1) * 1.48, -0.78, 0.78)
      const r = Math.sqrt(Math.max(0, 1 - y * y))
      const theta = order * 2.39996323 + langIndex * 0.7
      anchor = new Vector3(r * Math.sin(theta), y, r * Math.cos(theta)).normalize()
    }

    const pick = (
      margin: number,
      siblingGap: number,
      maxSpread: number,
    ): { dir: Vector3; floor: number } | null => {
      // Score purely by geometry first, then ray-probe only the top-ranked candidates.
      const ranked: { p: Vector3; score: number }[] = []
      const consider = (p: Vector3) => {
        if (copy === 0 && langIndex < 3 && p.z < 0.22) return
        if (!repo.isEmpty && !dryEnough(theme, p)) return
        if (blockers.some((b) => p.distanceToSquared(b.center) < (b.radius + radius + margin) ** 2)) return
        if (
          placed.some((other) => p.distanceToSquared(other.dir) < (other.radius + radius + siblingGap) ** 2)
        )
          return
        let score = p.distanceToSquared(anchor)
        for (const other of placed) {
          if (other.langIndex === langIndex) {
            const d = p.distanceTo(other.dir)
            if (d < 0.42) score += (0.42 - d) * 1.4
          }
        }
        if (regions && regions.zone(p).name !== lang.name) score += 0.34 + Math.min(0.55, share * 2.6)
        ranked.push({ p, score })
      }
      consider(anchor)
      for (const candidate of sites) consider(candidate)
      ranked.sort((a, b) => a.score - b.score)
      for (let i = 0; i < Math.min(20, ranked.length); i++) {
        const p = ranked[i].p
        const floor = repo.isEmpty ? 1 : levelFloor(probe, p, footRadius, maxSpread)
        if (floor != null) return { dir: p.clone(), floor: floor + 0.002 }
      }
      return null
    }

    // Prefer generous walkable aisles around props and sibling critters so walkers rarely snag;
    // relax gracefully on dense worlds without ever violating true silhouette bounds.
    const spot =
      pick(0.11, 0.125, 0.015) ??
      pick(0.058, 0.078, 0.022) ??
      (copy === 0 ? pick(0.022, 0.036, 0.03) : null)
    if (!spot) return

    placed.push({
      id: `${lang.name}-${copy}`,
      name: lang.name,
      langIndex,
      dir: spot.dir,
      scale,
      radius,
      floor: spot.floor,
      phase: order * 1.37 + spot.dir.x * 5,
    })
  })

  return placed
}

// A creature can be visited from any direction. Turn the globe just enough
// to frame it alongside both walkers on open ground, away from steps and water.
export function meetAt(
  planet: Group,
  theme: Theme,
  residents: Resident[],
  index: number | Vector3,
  current: Quaternion,
) {
  const site = typeof index === 'number' ? residents[index] : { dir: index }
  if (!site) return null
  const obstacles = allObstacles(planet, true)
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
              Math.max(0, b.radius + (b.radius > 0.19 ? 0.15 : 0.095) - ground.distanceTo(b.center)) * 3.2
          }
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
