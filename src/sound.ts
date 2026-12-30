import type { Theme } from './model'

/**
 * Pure acoustic audio engine powered by real studio-recorded Yamaha C5 Grand Piano samples
 * (Salamander Grand Piano V3 by Alexander Holm, CC-BY 3.0, bundled locally in public/audio/piano/).
 * Schedule ahead of the rendering loop and fade out the previous scene's notes
 * on their own gain bus so rapid navigation preserves the current envelope.
 */

export type SoundScene = 'map' | 'walk' | 'atlas' | 'night'

/** 15 studio-recorded anchor notes spaced every minor 3rd (max ±1 semitone shift across Ds2..A5) */
export const PIANO_ANCHORS: ReadonlyArray<readonly [number, string]> = [
  [39, 'Ds2'],
  [42, 'Fs2'],
  [45, 'A2'],
  [48, 'C3'],
  [51, 'Ds3'],
  [54, 'Fs3'],
  [57, 'A3'],
  [60, 'C4'],
  [63, 'Ds4'],
  [66, 'Fs4'],
  [69, 'A4'],
  [72, 'C5'],
  [75, 'Ds5'],
  [78, 'Fs5'],
  [81, 'A5'],
]

/** Leave time for controls and the score's early notes (up to 16.1 ms). */
const CTRL_LEAD = 0.05
export function nextBeatTime(planned: number, now: number) {
  return Math.max(planned, now + CTRL_LEAD + 0.017)
}

// A compressor can pass short transients. Keep the normal mix linear and
// round the loudest peaks before the destination clamps them to full scale.
export function outputCurve() {
  const curve = new Float32Array(4097)
  for (let i = 0; i < curve.length; i++) {
    const x = 2 * i / (curve.length - 1) - 1
    const over = Math.abs(x) - 0.62
    curve[i] = over <= 0 ? x : Math.sign(x) * (0.62 + 0.23 * Math.tanh(over / 0.23))
  }
  return curve
}

type BarSpec = {
  bass: number
  chord: readonly number[]
  melody: ReadonlyArray<readonly [number, number, number, number]>
}

type Piece = {
  stepsPerBar: number
  stepSec: number
  arpPattern: readonly number[]
  arpVel: readonly number[]
  scale: readonly number[]
  bars: readonly BarSpec[]
}

