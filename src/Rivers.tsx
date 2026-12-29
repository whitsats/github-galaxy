import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { terrainProbe } from './footing'
import { edge, surface, riverWidth } from './planets'
import { Kit } from './planetKit'
import { release, v } from './galaxy'
import type { Theme } from './model'
import type { Channel } from './streams'
import { useMarker } from './useMarker'

const steps = 52
const { sin, cos, PI } = Math
const stretches = [
  [0.12, 1, 0.53, -0.05],
  [-0.65, -1, 0.76, -0.08],
  [-0.07, -1, 0.58, 0.1],
  [-0.31, 1, 0.63, -0.1],
]
function course(theme: Theme, slot: number, shift: number, extra: number) {
  const [start, bank, length, bend] = stretches[slot]
  const forest = theme === 'forest'
  return (t: number) => {
    const u = 1 - t
    const wave = (bend + extra) * u + 0.063 * sin(2.22 * PI * u) * bank
    const a = (forest ? start : [-0.83, -0.35, 0.04, 0.58][slot]) + shift + wave * (forest ? 1 : 0.65)
    const rim = edge(theme, a)
    const b = forest
      ? rim + bank * (riverWidth(a) * 0.92 + length * u)
      : rim - (theme === 'ice' ? 0.048 : 0.085) + (0.49 + 0.027 * slot) * u
    return surface(theme, a, b)
  }
}

// Walk the proposed course against the actual footprints of trees, towers,
// and crystals. The best bend depends on the planet's language mix.
function placeCourse(planet: T.Group, theme: Theme, slot: number) {
  const obstacles: { center: T.Vector3; radius: number; gate?: number }[] = planet.userData.obstacles ?? []
  let best = Infinity
  let chosen = course(theme, slot, 0, 0)
  for (const shift of [0, 0.06, -0.06, 0.12, -0.12]) {
    for (const bend of [0, 0.12, -0.12, 0.2, -0.2]) {
      const path = course(theme, slot, shift, bend)
      let cost = shift ** 2 + bend ** 2 * 0.36
      for (let i = 0; i <= 10 && cost < best; i++) {
        const p = path(i / 10)
        const gate = i === 5
        for (const ob of obstacles) {
          if (ob.gate !== undefined) continue
          const r = ob.radius + (gate ? 0.106 : 0.035)
          cost += Math.max(0, r * r - p.distanceToSquared(ob.center)) * (gate ? 16 : 1.4)
        }
      }
      if (cost < best) {
        chosen = path
        best = cost
      }
    }
  }
  return chosen
}

