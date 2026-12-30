import test from 'node:test'
import assert from 'node:assert/strict'
import { crewCue, gestureAt, starPass } from '../src/gestures.ts'

test('the star leaves a glove, arcs to the neighbour and returns, only with two free seats', () => {
  assert.equal(starPass(11, 1), undefined)
  assert.equal(starPass(11, 2, 0), undefined)
  assert.equal(starPass(11, 3, 2), undefined)
  assert.equal(starPass(10.8, 3, 0)?.travel, 0)
  const flight = starPass(11.38, 3)!
  assert.equal(flight.left, 1)
  assert.equal(flight.right, 2)
  assert.ok(Math.abs(flight.travel - 0.5) < 1e-6 && flight.arc > 0.99)
  assert.equal(starPass(12, 3)?.travel, 1)
  assert.ok(starPass(12.9, 3)!.arc > 0.99)
  assert.equal(starPass(13.5, 3)?.travel, 0)
  assert.equal(starPass(14, 3), undefined)
})

test('neighbours turn to face one another, reply, then trade places as listeners', () => {
  assert.equal(crewCue(1, 0, 3).action, 'wave')
  assert.equal(crewCue(1, 1, 3).action, 'idle')
  assert.ok(crewCue(1, 0, 3).turn > 0 && crewCue(1, 1, 3).turn < 0)
  assert.equal(crewCue(1.8, 1, 3).action, 'waveLeft')
  assert.equal(crewCue(3.7, 0, 3).action, 'chat')
  assert.ok(crewCue(3.7, 1, 3).nod > 0.2)
  assert.ok(crewCue(5.3, 0, 3).nod > 0.2)
  assert.equal(crewCue(5.3, 1, 3).action, 'chat')
  assert.equal(crewCue(8.5, 2, 3).action, 'waveLeft')
  assert.equal(crewCue(9.3, 1, 3).action, 'wave')
})

test('a greeting from the player interrupts a pair, and a lone astronaut never talks to an empty seat', () => {
  assert.equal(crewCue(3.7, 0, 2, 1).action, 'idle')
  assert.equal(crewCue(3.7, 0, 3, 2).action, 'chat')
  assert.equal(crewCue(16, 2, 3).action, 'point')
  assert.equal(crewCue(16, 0, 3).action, 'idle')
  assert.equal(crewCue(17.5, 0, 3).action, 'stargaze')
  for (let t = 0; t < 25; t += 0.1) assert.ok(['idle', 'stargaze'].includes(crewCue(t, 0, 1).action))
})

test('idle activities follow the landscape, the water line and the crew role', () => {
  assert.equal(gestureAt('base', 3)?.gesture, 'chart')
  assert.equal(gestureAt('base', 12)?.gesture, 'stretch')
  assert.equal(gestureAt('forest', 3)?.gesture, 'inspect')
  assert.equal(gestureAt('forest', 3, false, true)?.gesture, 'lean')
  assert.equal(gestureAt('ice', 3)?.gesture, 'warm')
  assert.equal(gestureAt('ice', 3, true)?.gesture, 'brush')
  assert.equal(gestureAt('peach', 3)?.gesture, 'catch')
  assert.equal(gestureAt('peach', 3, true)?.gesture, 'follow')
})

test('idle activities ease in and leave conversation and photo windows clear', () => {
  for (const t of [-1, 0, 1.6, 7, 9, 10, 16, 19, 21]) {
    for (const pilot of [true, false]) assert.equal(gestureAt('ice', t, pilot), undefined)
  }
  assert.ok(gestureAt('forest', 2.1)!.weight < 0.1)
  assert.equal(gestureAt('forest', 3)!.weight, 1)
  assert.ok(gestureAt('forest', 5.8)!.weight < 0.1)
})