const PIECES: Record<Theme, Piece> = {
  // Forest: Bright sunny morning stroll in C Major
  forest: {
    stepsPerBar: 8,
    stepSec: 0.31,
    arpPattern: [0, 2, 1, 3, -1, 2, 1, -1],
    arpVel: [0.56, 0.42, 0.46, 0.5, 0, 0.44, 0.38, 0],
    scale: [60, 62, 64, 67, 69, 72, 74, 76],
    bars: [
      {
        bass: 48,
        chord: [55, 60, 62, 64],
        melody: [
          [0, 67, 0.78, 1.4],
          [2, 72, 0.84, 1.6],
          [4, 74, 0.8, 1.4],
          [6, 76, 0.86, 1.9],
        ],
      },
      {
        bass: 47,
        chord: [55, 59, 62, 64],
        melody: [
          [0, 74, 0.82, 1.6],
          [3, 71, 0.74, 1.3],
          [5, 74, 0.8, 1.5],
          [7, 79, 0.82, 1.4],
        ],
      },
      {
        bass: 41,
        chord: [57, 60, 64, 67],
        melody: [
          [0, 76, 0.84, 1.6],
          [2, 77, 0.8, 1.3],
          [4, 76, 0.82, 1.5],
          [6, 72, 0.76, 1.8],
        ],
      },
      {
        bass: 43,
        chord: [55, 57, 60, 62],
        melody: [
          [0, 74, 0.8, 2.2],
          [6, 72, 0.7, 1.2],
          [7, 74, 0.74, 1.2],
        ],
      },
      {
        bass: 48,
        chord: [55, 60, 64, 67],
        melody: [
          [0, 76, 0.86, 1.6],
          [2, 79, 0.88, 1.8],
          [5, 76, 0.78, 1.3],
          [7, 74, 0.74, 1.2],
        ],
      },
      {
        bass: 41,
        chord: [57, 60, 64, 69],
        melody: [
          [0, 72, 0.82, 1.5],
          [2, 74, 0.8, 1.4],
          [4, 76, 0.84, 1.7],
          [6, 72, 0.76, 1.6],
        ],
      },
      {
        bass: 43,
        chord: [55, 59, 62, 67],
        melody: [
          [0, 74, 0.82, 1.5],
          [2, 76, 0.84, 1.5],
          [4, 74, 0.78, 1.4],
          [6, 71, 0.74, 1.5],
        ],
      },
      {
        bass: 48,
        chord: [55, 60, 62, 67],
        melody: [
          [0, 72, 0.82, 2.5],
          [5, 76, 0.72, 1.6],
        ],
      },
    ],
  },

  // Peach: Cheerful pastel afternoon waltz in F Major
  peach: {
    stepsPerBar: 6,
    stepSec: 0.31,
    arpPattern: [0, 1, 2, 3, 2, -1],
    arpVel: [0.56, 0.44, 0.48, 0.52, 0.4, 0],
    scale: [65, 67, 69, 72, 74, 77, 79, 81],
    bars: [
      {
        bass: 41,
        chord: [53, 57, 60, 64],
        melody: [
          [0, 69, 0.8, 1.4],
          [2, 72, 0.82, 1.4],
          [3, 74, 0.84, 1.8],
          [5, 72, 0.74, 1.2],
        ],
      },
      {
        bass: 40,
        chord: [55, 60, 62, 64],
        melody: [
          [0, 76, 0.84, 1.6],
          [3, 72, 0.78, 1.6],
          [5, 74, 0.74, 1.2],
        ],
      },
      {
        bass: 46,
        chord: [53, 57, 60, 62],
        melody: [
          [0, 77, 0.86, 1.8],
          [3, 74, 0.8, 1.5],
          [5, 72, 0.74, 1.2],
        ],
      },
      {
        bass: 48,
        chord: [55, 58, 60, 62],
        melody: [
          [0, 74, 0.8, 2.2],
          [4, 72, 0.72, 1.3],
        ],
      },
      {
        bass: 41,
        chord: [53, 57, 60, 67],
        melody: [
          [0, 77, 0.86, 1.6],
          [2, 79, 0.86, 1.5],
          [3, 81, 0.84, 1.9],
          [5, 79, 0.74, 1.2],
        ],
      },
      {
        bass: 46,
        chord: [53, 57, 62, 65],
        melody: [
          [0, 77, 0.84, 1.7],
          [3, 74, 0.8, 1.6],
          [5, 77, 0.76, 1.2],
        ],
      },
      {
        bass: 48,
        chord: [55, 57, 60, 64],
        melody: [
          [0, 79, 0.84, 1.6],
          [2, 76, 0.78, 1.4],
          [4, 74, 0.76, 1.5],
        ],
      },
      {
        bass: 41,
        chord: [53, 57, 60, 67],
        melody: [
          [0, 72, 0.82, 2.4],
          [4, 77, 0.74, 1.5],
        ],
      },
    ],
  },

  // Ice: Bright sunlit snow & twinkling starlight in radiant D Major
  ice: {
    stepsPerBar: 6,
    stepSec: 0.34,
    arpPattern: [0, 1, 2, 3, -1, 2],
    arpVel: [0.54, 0.44, 0.48, 0.52, 0, 0.4],
    scale: [62, 64, 66, 69, 71, 74, 76, 78, 81],
    bars: [
      {
        bass: 50,
        chord: [57, 61, 64, 66],
        melody: [
          [0, 74, 0.82, 1.7],
          [2, 78, 0.84, 1.6],
          [4, 81, 0.82, 1.9],
        ],
      },
      {
        bass: 49,
        chord: [57, 61, 64, 66],
        melody: [
          [0, 78, 0.82, 1.8],
          [3, 76, 0.78, 1.6],
          [5, 74, 0.72, 1.3],
        ],
      },
      {
        bass: 43,
        chord: [55, 59, 62, 66],
        melody: [
          [0, 71, 0.8, 1.6],
          [2, 74, 0.82, 1.5],
          [3, 78, 0.84, 1.9],
          [5, 76, 0.74, 1.2],
        ],
      },
      {
        bass: 45,
        chord: [55, 59, 61, 64],
        melody: [
          [0, 76, 0.8, 2.2],
          [4, 74, 0.72, 1.3],
        ],
      },
      {
        bass: 50,
        chord: [57, 62, 64, 66],
        melody: [
          [0, 78, 0.84, 1.6],
          [2, 81, 0.86, 1.8],
          [4, 78, 0.78, 1.4],
          [5, 76, 0.74, 1.2],
        ],
      },
      {
        bass: 43,
        chord: [55, 59, 64, 66],
        melody: [
          [0, 74, 0.82, 1.7],
          [3, 78, 0.82, 1.6],
          [5, 76, 0.74, 1.2],
        ],
      },
      {
        bass: 45,
        chord: [57, 61, 64, 69],
        melody: [
          [0, 76, 0.82, 1.6],
          [2, 78, 0.82, 1.5],
          [4, 76, 0.76, 1.5],
        ],
      },
      {
        bass: 50,
        chord: [57, 62, 64, 66],
        melody: [
          [0, 74, 0.82, 2.5],
          [4, 78, 0.74, 1.6],
        ],
      },
    ],
  },
}

/**
 * Click-free AudioParam transition helper strictly scheduled in the future (`at >= currentTime + 50ms`).
 */
function holdParam(param: AudioParam, at: number) {
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(at)
  } else {
    const cur = param.value
    param.cancelScheduledValues(at)
    param.setValueAtTime(cur, at)
  }
}

function smoothTarget(param: AudioParam, target: number, at: number, tau: number) {
  holdParam(param, at)
  param.setTargetAtTime(target, at, tau)
}

/** Subtle energy-normalized studio room impulse response (convolver.normalize = false) */
function createSubtleHallIR(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate
  const len = Math.floor(sr * 1.25)
  const buf = ctx.createBuffer(2, len, sr)
  const preDelay = Math.floor(sr * 0.022)

  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let seed = (ch === 0 ? 0x6a09e667 : 0xbb67ae85) >>> 0
    let lp1 = 0
    let lp2 = 0
    for (let i = preDelay; i < len; i++) {
      const t = (i - preDelay) / sr
      seed = (seed * 1664525 + 1013904223) >>> 0
      const u1 = Math.max(1e-6, seed / 0xffffffff)
      seed = (seed * 1664525 + 1013904223) >>> 0
      const u2 = seed / 0xffffffff
      const g = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
      const alpha = Math.max(0.05, 0.22 * Math.exp(-t * 1.7))
      lp1 += (g - lp1) * alpha
      lp2 += (lp1 - lp2) * alpha
      const rise = Math.min(1, t / 0.05)
      d[i] = lp2 * rise * Math.exp(-t / 0.31)
    }
    const fadeOut = Math.floor(sr * 0.12)
    for (let i = len - fadeOut; i < len; i++) {
      d[i] *= 0.5 + 0.5 * Math.cos((Math.PI * (i - (len - fadeOut))) / fadeOut)
    }
  }

  let energySq = 0
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) energySq += d[i] * d[i]
  }
  const norm = 0.22 / Math.sqrt(Math.max(1e-9, energySq / 2))
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] *= norm
  }
  return buf
}