function buildChannel(planet: T.Group, theme: Theme, slot: number) {
  const probe = terrainProbe(planet, theme, false)
  const path = placeCourse(planet, theme, slot)
  const group = new T.Group()
  const centers: T.Vector3[] = []
  const across: T.Vector3[] = []
  const normals: T.Vector3[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const n = path(t)
    const side = n
      .clone()
      .cross(path(t + 0.002).sub(path(t - 0.002)))
      .normalize()
    centers.push(n.clone().multiplyScalar(probe(n) + 0.012))
    across.push(side)
    normals.push(n)
  }
  // Separate indexed strips share the same cross sections. Only drawRange
  // changes during playback, so scrubbing never resamples the terrain.
  function ribbon(wet: boolean) {
    const pos: number[] = [],
      norm: number[] = [],
      colors: number[] = [],
      index: number[] = []
    const shores = {
      forest: ['#80933c', '#f9d778', '#d3ae64', '#ab7947', '#c49056', '#ffdb8e', '#7ca23e'],
      ice: ['#82bbd6', '#fff8ef', '#accace', '#7a8fb5', '#89a3c5', '#d0f7ff', '#82c2de'],
      peach: ['#f17e90', '#ffefd1', '#efae75', '#bf7568', '#d49169', '#ffdfa0', '#e56e80'],
    }
    const palette = (
      wet ? ['#6adfd7', '#a9ffed', '#24dedf', '#13b4eb', '#1dbbe8', '#42eced', '#b9ffec'] : shores[theme]
    ).map((c) => new T.Color(c))
    const row = palette.length
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const width =
        (wet ? 0.034 : 0.046) *
        (0.92 + 0.11 * sin(10 * t + slot) + 0.14 * t) *
        Math.min(1, Math.sqrt(t * 18))
      for (let j = 0; j < row; j++) {
        const f = (j * 2) / (row - 1) - 1
        const n = normals[i]
          .clone()
          .addScaledVector(across[i], f * width)
          .normalize()
        // Curve the last few cross sections so the outlet is flush with
        // the bank, even where a branch approaches the shore at an angle.
        if (t > 0.88) {
          const forest = theme === 'forest'
          const a = Math.atan2(forest ? n.y : n.x, n.z)
          const b =
            edge(theme, a) +
            (forest ? stretches[slot][1] * riverWidth(a) * 0.92 : theme === 'ice' ? -0.048 : -0.085)
          n.lerp(surface(theme, a, b), ((t - 0.88) / 0.12) ** 2).normalize()
        }
        const lift =
          (wet ? 0.009 - 0.002 * f * f : 0.002 + 0.005 * sin(PI * f) ** 2) *
          (1 - 0.8 * T.MathUtils.smoothstep(t, 0.92, 1))
        const p = n.clone().multiplyScalar(probe(n) + lift)
        pos.push(p.x, p.y, p.z)
        norm.push(n.x, n.y, n.z)
        const c = palette[j]
        colors.push(c.r, c.g, c.b)
        if (i && j) {
          const k = i * row + j
          index.push(k - row - 1, k - 1, k - row, k - 1, k, k - row)
        }
      }
    }
    const g = new T.BufferGeometry()
    for (const [name, data] of [
      ['position', pos],
      ['normal', norm],
      ['color', colors],
    ] as const)
      g.setAttribute(name, new T.Float32BufferAttribute(data, 3))
    g.setIndex(index)
    const mesh = new T.Mesh(
      g,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: wet ? 0.22 : 0.92 }),
    )
    mesh.receiveShadow = true
    group.add(mesh)
    return (progress: number) => g.setDrawRange(0, Math.round(progress * steps) * (row - 1) * 6)
  }
  const bed = ribbon(false)
  const water = ribbon(true)
  const stones = new Kit(slot + 181)
  for (const i of [0, 2, 4, 6, 11, 20, 33, 38, 42, 46]) {
    const r = 0.008 + stones.rnd() * 0.011
    const p = normals[i]
      .clone()
      .addScaledVector(across[i], (stones.rnd() > 0.5 ? 1 : -1) * (i === 0 ? 0 : 0.052))
      .normalize()
    stones.at(p.multiplyScalar(probe(p) + 0.004), 1)
    stones.ball(
      theme === 'ice' ? '#e4f7ff' : i % 3 ? '#fad39a' : '#c99067',
      [0, 0, 0],
      r * 1.14,
      r * 0.79,
      r,
    )
  }
  stones.finish(group)
  const center = centers[steps / 2],
    normal = normals[steps / 2],
    x = across[steps / 2]
  const gate = new T.Group()
  gate.position.copy(center)
  gate.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, normal, x.clone().cross(normal)))
  const k = new Kit(slot + 1)
  for (const s of [-1, 1]) {
    k.drum('#8c4931', [s * 0.054, 0.034, 0], 0.017, 0.021, 0.111)
    k.drum('#ffcd65', [s * 0.054, 0.067, 0], 0.021, 0.021, 0.015)
    k.ball('#ffb225', [s * 0.054, 0.093, 0], 0.021)
    k.box('#b55f36', [s * 0.054, 0, 0], [0.044, 0.03, 0.069], 0.008)
  }
  k.add(new T.TorusGeometry(0.054, 0.008, 6, 24, PI), '#ffcb6a', [0, 0.073, 0])
  k.ball('#a65a29', [0, 0.129, 0], 0.018)
  k.box('#ffe88f', [0, 0.144, 0], [0.058, 0.011, 0.016], 0.004)
  k.finish(gate)
  const planks = new Kit(1)
  for (const y of [0, 0.036]) planks.box('#fff1bf', [0, y, 0], [0.105, 0.01, 0.03], 0.004)
  const slide = planks.finish(new T.Group())
  const panel = new T.Mesh(new T.BoxGeometry(0.096, 0.035, 0.02), new T.MeshStandardMaterial())
  panel.position.y = 0.018
  slide.add(panel)
  gate.add(slide)
  gate.traverse((m) => {
    if (m instanceof T.Mesh) m.castShadow = m.receiveShadow = true
  })
  group.add(gate)
  const foam = new T.Mesh(new T.SphereGeometry(1, 10, 6), new T.MeshBasicMaterial({ color: '#e7ffff' }))
  foam.scale.set(0.021, 0.003, 0.006)
  group.add(foam)
  return { group, gate, slide, panel, water, bed, foam, centers, across, normals }
}

