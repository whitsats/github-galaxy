import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three'
import { createServer } from 'vite'
import {
  CREW_GAP,
  OBSTACLE_MARGIN,
  resolveOnSphere,
  slideOnSphere,
  stepOnSphere,
  walkerRadius,
} from '../src/collision.ts'

test('continuous sub-stepped walking slides around an obstacle instead of cutting through its center', () => {
  const obstacle = { center: new T.Vector3(0, 0, 1), radius: 0.16 }
  const bodyR = walkerRadius(0.098)
  const minClear = obstacle.radius + bodyR + OBSTACLE_MARGIN - 1e-4
  const start = new T.Vector3(-0.28, 0.02, 1).normalize()
  const goal = new T.Vector3(0.28, 0.02, 1).normalize()
  const fallback = new T.Vector3(0, 1, 0)
  const pos = start.clone()

  // Simulate fast drags (large per-frame alpha) across the obstacle.
  for (let frame = 0; frame < 40; frame++) {
    stepOnSphere(pos, goal, 0.55, [obstacle], bodyR, fallback, undefined, 0, pos)
    assert.ok(
      pos.distanceTo(obstacle.center) >= minClear,
      `frame ${frame} penetrated obstacle: dist=${pos.distanceTo(obstacle.center)} < ${minClear}`,
    )
  }
  assert.ok(pos.distanceTo(goal) < 0.05, 'walker should reach the far side after sliding around')
})

test('walking dead-center into an obstacle slides smoothly around without teleporting across it', () => {
  const obstacle = { center: new T.Vector3(0, 0, 1), radius: 0.2 }
  const bodyR = walkerRadius(0.098)
  const minClear = obstacle.radius + bodyR + OBSTACLE_MARGIN - 0.003
  const fallback = new T.Vector3(0, 1, 0)
  const memory = { sign: 0 }

  // 1. Direct dead-center manual press via slideOnSphere: push straight into obstacle center for 80 frames.
  const manualPos = new T.Vector3(-0.34, 0, 1).normalize()
  const rightAxis = new T.Vector3(0, 1, 0)
  for (let frame = 0; frame < 80; frame++) {
    const prev = manualPos.clone()
    const proposed = manualPos.clone().applyAxisAngle(rightAxis, 0.015).normalize()
    slideOnSphere(manualPos, proposed, [obstacle], bodyR, fallback, memory, manualPos)
    const frameStep = prev.distanceTo(manualPos)
    assert.ok(frameStep <= 0.04, `manual frame ${frame} teleported: step=${frameStep.toFixed(4)}`)
    assert.ok(
      manualPos.distanceTo(obstacle.center) >= minClear,
      `manual frame ${frame} penetrated: dist=${manualPos.distanceTo(obstacle.center).toFixed(4)} < ${minClear.toFixed(4)}`,
    )
  }

  // 2. Dead-center opposite target via stepOnSphere (e.g. pilot catching up behind a cottage): zero single-frame teleport.
  const followPos = new T.Vector3(-0.34, 0, 1).normalize()
  const oppositeGoal = new T.Vector3(0.34, 0, 1).normalize()
  const followMem = { sign: 0 }
  for (let frame = 0; frame < 60; frame++) {
    const prev = followPos.clone()
    stepOnSphere(followPos, oppositeGoal, 0.35, [obstacle], bodyR, fallback, undefined, 0, followPos, 0.045, followMem)
    const frameStep = prev.distanceTo(followPos)
    assert.ok(frameStep <= 0.06, `follow frame ${frame} teleported: step=${frameStep.toFixed(4)}`)
    assert.ok(
      followPos.distanceTo(obstacle.center) >= minClear,
      `follow frame ${frame} penetrated: dist=${followPos.distanceTo(obstacle.center).toFixed(4)} < ${minClear.toFixed(4)}`,
    )
  }
  assert.ok(followPos.distanceTo(oppositeGoal) < 0.05, 'follower should smoothly round the obstacle to reach goal')
})