/** Soft muted felt/wood tap for UI clicks, footsteps & camera shutter */
function createWoodTapBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.max(64, Math.floor(ctx.sampleRate * 0.02))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  let seed = 0x51a7c3
  let lp1 = 0
  let lp2 = 0
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const raw = (seed / 0xffffffff) * 2 - 1
    lp1 += (raw - lp1) * 0.11
    lp2 += (lp1 - lp2) * 0.11
    d[i] = lp2 * Math.sin((Math.PI * i) / (len - 1)) ** 2 * 1.6
  }
  return buf
}

/** Soft warm filtered air breath for jump hop & rocket rev */
function createAirBuffer(ctx: BaseAudioContext): AudioBuffer {
  const len = Math.max(256, Math.floor(ctx.sampleRate * 0.65))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  let seed = 0x9b2f11
  let lp = 0
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const raw = (seed / 0xffffffff) * 2 - 1
    lp += (raw - lp) * 0.04
    d[i] = lp * Math.sin((Math.PI * i) / (len - 1)) * 2.0
  }
  return buf
}

export type DecodedPianoSample = {
  midi: number
  buffer: AudioBuffer
  trimOffset: number
}

type TrackedNote = {
  env: GainNode
  startTime: number
  endTime: number
}

export type BgmLayer = {
  softIn: BiquadFilterNode
  brightIn: BiquadFilterNode
  gain: GainNode
  notes: TrackedNote[]
}

export type AudioBus = {
  ctx: BaseAudioContext
  master: GainNode
  dryBus: GainNode
  sfxBus: GainNode
  bgmSceneGain: GainNode
  bgmSceneTone: BiquadFilterNode
  roomSend: GainNode
  woodTap: AudioBuffer
  airBuf: AudioBuffer
  samples: DecodedPianoSample[]
  activeLayer: BgmLayer
}

function detectLeadingOffset(buf: AudioBuffer): number {
  const d = buf.getChannelData(0)
  const maxScan = Math.min(d.length, Math.floor(buf.sampleRate * 0.08))
  for (let i = 0; i < maxScan; i++) {
    if (Math.abs(d[i]) > 0.0025) {
      return Math.max(0, (i - 20) / buf.sampleRate)
    }
  }
  return 0
}