type Props = { planet: T.Group; theme: Theme; channel: Channel; selected: boolean; reduce: boolean }
function Tributary({ planet, theme, channel, selected, reduce }: Props) {
  const { slot, state, connects } = channel
  const model = useMemo(() => buildChannel(planet, theme, slot), [planet, theme, slot])
  const outlet = connects ? 1 : 0.78
  const goal = state === 'closed' ? 0 : state === 'open' ? 0.5 : outlet
  const fill = useRef(goal)
  const frame = useMemo(() => new T.Matrix4(), [])
  useEffect(() => {
    const obstacles = (planet.userData.obstacles ??= [])
    const gate = { center: model.gate.position.clone().normalize(), radius: 0.067, gate: slot }
    obstacles.push(gate)
    return () => {
      const i = obstacles.indexOf(gate)
      if (i >= 0) obstacles.splice(i, 1)
      release(model.group)
    }
  }, [model, planet, slot])
  useMarker('gate-' + slot, model.gate, 0.045)
  useFrame(({ clock }, dt) => {
    const { slide, panel, bed, water, foam, centers, across, normals } = model
    fill.current = T.MathUtils.damp(fill.current, goal, 9, reduce ? 1 : dt)
    bed(connects ? 0.962 : outlet)
    water(Math.min(outlet, fill.current))
    const raised = state === 'merged' ? 0.058 : state === 'open' ? 0.027 : 0
    slide.position.y = T.MathUtils.damp(slide.position.y, raised, 14, reduce ? 1 : dt)
    panel.material.color.set(state === 'closed' ? '#ba5540' : state === 'open' ? '#8862d1' : '#13cdb8')
    panel.material.emissive.set(selected ? '#543826' : '#000000')
    const p = ((reduce ? 0.28 : clock.elapsedTime * 0.54 + slot * 0.37) % 1) * steps
    const i = Math.floor(p)
    foam.visible = p < fill.current * steps && p > 1 && p < steps - 1
    if (foam.visible) {
      foam.position.lerpVectors(centers[i], centers[i + 1], p - i)
      foam.quaternion.setFromRotationMatrix(
        frame.makeBasis(across[i], normals[i], v().crossVectors(across[i], normals[i])),
      )
    }
  })
  return <primitive object={model.group} />
}

export function Rivers({
  planet,
  theme,
  channels,
  time,
  reduce,
}: {
  planet: T.Group
  theme: Theme
  channels: Channel[]
  time: number
  reduce: boolean
}) {
  return channels.map((channel) => (
    <Tributary
      key={channel.slot}
      planet={planet}
      theme={theme}
      channel={channel}
      selected={channel.index === time}
      reduce={reduce}
    />
  ))
}