test('getting wedged in a tight two-obstacle corner settles cleanly without teleporting or trembling', () => {
  const bodyR = walkerRadius(0.098)
  const fallback = new T.Vector3(0, 1, 0)
  // Two large obstacles leaving a gap narrower than body diameter so walker cannot squeeze through.
  const obA = { center: new T.Vector3(0.05, 0.21, 1).normalize(), radius: 0.17 }
  const obB = { center: new T.Vector3(0.05, -0.21, 1).normalize(), radius: 0.17 }
  const obstacles = [obA, obB]
  const pos = new T.Vector3(-0.24, 0, 1).normalize()
  const behindGap = new T.Vector3(0.32, 0, 1).normalize()
  const memory = { sign: 0, flipLock: 0 }

  let signFlips = 0
  let lastSign = 0
  let lateJitter = 0
  for (let frame = 0; frame < 60; frame++) {
    const prev = pos.clone()
    stepOnSphere(pos, behindGap, 0.35, obstacles, bodyR, fallback, undefined, 0, pos, 0.035, memory)
    const frameStep = prev.distanceTo(pos)
    assert.ok(frameStep <= 0.05, `corner frame ${frame} teleported: step=${frameStep.toFixed(4)}`)
    if (memory.sign !== 0 && lastSign !== 0 && memory.sign !== lastSign) signFlips++
    if (memory.sign !== 0) lastSign = memory.sign
    if (frame >= 20) lateJitter = Math.max(lateJitter, frameStep)
    for (const ob of obstacles) {
      assert.ok(
        pos.distanceTo(ob.center) >= ob.radius + bodyR + OBSTACLE_MARGIN - 0.003,
        `corner frame ${frame} penetrated obstacle`,
      )
    }
  }
  assert.ok(signFlips <= 3, `walker vibrated between obstacle sides (${signFlips} flips)`)
  assert.ok(lateJitter < 0.002, `walker kept trembling while wedged: maxLateStep=${lateJitter.toFixed(5)}`)
})

test('pilot stays clear of both obstacles and the visitor helmet envelope', () => {
  const obstacles = [
    { center: new T.Vector3(0.12, 0.65, 0.75).normalize(), radius: 0.15 },
    { center: new T.Vector3(-0.08, 0.68, 0.73).normalize(), radius: 0.13 },
  ]
  const visitorR = walkerRadius(0.098)
  const pilotR = walkerRadius(0.098 * 0.91)
  const pairDist = visitorR + pilotR + CREW_GAP
  const fallback = new T.Vector3(1, 0, 0)
  const visitor = resolveOnSphere(new T.Vector3(0.02, 0.67, 0.74).normalize(), obstacles, visitorR, fallback)
  const pilot = resolveOnSphere(visitor.clone(), obstacles, pilotR, fallback, visitor, pairDist)

  assert.ok(pilot.distanceTo(visitor) >= pairDist - 1e-4)
  for (const ob of obstacles) {
    assert.ok(visitor.distanceTo(ob.center) >= ob.radius + visitorR + OBSTACLE_MARGIN - 1e-4)
    assert.ok(pilot.distanceTo(ob.center) >= ob.radius + pilotR + OBSTACLE_MARGIN - 1e-4)
  }
})