export async function loadPianoSamples(
  bus: AudioBus,
  baseUrl = './audio/piano/',
): Promise<DecodedPianoSample[]> {
  if (bus.samples.length > 0) return bus.samples
  const results = await Promise.allSettled(
    PIANO_ANCHORS.map(async ([midi, name]) => {
      const res = await fetch(`${baseUrl}${name}.mp3`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const ab = await res.arrayBuffer()
      const buffer = await bus.ctx.decodeAudioData(ab)
      return { midi, buffer, trimOffset: detectLeadingOffset(buffer) }
    }),
  )
  const loaded: DecodedPianoSample[] = []
  for (const r of results) {
    if (r.status === 'fulfilled') loaded.push(r.value)
  }
  loaded.sort((a, b) => a.midi - b.midi)
  bus.samples = loaded
  return loaded
}

function nearestSample(samples: DecodedPianoSample[], midi: number): DecodedPianoSample | null {
  if (!samples.length) return null
  let best = samples[0]
  let bestDist = Math.abs(best.midi - midi)
  for (let i = 1; i < samples.length; i++) {
    const dist = Math.abs(samples[i].midi - midi)
    if (dist < bestDist) {
      best = samples[i]
      bestDist = dist
    }
  }
  return best
}

/**
 * Lightweight BGM layer with 2 static shared tone buses (soft felt accompaniment + clear melody)
 * and a single pure GainNode fader — zero per-note BiquadFilter churn and zero filter-sweep pops.
 */
export function createBgmLayer(
  bus: {
    ctx: BaseAudioContext
    bgmSceneTone: BiquadFilterNode
    roomSend: GainNode
  },
  initialGain = 1,
): BgmLayer {
  const { ctx, bgmSceneTone, roomSend } = bus
  const softIn = ctx.createBiquadFilter()
  softIn.type = 'lowpass'
  softIn.frequency.value = 2150
  softIn.Q.value = 0.5

  const brightIn = ctx.createBiquadFilter()
  brightIn.type = 'lowpass'
  brightIn.frequency.value = 4600
  brightIn.Q.value = 0.5

  const gain = ctx.createGain()
  gain.gain.value = initialGain

  softIn.connect(gain)
  brightIn.connect(gain)
  gain.connect(bgmSceneTone)
  gain.connect(roomSend)

  return { softIn, brightIn, gain, notes: [] }
}

/**
 * Smoothly fades out an outgoing BGM layer starting strictly in the future (`at`).
 * NEVER calls src.stop() on imminent or playing notes (which causes hard-chop pops under frame jitter);
 * instead cleanly silences far-future lookahead notes via their GainNode and fades the layer smoothly to 0.
 */
export function fadeOutBgmLayer(ctx: BaseAudioContext, layer: BgmLayer, at: number, fadeSec = 1.2) {
  // Only mute notes strictly well in the future (> at + 0.14s) via gain=0; never chop playing notes!
  const safeCutoff = at + 0.14
  for (const note of layer.notes) {
    if (note.startTime > safeCutoff) {
      note.env.gain.cancelScheduledValues(at)
      note.env.gain.setValueAtTime(0, at)
    }
  }
  layer.notes.length = 0

  holdParam(layer.gain.gain, at)
  layer.gain.gain.setTargetAtTime(0, at, fadeSec * 0.25)
  // Keep cleanup on the audio clock, which can pause in a background tab.
  // Once the finite sources finish, the disconnected subgraph is collectable.
  const done = ctx.createConstantSource()
  done.offset.value = 0
  done.connect(layer.gain)
  done.onended = () => {
    done.disconnect()
    layer.softIn.disconnect()
    layer.brightIn.disconnect()
    layer.gain.disconnect()
  }
  done.start(at)
  done.stop(at + fadeSec * 3)
}

export function buildAudioBus(ctx: BaseAudioContext, initialGain = 0.00001): AudioBus {
  const master = ctx.createGain()
  master.gain.value = initialGain

  const dcBlock = ctx.createBiquadFilter()
  dcBlock.type = 'highpass'
  dcBlock.frequency.value = 30
  dcBlock.Q.value = 0.5

  const warmth = ctx.createBiquadFilter()
  warmth.type = 'lowshelf'
  warmth.frequency.value = 210
  warmth.gain.value = 1.3

  const silk = ctx.createBiquadFilter()
  silk.type = 'lowpass'
  silk.frequency.value = 5000
  silk.Q.value = 0.5

  // Smooth sustained overlaps before the final peak guard.
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -2
  limiter.knee.value = 6
  limiter.ratio.value = 20
  limiter.attack.value = 0.002
  limiter.release.value = 0.14

  const dryBus = ctx.createGain()
  dryBus.gain.value = 0.88

  const sfxBus = ctx.createGain()
  sfxBus.gain.value = 0.80
  sfxBus.connect(dryBus)

  const bgmSceneTone = ctx.createBiquadFilter()
  bgmSceneTone.type = 'lowpass'
  bgmSceneTone.frequency.value = 4800
  bgmSceneTone.Q.value = 0.5

  const bgmSceneGain = ctx.createGain()
  bgmSceneGain.gain.value = 1.0

  bgmSceneTone.connect(bgmSceneGain)
  bgmSceneGain.connect(dryBus)

  const roomSend = ctx.createGain()
  roomSend.gain.value = 0.34

  const convolver = ctx.createConvolver()
  convolver.normalize = false
  convolver.buffer = createSubtleHallIR(ctx)

  const roomHp = ctx.createBiquadFilter()
  roomHp.type = 'highpass'
  roomHp.frequency.value = 160
  roomHp.Q.value = 0.5

  const wetReturn = ctx.createGain()
  wetReturn.gain.value = 0.56

  roomSend.connect(convolver)
  convolver.connect(roomHp)
  roomHp.connect(wetReturn)

  dryBus.connect(dcBlock)
  wetReturn.connect(dcBlock)
  dcBlock.connect(warmth)
  warmth.connect(silk)
  const guard = ctx.createWaveShaper()
  guard.curve = outputCurve()
  silk.connect(limiter)
  limiter.connect(guard)
  guard.connect(master)
  master.connect(ctx.destination)

  const activeLayer = createBgmLayer({ ctx, bgmSceneTone, roomSend }, 1)

  return {
    ctx,
    master,
    dryBus,
    sfxBus,
    bgmSceneGain,
    bgmSceneTone,
    roomSend,
    woodTap: createWoodTapBuffer(ctx),
    airBuf: createAirBuffer(ctx),
    samples: [],
    activeLayer,
  }
}

export function schedulePianoNote(
  bus: AudioBus,
  midi: number,
  t0: number,
  velocity: number,
  duration = 2.8,
  softTouch = false,
  roomMix = 1,
  target: 'bgm' | 'sfx' = 'bgm',
) {
  const sample = nearestSample(bus.samples, midi)
  if (!sample) return
  const { ctx, sfxBus, roomSend, activeLayer } = bus

  const rate = 2 ** ((midi - sample.midi) / 12)
  const src = ctx.createBufferSource()
  src.buffer = sample.buffer
  src.playbackRate.setValueAtTime(rate, t0)

  const availSec = Math.max(0.25, (sample.buffer.duration - sample.trimOffset) / rate - 0.04)
  const playDur = Math.min(availSec, Math.max(0.22, duration))
  const fadeLen = Math.min(0.48, playDur * 0.36)

  const env = ctx.createGain()
  // Fade from silence even if the main thread missed an attack deadline.
  env.gain.value = 0
  t0 = Math.max(t0, ctx.currentTime + 0.01)
  env.gain.setValueAtTime(0, t0)
  env.gain.linearRampToValueAtTime(velocity, t0 + 0.008)
  env.gain.setValueAtTime(velocity, t0 + Math.max(0.03, playDur - fadeLen))
  env.gain.linearRampToValueAtTime(0, t0 + playDur)

  src.connect(env)

  const keyPan = Math.max(-0.42, Math.min(0.42, ((midi - 60) / 24) * 0.38))
  let outNode: AudioNode = env
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner()
    panner.pan.value = keyPan
    env.connect(panner)
    outNode = panner
  }

  if (target === 'bgm') {
    outNode.connect(softTouch ? activeLayer.softIn : activeLayer.brightIn)
    const now = ctx.currentTime
    if (activeLayer.notes.length > 40) {
      activeLayer.notes = activeLayer.notes.filter((n) => n.endTime > now)
    }
    activeLayer.notes.push({ env, startTime: t0, endTime: t0 + playDur + 0.04 })
  } else {
    outNode.connect(sfxBus)
    if (roomMix > 0) {
      if (roomMix === 1) {
        outNode.connect(roomSend)
      } else {
        const sendGain = ctx.createGain()
        sendGain.gain.value = roomMix
        outNode.connect(sendGain)
        sendGain.connect(roomSend)
      }
    }
  }

  // Start without hard buffer-duration truncation so env always finishes ramping to 0 before natural buffer end
  src.start(t0, sample.trimOffset)
  src.stop(t0 + playDur + 0.04)
}

