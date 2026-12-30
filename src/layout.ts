export type Phase = 'cover' | 'depart' | 'arrive' | 'map' | 'flight' | 'walk' | 'bye'
export type Position = { x: number; y: number; r: number }
export type UI = {
  w: number
  h: number
  mobile: boolean
  small: boolean
  slots: Position[]
  bird: Position
  ship: Position
}
export const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(x, high))
export const FLIGHT_MS = 1800
export const DEPART_MS = 1650
export const ARRIVE_MS = 1480
export function easeInterval(x: number, a = 0, b = 1) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
// One monotonic clock for the launchpad send-off: traveler walks across the bridge to board,
// bird lifts off, rocket ignites and climbs vertically before arcing toward the star chart.
export function departAt(ms: number) {
  const t = clamp(ms / DEPART_MS)
  return {
    t,
    board: easeInterval(t, 0, 0.36),
    boarded: easeInterval(t, 0.28, 0.38),
    liftoff: easeInterval(t, 0.38, 0.94),
    dockExit: easeInterval(t, 0.58, 0.98),
    birdFollow: easeInterval(t, 0.44, 1),
  }
}
// One monotonic clock for Host Star Port arrival: rocket descends vertically onto the launchpad,
// retro-flame cuts out at touchdown, W-cap bird glides down, and traveler walks across the bridge
// to wave back to the welcoming host.
export function arriveAt(ms: number) {
  const t = clamp(ms / ARRIVE_MS)
  return {
    t,
    descent: easeInterval(t, 0.02, 0.44),
    flame: 1 - easeInterval(t, 0.4, 0.48),
    birdLand: easeInterval(t, 0.34, 0.72),
    disembark: easeInterval(t, 0.46, 0.86),
    emerged: easeInterval(t, 0.44, 0.54),
    greet: easeInterval(t, 0.84, 1),
  }
}
// One timeline for the spacecraft touchdown, bird departure, planet approach and crew disembark.
export function flightAt(ms: number) {
  const t = clamp(ms / FLIGHT_MS)
  return {
    t,
    orbit: 1 - easeInterval(t, 0, 0.34),
    bird: easeInterval(t, 0, 0.46),
    approach: easeInterval(t, 0.04, 0.5),
    travel: easeInterval(t, 0, 0.5),
    touchdown: easeInterval(t, 0.48, 0.62),
    // 1 while airborne toward the pad, drops cleanly to 0 once docked on the planet surface.
    craft: 1 - easeInterval(t, 0.48, 0.54),
    crew: easeInterval(t, 0.52, 0.98),
    pilotExit: easeInterval(t, 0.52, 0.9),
    visitorExit: easeInterval(t, 0.58, 0.98),
  }
}
export function layout(w: number, h: number, z: number): UI {
  const mobile = w / h < 0.95,
    small = w < 640,
    unit = Math.min(h, w * 0.62)
  const radius = mobile ? Math.min(w * 0.218, h * 0.127) : Math.min(w * 0.111, h * 0.183)
  const points = mobile
    ? [
        [0.19, 0.591, 0.5],
        [0.5, 0.287, 1],
        [0.81, 0.591, 0.5],
      ]
    : [
        [0.19, 0.39, 0.66],
        [0.5, 0.429, 1],
        [0.81, 0.446, 0.675],
      ]
  const slots = points.map(([x, y, s]) => ({ x: x * w, y: y * h, r: s * radius * z }))
  const b = mobile ? Math.min(w * 0.115, h * 0.064) : clamp(unit * 0.089, 40, 97)
  const bird = { x: b * 1.28 + (mobile ? 4 : w * 0.017), y: h - b * 1.13 - (mobile ? 21 : 24), r: b }
  const ship = {
    x: w * (mobile ? 0.87 : 0.677),
    y: h * (mobile ? 0.416 : 0.213),
    r: mobile ? Math.min(w * 0.064, 32) : unit * 0.066,
  }
  return { w, h, mobile, small, slots, bird, ship }
}
export function trail(ui: UI) {
  const {
    slots: [a, b, c],
    mobile,
    w,
    h,
  } = ui
  if (mobile)
    return `M ${a.x} ${a.y} C ${-0.23 * w} ${0.4 * h},${0.28 * w} ${0.32 * h},${b.x} ${b.y} S ${1.14 * w} ${h * 0.35}, ${c.x} ${c.y} `
  return `M ${-0.06 * w} ${0.62 * h} C ${0.05 * w} ${0.61 * h}, ${0.082 * w} ${0.491 * h}, ${a.x} ${a.y} S ${0.325 * w} ${0.182 * h}, ${b.x} ${b.y} C ${0.608 * w} ${0.15 * h}, ${0.682 * w} ${0.182 * h}, ${c.x} ${c.y} S ${1.02 * w} ${0.6 * h}, ${1.08 * w} ${0.6 * h}`
}
