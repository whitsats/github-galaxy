import type { Theme } from './model'

export type Gesture =
  | 'chart'
  | 'stretch'
  | 'inspect'
  | 'lean'
  | 'warm'
  | 'brush'
  | 'catch'
  | 'follow'
  | 'balance'
export type Expression = { gesture: Gesture; weight: number }

// All the seats use one room clock. A greeting has time to travel from one
// neighbour to the next, and the listener nods between the speaker's gestures.
type Cue = {
  action: 'idle' | 'wave' | 'waveLeft' | 'chat' | 'point' | 'stargaze'
  turn: number
  nod: number
  weight: number
}

export function easeGesture(t: number, duration: number) {
  const u = Math.max(0, Math.min(1, t / 0.29, (duration - t) / 0.31))
  return u * u * (3 - 2 * u)
}

// After the second greeting the last pair pass a gold star back and forth.
// The holds at each end give the receiving glove time to absorb the catch.
export function starPass(seconds: number, count: number, interrupted = -1) {
  const local = (seconds % 22) - 10.38
  const right = count - 1
  const left = right - 1
  if (left < 0 || local < 0 || local > 3.52 || interrupted === left || interrupted === right) return
  const phase = local < 1.76 ? local : 3.52 - local
  const travel = Math.max(0, Math.min(1, (phase - 0.59) / 0.82))
  const arc = 4 * travel * (1 - travel)
  const lift = (at: number) => Math.exp(-(((phase - at) / 0.18) ** 2))
  return {
    left,
    right,
    travel,
    arc,
    weight: easeGesture(local, 3.52),
    leftLift: lift(1.41),
    rightLift: lift(0.59),
  }
}

export function crewCue(seconds: number, seat: number, count: number, interrupted = -1): Cue {
  const t = seconds % 22
  const cue: Cue = { action: 'idle', turn: 0, nod: 0, weight: 0 }
  if (seat === interrupted) return cue
  // One explorer spots something first. The others follow their gaze.
  if (count === 1 || t >= 15) {
    const look = count === 1 ? (seconds % 9) - 2 : t - 15.4 - 0.42 * (count - 1 - seat)
    if (look < 0 || look > 4.1) return cue
    const delay = count > 1 && seat === count - 1 ? 1.5 : 0
    const pointing = look < delay
    cue.turn = -0.52 * easeGesture(look, 4.1)
    cue.nod = pointing ? -0.36 * easeGesture(look, 1.5) : 0
    cue.action = pointing ? 'point' : 'stargaze'
    cue.weight = pointing ? easeGesture(look, delay) : easeGesture(look - delay, 4.1 - delay)
    return cue
  }
  const first = t < 7.5
  const start = first ? 0 : count - 1
  const reply = first ? 1 : count - 2
  if ((seat !== start && seat !== reply) || interrupted === start || interrupted === reply) return cue
  const leader = seat === start
  const local = t % 7.5
  const direction = (leader ? reply : start) - seat
  cue.turn = direction * 0.71 * easeGesture(local - (leader ? 0.25 : 0.62), leader ? 6.54 : 6.17)
  const wave = local - (leader ? 0.63 : 1.39)
  const talk = local - (leader ? 3.02 : 4.72)
  const listen = local - (leader ? 5.02 : 3.42)
  if (wave >= 0 && wave < 1.46) {
    cue.action = direction > 0 ? 'wave' : 'waveLeft'
    cue.weight = easeGesture(wave, 1.46)
  } else if (talk >= 0 && talk < 1.44) {
    cue.action = 'chat'
    cue.weight = easeGesture(talk, 1.44)
  } else if (listen > 0 && listen < 1.1) {
    cue.nod = 0.4 * Math.sin((listen * Math.PI) / 0.55) ** 2
  }
  return cue
}

// Measured from the last stop, so the crew always ease into an activity.
// Leave the middle and end of the cycle free for conversation and stargazing.
export function gestureAt(
  scene: Theme | 'base',
  seconds: number,
  pilot = false,
  nearWater = false,
  nearRocket = false,
): Expression | undefined {
  if (seconds < 0) return
  const local = (seconds % 20) - (pilot ? 0.48 : 0)
  const second = local >= 10
  const progress = local - (second ? 10.8 : 2)
  if (progress <= 0 || progress >= 3.9) return
  const ramp = Math.min(1, progress / 0.65, (3.9 - progress) / 0.68)
  const weight = ramp * ramp * (3 - 2 * ramp)
  const alternate = second !== pilot
  switch (scene) {
    case 'base':
      return { gesture: nearRocket || !second ? 'chart' : 'stretch', weight }
    case 'ice':
      return { gesture: alternate ? 'brush' : 'warm', weight }
    case 'forest':
      return { gesture: nearWater || alternate ? 'lean' : 'inspect', weight }
    case 'peach':
      return { gesture: alternate ? 'follow' : 'catch', weight }
  }
}