export function schedulePieceStep(
  bus: AudioBus,
  theme: Theme,
  scene: SoundScene,
  totalStep: number,
  t0: number,
) {
  const piece = PIECES[theme]
  const totalBar = Math.floor(totalStep / piece.stepsPerBar)
  const stepInBar = totalStep % piece.stepsPerBar
  const cycle = Math.floor(totalBar / piece.bars.length)
  const barIdx = totalBar % piece.bars.length
  const bar = piece.bars[barIdx]

  const isQuiet = scene === 'night'
  const isAtlas = scene === 'atlas'
  const phraseArch = [0.92, 0.96, 1.04, 0.86, 1.05, 0.98, 0.94, 0.84][barIdx]
  const velScale = (isQuiet ? 0.82 : isAtlas ? 0.9 : 1.0) * phraseArch
  const micro = Math.sin(totalStep * 0.97 + totalBar * 0.8) * 0.014

  if (stepInBar === 0) {
    schedulePianoNote(bus, bar.bass, t0 + micro * 0.4, 0.54 * velScale, 3.1, true, 0.85, 'bgm')
  }

  const arpIdx = piece.arpPattern[stepInBar]
  if (arpIdx != null && arpIdx >= 0 && arpIdx < bar.chord.length) {
    const idx = cycle % 2 === 1 && stepInBar === piece.stepsPerBar - 1 ? Math.max(0, arpIdx - 1) : arpIdx
    const midi = bar.chord[idx]
    const roll = stepInBar === 0 ? 0.026 : 0
    schedulePianoNote(
      bus,
      midi,
      t0 + roll + micro,
      piece.arpVel[stepInBar] * 0.76 * velScale,
      2.6,
      true,
      0.95,
      'bgm',
    )
  }

  const breathBar = cycle % 3 === 2 && (barIdx === 1 || barIdx === 5)
  if (!breathBar) {
    for (const [mStep, midi, vel, dur] of bar.melody) {
      if (mStep === stepInBar) {
        const handOffset = stepInBar === 0 ? 0.018 : 0.008
        schedulePianoNote(
          bus,
          midi,
          t0 + handOffset + micro * 1.15,
          vel * 0.92 * velScale,
          dur,
          false,
          isAtlas || isQuiet ? 1.2 : 1.0,
          'bgm',
        )
      }
    }
  }
}

export function stepDurationSec(theme: Theme, scene: SoundScene) {
  const base = PIECES[theme].stepSec
  return scene === 'atlas' ? base * 1.08 : scene === 'night' ? base * 1.06 : base
}

const SCENE_PROFILES: Record<SoundScene, { toneHz: number; gain: number; room: number }> = {
  map: { toneHz: 4800, gain: 1.0, room: 0.34 },
  walk: { toneHz: 3900, gain: 0.94, room: 0.3 },
  atlas: { toneHz: 3100, gain: 0.88, room: 0.5 },
  night: { toneHz: 2500, gain: 0.82, room: 0.46 },
}

export function applySceneProfile(bus: AudioBus, scene: SoundScene, at: number, tau = 0.55) {
  const p = SCENE_PROFILES[scene]
  smoothTarget(bus.bgmSceneTone.frequency, p.toneHz, at, tau)
  smoothTarget(bus.bgmSceneGain.gain, p.gain, at, tau)
  smoothTarget(bus.roomSend.gain, p.room, at, tau)
}

export function crossfadeBgmLayer(bus: AudioBus, at: number, fadeOutSec = 1.2, swellSec = 1.35) {
  const outgoing = bus.activeLayer
  fadeOutBgmLayer(bus.ctx, outgoing, at, fadeOutSec)
  const incoming = createBgmLayer(bus, 0.45)
  const entryAt = at + 0.55
  incoming.gain.gain.setValueAtTime(0.45, at)
  incoming.gain.gain.setValueAtTime(0.45, entryAt)
  incoming.gain.gain.linearRampToValueAtTime(1.0, entryAt + swellSec)
  bus.activeLayer = incoming
  return entryAt
}

type BarHistoryEntry = { time: number; theme: Theme; barIdx: number }

class GalaxyAudio {
  private bus: AudioBus | null = null
  private loadPromise: Promise<DecodedPianoSample[]> | null = null
  private enabled = false
  private theme: Theme = 'forest'
  private playingTheme: Theme = 'forest'
  private scene: SoundScene = 'map'
  private schedulerId: number | null = null
  private themeDebounceId: number | null = null
  private unlockBound = false
  private nextNoteTime = 0
  private totalStep = 0
  private starNoteIdx = 0
  private barHistory: BarHistoryEntry[] = []
  private readonly lastEffect = new Map<string, number>()

  private effectBus(name: string, interval: number) {
    const bus = this.bus
    if (!this.enabled || !bus || bus.ctx.state !== 'running') return
    const now = bus.ctx.currentTime
    if (now - (this.lastEffect.get(name) ?? -Infinity) < interval) return
    this.lastEffect.set(name, now)
    return bus
  }