test('all biomes register static colliders, keep the forest bridge passable, and spawn dense non-clipping critters', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
  try {
    const { createPlanet, edge, surface } = await server.ssrLoadModule('/src/planets.ts')
    const { Regions } = await server.ssrLoadModule('/src/regions.ts')
    const { landingPad, locals } = await server.ssrLoadModule('/src/sites.ts')
    const { graphUser, seedOf, themeOf } = await server.ssrLoadModule('/src/model.ts')
    const uni = graphUser(JSON.parse(fs.readFileSync('public/whitsats.json', 'utf8')))

    // 1. Verify neon-rift lower-hemisphere fruits all have colliders registered.
    const neon = uni.repos.find((r: { name: string }) => r.name === 'neon-rift')
    const neonSeed = seedOf(neon.url)
    const neonPlanet = createPlanet('peach', neonSeed, new Regions(neon, 'peach', neonSeed))
    const fruits = [
      [-0.779, -0.535],
      [0.63, -0.656],
      [-0.338, -0.758],
      [0.221, -0.666],
    ].map(([x, y]) => new T.Vector3(x, y, Math.sqrt(1 - x * x - y * y)))
    for (const f of fruits) {
      assert.ok(
        neonPlanet.userData.obstacles.some(
          (o: { center: T.Vector3; radius: number }) => o.center.distanceTo(f) < 0.002 && o.radius >= 0.09,
        ),
        'missing fruit collider on peach lower hemisphere',
      )
    }

    // 2. Verify the forest bridge center stays passable for a walker while posts are blocked.
    const pet = uni.repos.find((r: { name: string }) => r.name === 'dsh-composer-pet')
    const petSeed = seedOf(pet.url)
    const petPlanet = createPlanet('forest', petSeed, new Regions(pet, 'forest', petSeed))
    const bridgeCenter = surface('forest', 0.45, edge('forest', 0.45)).normalize()
    const bodyR = walkerRadius(0.098)
    const walked = resolveOnSphere(
      bridgeCenter.clone(),
      petPlanet.userData.obstacles,
      bodyR,
      new T.Vector3(0, 1, 0),
    )
    assert.ok(
      walked.distanceTo(bridgeCenter) < 0.025,
      `bridge center blocked by railings: shift=${walked.distanceTo(bridgeCenter)}`,
    )

    // 3. Verify dense critter population and zero overlap across representative single & multi-language worlds.
    for (const name of ['dsh-composer-pet', 'neon-rift', 'margin', 'antigravity-mascot']) {
      const repo = uni.repos.find((r: { name: string }) => r.name === name)
      const theme = themeOf(repo)
      const seed = seedOf(repo.url)
      const planet = createPlanet(theme, seed, new Regions(repo, theme, seed))
      const pad = landingPad(repo, planet)
      const residents = locals(repo, planet, pad)
      assert.ok(residents.length >= 10, `${name} should host >= 10 critters, got ${residents.length}`)
      for (const ob of planet.userData.obstacles) {
        assert.ok(
          pad.dir.distanceTo(ob.center) >= ob.radius + pad.radius - 1e-4,
          `${name} landing pad overlaps obstacle`,
        )
      }
      for (let i = 0; i < residents.length; i++) {
        const a = residents[i]
        assert.ok(a.dir.distanceTo(pad.dir) >= pad.radius + a.radius - 1e-4, `${name} critter hits pad`)
        for (const ob of planet.userData.obstacles) {
          assert.ok(
            a.dir.distanceTo(ob.center) >= ob.radius + a.radius - 1e-4,
            `${name} critter ${a.id} overlaps static obstacle`,
          )
        }
        for (let j = i + 1; j < residents.length; j++) {
          const b = residents[j]
          assert.ok(
            a.dir.distanceTo(b.dir) >= a.radius + b.radius - 1e-4,
            `${name} critters ${a.id} and ${b.id} overlap`,
          )
        }
      }
    }

    // 4. Verify arbitrary unseen repositories across all 20 languages + unknown languages + wide critters (Rust/PHP).
    const { marks, lang } = await server.ssrLoadModule('/src/model.ts')
    const arbitrary = [
      ...Object.keys(marks).map((l) => ({
        name: 'mono-' + l,
        url: 'https://github.com/arbitrary/' + l,
        description: '',
        createdAt: '2026-01-01',
        isArchived: false,
        isFork: false,
        history: false,
        events: [],
        languages: [lang(l, 500000)],
        bytes: 500000,
      })),
      {
        name: 'wide-mix',
        url: 'https://github.com/arbitrary/wide-mix',
        description: '',
        createdAt: '2026-01-01',
        isArchived: false,
        isFork: false,
        history: false,
        events: [],
        languages: [lang('Rust', 400000), lang('PHP', 300000), lang('Swift', 200000), lang('Zig', 100000)],
        bytes: 1000000,
      },
    ]
    for (const repo of arbitrary) {
      const theme = themeOf(repo)
      const seed = seedOf(repo.url)
      const planet = createPlanet(theme, seed, new Regions(repo, theme, seed))
      const obs = planet.userData.obstacles
      for (let i = 0; i < obs.length; i++) {
        for (let j = i + 1; j < obs.length; j++) {
          if (i === 0 && j === 1) continue
          const pen = obs[i].radius + obs[j].radius - obs[i].center.distanceTo(obs[j].center)
          assert.ok(pen <= 0.015, `${repo.name} static overlap ${i}-${j}: pen=${pen.toFixed(4)}`)
        }
      }
      const pad = landingPad(repo, planet)
      const residents = locals(repo, planet, pad)
      assert.ok(residents.length >= 9, `${repo.name} should host >= 9 critters, got ${residents.length}`)
      for (let i = 0; i < residents.length; i++) {
        const a = residents[i]
        assert.ok(a.dir.distanceTo(pad.dir) >= pad.radius + a.radius - 1e-4)
        for (const ob of obs) assert.ok(a.dir.distanceTo(ob.center) >= ob.radius + a.radius - 1e-4)
        for (let j = i + 1; j < residents.length; j++) {
          assert.ok(a.dir.distanceTo(residents[j].dir) >= a.radius + residents[j].radius - 1e-4)
        }
      }
    }
  } finally {
    await server.close()
  }
})
