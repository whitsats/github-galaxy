import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nextBeatTime, outputCurve } from '../src/sound.ts'

test('the master output stays linear at normal levels and rolls off symmetrically below full scale', () => {
  const curve = outputCurve()
  const last = curve.length - 1
  assert.equal(curve[last / 2], 0)
  for (let i = 0; i <= last; i++) {
    const x = (2 * i) / last - 1
    assert.ok(Math.abs(curve[i]) < 0.85)
    assert.ok(Math.abs(curve[i] + curve[last - i]) < 1e-6)
    if (i) assert.ok(curve[i] >= curve[i - 1])
    if (Math.abs(x) <= 0.62) assert.equal(curve[i], x)
  }
})

test('a delayed scheduler leaves the earliest melody a full attack, without shifting on-time notes', () => {
  assert.equal(nextBeatTime(1.2, 1), 1.2)
  for (const time of [0.6, 0.99, 1.01]) {
    assert.ok(nextBeatTime(time, 1) - 0.014 * 1.15 >= 1.05)
  }
})