  private ensure(): AudioBus | null {
    if (typeof window === 'undefined') return null
    if (!this.bus) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      // A 192 kHz device would otherwise quadruple the sample decoding and
      // convolution work. Let the browser resample the final stereo output.
      let ctx: AudioContext
      try {
        ctx = new AC({ latencyHint: 'playback', sampleRate: 48000 })
      } catch {
        try {
          ctx = new AC({ latencyHint: 'playback' })
        } catch {
          return null
        }
      }
      this.bus = buildAudioBus(ctx, 0.00001)
      applySceneProfile(this.bus, this.scene, ctx.currentTime + CTRL_LEAD, 0.05)
      ctx.onstatechange = () => {
        if (ctx.state === 'running' && this.enabled) {
          this.removeUnlockListeners()
          this.beginPlaybackWhenReady()
        }
      }
    }
    if (!this.loadPromise && this.bus) {
      this.loadPromise = loadPianoSamples(this.bus).catch(() => [])
    }
    return this.bus
  }

  private readonly handleUnlockGesture = () => {
    if (!this.enabled || !this.bus) {
      this.removeUnlockListeners()
      return
    }
    const ctx = this.bus.ctx as AudioContext
    if (ctx.state === 'running') {
      this.removeUnlockListeners()
      this.beginPlaybackWhenReady()
      return
    }
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running' && this.enabled) {
          this.removeUnlockListeners()
          this.beginPlaybackWhenReady()
        }
      })
      .catch(() => {})
  }

  private bindUnlockListeners() {
    if (this.unlockBound || typeof window === 'undefined') return
    this.unlockBound = true
    const opts = { capture: true, passive: true } as const
    window.addEventListener('pointerdown', this.handleUnlockGesture, opts)
    window.addEventListener('keydown', this.handleUnlockGesture, opts)
    window.addEventListener('touchstart', this.handleUnlockGesture, opts)
    window.addEventListener('click', this.handleUnlockGesture, opts)
  }

  private removeUnlockListeners() {
    if (!this.unlockBound || typeof window === 'undefined') return
    this.unlockBound = false
    const opts = { capture: true, passive: true } as const
    window.removeEventListener('pointerdown', this.handleUnlockGesture, opts)
    window.removeEventListener('keydown', this.handleUnlockGesture, opts)
    window.removeEventListener('touchstart', this.handleUnlockGesture, opts)
    window.removeEventListener('click', this.handleUnlockGesture, opts)
  }

  private beginPlaybackWhenReady() {
    const bus = this.bus
    if (!this.enabled || !bus) return
    const ctx = bus.ctx as AudioContext
    if (ctx.state !== 'running') return
    void this.loadPromise?.then(() => {
      if (!this.enabled || !this.bus || !this.bus.samples.length) return
      if ((this.bus.ctx as AudioContext).state !== 'running') return
      const at = this.bus.ctx.currentTime + CTRL_LEAD
      smoothTarget(this.bus.master.gain, 0.92, at, 0.28)
      applySceneProfile(this.bus, this.scene, at, 0.28)
      if (this.schedulerId == null) {
        this.playingTheme = this.theme
        this.startScheduler(true)
      }
    })
  }

  private currentBar(): BarSpec {
    const piece = PIECES[this.playingTheme]
    if (!this.bus || !this.barHistory.length) return piece.bars[0]
    const now = this.bus.ctx.currentTime
    let match = this.barHistory[0]
    for (let i = 0; i < this.barHistory.length; i++) {
      if (this.barHistory[i].time <= now + 0.05) match = this.barHistory[i]
      else break
    }
    const p = PIECES[match.theme]
    return p.bars[match.barIdx % p.bars.length]
  }

  setEnabled(on: boolean) {
    if (this.enabled === on) {
      if (on && this.bus) {
        const ctx = this.bus.ctx as AudioContext
        if (ctx.state === 'suspended') {
          this.bindUnlockListeners()
          void ctx.resume().catch(() => {})
        } else if (this.schedulerId == null) {
          this.beginPlaybackWhenReady()
        }
      }
      return
    }
    this.enabled = on
    if (this.themeDebounceId != null) {
      window.clearTimeout(this.themeDebounceId)
      this.themeDebounceId = null
    }
    if (on) {
      const bus = this.ensure()
      if (!bus) return
      const ctx = bus.ctx as AudioContext
      if (ctx.state === 'running') {
        this.beginPlaybackWhenReady()
      } else {
        this.bindUnlockListeners()
        void ctx
          .resume()
          .then(() => {
            if (ctx.state === 'running' && this.enabled) {
              this.removeUnlockListeners()
              this.beginPlaybackWhenReady()
            }
          })
          .catch(() => {})
      }
    } else {
      this.removeUnlockListeners()
      this.stopScheduler()
      if (this.bus) {
        const at = this.bus.ctx.currentTime + CTRL_LEAD
        // Let the old notes decay independently if sound is re-enabled
        // before the mute has completed.
        fadeOutBgmLayer(this.bus.ctx, this.bus.activeLayer, at, 0.16)
        this.bus.activeLayer = createBgmLayer(this.bus, 0)
        smoothTarget(this.bus.master.gain, 0, at, 0.036)
        this.lastEffect.clear()
      }
    }
  }

  setContext(theme: Theme, scene: SoundScene) {
    const sceneChanged = this.scene !== scene
    this.theme = theme
    this.scene = scene

    if (sceneChanged && this.enabled && this.bus && (this.bus.ctx as AudioContext).state === 'running') {
      applySceneProfile(this.bus, scene, this.bus.ctx.currentTime + CTRL_LEAD, 0.55)
    }

    if (!this.enabled || !this.bus) return
    if ((this.bus.ctx as AudioContext).state !== 'running') {
      this.playingTheme = theme
      return
    }

    if (this.themeDebounceId != null) {
      window.clearTimeout(this.themeDebounceId)
      this.themeDebounceId = null
    }
    if (theme === this.playingTheme) return

    this.themeDebounceId = window.setTimeout(() => {
      this.themeDebounceId = null
      if (!this.enabled || !this.bus || this.theme === this.playingTheme) return
      if ((this.bus.ctx as AudioContext).state !== 'running') {
        this.playingTheme = this.theme
        return
      }
      const at = this.bus.ctx.currentTime + CTRL_LEAD
      const entryAt = crossfadeBgmLayer(this.bus, at, 1.2, 1.35)
      this.playingTheme = this.theme
      this.totalStep = 0
      this.barHistory = [{ time: entryAt, theme: this.playingTheme, barIdx: 0 }]
      this.nextNoteTime = entryAt
    }, 360)
  }

  private startScheduler(gentleEntry = false) {
    if (!this.enabled || this.schedulerId != null) return
    const bus = this.ensure()
    if (!bus || !bus.samples.length) return
    const ctx = bus.ctx as AudioContext
    if (ctx.state !== 'running') return

    const at = ctx.currentTime + CTRL_LEAD
    if (gentleEntry) {
      holdParam(bus.activeLayer.gain.gain, at)
      bus.activeLayer.gain.gain.setValueAtTime(0.45, at)
      bus.activeLayer.gain.gain.linearRampToValueAtTime(1.0, at + 1.1)
    }
    this.nextNoteTime = at + 0.14
    this.barHistory = [{ time: this.nextNoteTime, theme: this.playingTheme, barIdx: 0 }]

    const pump = () => {
      if (!this.enabled || !this.bus || !this.bus.samples.length) return
      const audioCtx = this.bus.ctx as AudioContext
      if (audioCtx.state !== 'running') return
      const cur = audioCtx.currentTime
      this.nextNoteTime = nextBeatTime(this.nextNoteTime, cur)
      // 800ms Web Audio lookahead resists even large Three.js planet-switch frame spikes!
      const horizon = cur + 0.8
      while (this.nextNoteTime < horizon) {
        const piece = PIECES[this.playingTheme]
        const stepInBar = this.totalStep % piece.stepsPerBar
        const barIdx = Math.floor(this.totalStep / piece.stepsPerBar) % piece.bars.length
        if (stepInBar === 0) {
          this.barHistory.push({ time: this.nextNoteTime, theme: this.playingTheme, barIdx })
          if (this.barHistory.length > 10) this.barHistory.shift()
        }
        schedulePieceStep(this.bus, this.playingTheme, this.scene, this.totalStep, this.nextNoteTime)
        const stepSec = stepDurationSec(this.playingTheme, this.scene)
        const isPhraseEnd = (barIdx === 3 || barIdx === 7) && stepInBar === piece.stepsPerBar - 1
        this.nextNoteTime += isPhraseEnd ? stepSec * 1.18 : stepSec
        this.totalStep++
      }
    }

    pump()
    this.schedulerId = window.setInterval(pump, 100)
  }

  private stopScheduler() {
    if (this.schedulerId != null) {
      window.clearInterval(this.schedulerId)
      this.schedulerId = null
    }
  }

  // --- Consonant, Glitch-Free Acoustic Sound Effects (Isolated on sfxBus) ---

  /** Soft non-pitched warm wood tap for UI buttons */
  playClick() {
    const bus = this.effectBus('Click', 0.045)
    if (!bus) return
    const t0 = bus.ctx.currentTime + 0.03
    const src = bus.ctx.createBufferSource()
    src.buffer = bus.woodTap
    src.playbackRate.value = 1.25
    const lp = bus.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 620
    const g = bus.ctx.createGain()
    g.gain.value = 0.14
    src.connect(lp)
    lp.connect(g)
    g.connect(bus.sfxBus)
    src.start(t0)
  }

  /** Entering a planet: gentle ascending 3-note shimmer strictly from the active chord */
  playLaunch() {
    const bus = this.effectBus('Launch', 0.32)
    if (!bus || !bus.samples.length) return
    const chord = this.currentBar().chord
    const t0 = bus.ctx.currentTime + 0.04
    const notes = [chord[0], chord[2], chord[chord.length - 1] + 12]
    notes.forEach((midi, i) => {
      schedulePianoNote(bus, Math.min(82, midi), t0 + i * 0.09, 0.28 + i * 0.03, 1.8, false, 0.9, 'sfx')
    })
  }

  /** Leaving a planet back to orbit: airy descending 2-note release strictly from the active chord */
  playDepart() {
    const bus = this.effectBus('Depart', 0.28)
    if (!bus || !bus.samples.length) return
    const chord = this.currentBar().chord
    const t0 = bus.ctx.currentTime + 0.04
    schedulePianoNote(bus, chord[chord.length - 1], t0, 0.26, 1.4, true, 0.85, 'sfx')
    schedulePianoNote(bus, chord[1], t0 + 0.105, 0.22, 1.6, true, 0.95, 'sfx')
  }

  /** Critter greeting: joyful consonant 2-note pair drawn from the active chord */
  playCritter(langIndex: number) {
    const bus = this.effectBus('Critter', 0.19)
    if (!bus || !bus.samples.length) return
    const chord = this.currentBar().chord
    const i1 = langIndex % chord.length
    const i2 = (i1 + 2) % chord.length
    const m1 = chord[i1] + (chord[i1] < 60 ? 12 : 0)
    const m2 = chord[i2] + (chord[i2] <= m1 ? 12 : 0)
    const t0 = bus.ctx.currentTime + 0.03
    schedulePianoNote(bus, Math.min(80, m1), t0, 0.36, 1.0, false, 0.8, 'sfx')
    schedulePianoNote(bus, Math.min(82, m2), t0 + 0.095, 0.4, 1.3, false, 0.95, 'sfx')
  }

  /** Soft tactile hop: light boot spring + gentle upward air puff (pure foley, zero piano clash) */
  playJump() {
    const bus = this.effectBus('Jump', 0.13)
    if (!bus) return
    const t0 = bus.ctx.currentTime + 0.025

    const tap = bus.ctx.createBufferSource()
    tap.buffer = bus.woodTap
    tap.playbackRate.value = 0.92
    const tapLp = bus.ctx.createBiquadFilter()
    tapLp.type = 'lowpass'
    tapLp.frequency.value = 340
    const tapGain = bus.ctx.createGain()
    tapGain.gain.value = 0.16
    tap.connect(tapLp)
    tapLp.connect(tapGain)
    tapGain.connect(bus.sfxBus)
    tap.start(t0)

    const air = bus.ctx.createBufferSource()
    air.buffer = bus.airBuf
    const bp = bus.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.6
    bp.frequency.setValueAtTime(320, t0)
    bp.frequency.exponentialRampToValueAtTime(760, t0 + 0.085)
    const airGain = bus.ctx.createGain()
    airGain.gain.setValueAtTime(0, t0)
    airGain.gain.linearRampToValueAtTime(0.13, t0 + 0.018)
    airGain.gain.linearRampToValueAtTime(0, t0 + 0.095)
    air.connect(bp)
    bp.connect(airGain)
    airGain.connect(bus.sfxBus)
    air.start(t0, 0.15, 0.11)
  }

  /** Grounded footstep landing: soft grass thump or crisp brook water droplets (pure foley) */
  playLand(wet: boolean) {
    const bus = this.effectBus('Land', 0.12)
    if (!bus) return
    const t0 = bus.ctx.currentTime + 0.025
    if (wet) {
      const swish = bus.ctx.createBufferSource()
      swish.buffer = bus.airBuf
      const hp = bus.ctx.createBiquadFilter()
      hp.type = 'bandpass'
      hp.frequency.value = 1100
      hp.Q.value = 1.2
      const sg = bus.ctx.createGain()
      sg.gain.setValueAtTime(0, t0)
      sg.gain.linearRampToValueAtTime(0.11, t0 + 0.015)
      sg.gain.linearRampToValueAtTime(0, t0 + 0.11)
      swish.connect(hp)
      hp.connect(sg)
      sg.connect(bus.sfxBus)
      swish.start(t0, 0.2, 0.12)

      ;[
        [460, 740, 0.015, 0.045],
        [620, 960, 0.068, 0.036],
      ].forEach(([f1, f2, delay, vol]) => {
        const st = t0 + delay
        const o = bus.ctx.createOscillator()
        const g = bus.ctx.createGain()
        o.type = 'sine'
        o.frequency.setValueAtTime(f1, st)
        o.frequency.exponentialRampToValueAtTime(f2, st + 0.055)
        g.gain.setValueAtTime(0, st)
        g.gain.linearRampToValueAtTime(vol, st + 0.008)
        g.gain.exponentialRampToValueAtTime(0.0001, st + 0.065)
        g.gain.linearRampToValueAtTime(0, st + 0.075)
        o.connect(g)
        g.connect(bus.sfxBus)
        o.start(st)
        o.stop(st + 0.085)
      })
    } else {
      const src = bus.ctx.createBufferSource()
      src.buffer = bus.woodTap
      src.playbackRate.value = 0.6
      const lp = bus.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 220
      const g = bus.ctx.createGain()
      g.gain.value = 0.2
      src.connect(lp)
      lp.connect(g)
      g.connect(bus.sfxBus)
      src.start(t0)
    }
  }

  playRocketRev() {
    const bus = this.effectBus('RocketRev', 0.52)
    if (!bus) return
    const t0 = bus.ctx.currentTime + 0.035
    const src = bus.ctx.createBufferSource()
    src.buffer = bus.airBuf
    const bp = bus.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 1.3
    bp.frequency.setValueAtTime(165, t0)
    bp.frequency.exponentialRampToValueAtTime(340, t0 + 0.25)
    bp.frequency.exponentialRampToValueAtTime(145, t0 + 0.64)
    const g = bus.ctx.createGain()
    g.gain.setValueAtTime(0, t0)
    g.gain.linearRampToValueAtTime(0.14, t0 + 0.14)
    g.gain.linearRampToValueAtTime(0, t0 + 0.64)
    src.connect(bp)
    bp.connect(g)
    g.connect(bus.sfxBus)
    src.start(t0)

    if (bus.samples.length) {
      const chord = this.currentBar().chord
      schedulePianoNote(bus, chord[0], t0 + 0.04, 0.34, 1.0, false, 0.8, 'sfx')
      schedulePianoNote(bus, chord[2], t0 + 0.12, 0.36, 1.2, false, 0.85, 'sfx')
      schedulePianoNote(bus, Math.min(82, chord[3] + 12), t0 + 0.2, 0.34, 1.4, false, 0.95, 'sfx')
    }
  }

  /** Crisp dual-leaf mechanical camera shutter (pure foley) */
  playShutter() {
    const bus = this.effectBus('Shutter', 0.15)
    if (!bus) return
    const t0 = bus.ctx.currentTime + 0.025
    ;[
      [0, 1.85, 1350, 0.22],
      [0.048, 1.42, 920, 0.16],
    ].forEach(([delay, rate, freq, vol]) => {
      const src = bus.ctx.createBufferSource()
      src.buffer = bus.woodTap
      src.playbackRate.value = rate
      const bp = bus.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = freq
      bp.Q.value = 1.2
      const g = bus.ctx.createGain()
      g.gain.value = vol
      src.connect(bp)
      bp.connect(g)
      g.connect(bus.sfxBus)
      src.start(t0 + delay)
    })
  }

  playStarBorn() {
    const bus = this.effectBus('StarBorn', 0.13)
    if (!bus || !bus.samples.length) return
    const piece = PIECES[this.playingTheme]
    const idx = this.starNoteIdx % piece.scale.length
    this.starNoteIdx++
    const rawMidi = piece.scale[idx]
    const midi = rawMidi <= 69 ? rawMidi + 12 : rawMidi
    schedulePianoNote(bus, Math.min(82, midi), bus.ctx.currentTime + 0.03, 0.32, 1.5, false, 1.0, 'sfx')
  }
}

export const sound = new GalaxyAudio()
