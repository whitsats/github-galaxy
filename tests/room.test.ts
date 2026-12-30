import test from 'node:test'
import assert from 'node:assert/strict'
import { crewX, crewZ, nearbyExhibit, roomStep } from '../src/room.ts'

test('every group size leaves a clear place to stand, even when the last group fills up', () => {
  for (const count of [1, 2, 3]) {
    for (let ix = -80; ix <= 80; ix++) {
      for (let iz = -20; iz <= 20; iz++) {
        const { x, z } = roomStep(ix / 20, crewZ + iz / 20, count)
        for (let i = 0; i < count; i++) {
          assert.ok(Math.hypot(x - crewX(i, count), z - crewZ) >= 0.73 - 1e-6)
        }
        assert.ok(Math.abs(x) <= 3.05 && z >= (Math.abs(x) > 1.79 ? -0.39 : -0.91))
      }
    }
  }
})

test('the closest display responds from the centre aisle and from behind the crew', () => {
  assert.equal(nearbyExhibit('cabin', 0, 1), undefined)
  assert.equal(nearbyExhibit('cabin', 0, -0.7), 'stamps')
  assert.equal(nearbyExhibit('cabin', 0.02, -0.7), 'album')
  assert.equal(nearbyExhibit('archive', 0, -0.7), undefined)
  assert.equal(nearbyExhibit('archive', -2.9, -0.35), 'timeline')
  assert.equal(nearbyExhibit('archive', 2.9, -0.35), 'crew')
})
