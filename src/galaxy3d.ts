export type GalaxyCamera = {
  /** Azimuthal rotation (rad) around the galaxy's own polar axis (Y). */
  spin: number
  /** Camera elevation angle above the galactic disc plane (rad). */
  elev: number
  /** Gentle screen-space roll of the galactic plane (rad). */
  roll: number
  /** Perspective camera distance in normalized galactic disc-radius units. */
  dist: number
  /** Screen center X (px), including pan offset. */
  cx: number
  /** Screen center Y (px), including pan offset. */
  cy: number
  /** Galactic disc radius in pixels (scales with viewport and zoom). */
  radius: number
}

export type ProjectedPoint = {
  /** Projected screen X (px). */
  x: number
  /** Projected screen Y (px). */
  y: number
  /** Perspective scale factor (>1 in front of center, <1 behind center). */
  persp: number
  /** Distance from camera along view ray (smaller = closer to viewer). */
  viewZ: number
  /** Normalized depth in [-1, 1], where +1 is closest foreground and -1 is farthest background. */
  depth: number
}

export const DEFAULT_ELEV = 0.455 // ~26 deg above galactic disc (classic oblique Milky Way view)
export const MIN_ELEV = 0.21 // ~12 deg near edge-on Milky Way band
export const MAX_ELEV = 1.32 // ~76 deg high spiral overview
export const DEFAULT_ROLL = -0.12 // ~-7 deg natural galactic tilt
export const DEFAULT_DIST = 3.6
export const CRUISE_SPIN_RATE = 0.048 // rad/s (~131s per full galactic revolution)
export const HOME_ORBIT = 1.14

export type GalaxyPoint = { gx: number; gy: number; gz: number }

export function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v))
}

/**
 * Compute base galactic disc radius and vertically balanced center for the viewport
 * so the tilted 3D galaxy stays completely framed across all 360 degrees of rotation.
 */
export function fitGalaxyMetrics(w: number, h: number, elev = DEFAULT_ELEV, extent = 1) {
  const sinE = Math.sin(elev)
  const cosE = Math.cos(elev)
  const nearSpan = extent * sinE * (DEFAULT_DIST / Math.max(1, DEFAULT_DIST - extent * cosE))
  const farSpan = extent * sinE * (DEFAULT_DIST / (DEFAULT_DIST + extent * cosE))
  const rollPad = Math.abs(Math.sin(DEFAULT_ROLL)) * 0.42
  const vTotal = Math.max(0.55, nearSpan + farSpan + rollPad * 2)
  const padX = clamp(w * 0.055, 42, 74)
  const padY = clamp(h * 0.09, 38, 62)
  const radiusX = (w * 0.5 - padX) / (1.05 * extent)
  const radiusY = (h - padY * 2) / vTotal
  const radius = Math.max(extent > 1 ? 36 : 76, Math.min(radiusX, radiusY))
  // Perspective stretches the front arc farther down than the back arc goes up;
  // shift the origin slightly upward so the visual bounding box sits dead center.
  const centerBias = (nearSpan - farSpan) * 0.46
  return {
    radius,
    cx: w * 0.5,
    cy: h * 0.5 - radius * centerBias,
  }
}

/**
 * Project a 3D point in galactic coordinates (gx, gy = height above disc, gz)
 * rotating counter-clockwise around the galactic polar axis Y so trailing spiral arms
 * (angle increasing outward) wind naturally behind the orbital flow.
 */
export function projectGalaxy(
  gx: number,
  gy: number,
  gz: number,
  cam: GalaxyCamera,
  spinScale = 1,
): ProjectedPoint {
  const theta = cam.spin * spinScale
  const cs = Math.cos(theta)
  const sn = Math.sin(theta)
  const rx = gx * cs + gz * sn
  const rz = -gx * sn + gz * cs

  const sinE = Math.sin(cam.elev)
  const cosE = Math.cos(cam.elev)
  const viewZ = cam.dist - (gy * sinE + rz * cosE)
  const persp = cam.dist / Math.max(0.55, viewZ)

  const ux = rx * persp
  const uy = (rz * sinE - gy * cosE) * persp

  const sinR = Math.sin(cam.roll)
  const cosR = Math.cos(cam.roll)
  const x = cam.cx + (ux * cosR - uy * sinR) * cam.radius
  const y = cam.cy + (ux * sinR + uy * cosR) * cam.radius
  const depth = clamp((cam.dist - viewZ) / 1.15, -1, 1)

  return { x, y, persp, viewZ, depth }
}

// Place the port once against the complete spiral. Timeline playback must
// never move it into a gap occupied by a planet that will appear later.
export function placeHome(planets: readonly GalaxyPoint[]): GalaxyPoint {
  const camera = {
    cx: 0,
    cy: 0,
    radius: 1,
    dist: DEFAULT_DIST,
    roll: DEFAULT_ROLL,
    spin: 0,
    elev: DEFAULT_ELEV,
  }
  const projected = planets.map(({ gx, gy, gz }) => projectGalaxy(gx, gy, gz, camera))
  let best = { gx: -HOME_ORBIT, gy: 0, gz: 0 }
  let score = -1
  for (let i = 0; i < 48; i++) {
    const angle = (i * Math.PI) / 24
    const gx = -HOME_ORBIT * Math.cos(angle)
    const gz = HOME_ORBIT * Math.sin(angle)
    const p = projectGalaxy(gx, 0, gz, camera)
    let clearance = Infinity
    for (let j = 0; j < planets.length; j++) {
      const planet = planets[j]
      const q = projected[j]
      // Check both the initial view (foreshortened) and physical separation
      // around the ring as it turns. Perspective scales the two sprites too.
      const screen = ((q.x - p.x) ** 2 + (q.y - p.y) ** 2) / ((p.persp + q.persp) / 2) ** 2
      const disc = (planet.gx - gx) ** 2 + (planet.gz - gz) ** 2
      clearance = Math.min(clearance, screen, disc * 0.55)
      if (clearance <= score) break
    }
    if (clearance > score) {
      best = { gx, gy: 0, gz }
      score = clearance
    }
  }
  return best
}

/**
 * Evaluate a 3D Catmull-Rom point between p1 and p2 (with neighbors p0 and p3) at t in [0, 1].
 */
export function catmull3D(
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  p3: readonly [number, number, number],
  t: number,
): [number, number, number] {
  const t2 = t * t
  const t3 = t2 * t
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  const z =
    0.5 *
    (2 * p1[2] +
      (-p0[2] + p2[2]) * t +
      (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 +
      (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3)
  return [x, y, z]
}
