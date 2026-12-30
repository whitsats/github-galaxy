import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_DIST,
  DEFAULT_ELEV,
  DEFAULT_ROLL,
  HOME_ORBIT,
  MAX_ELEV,
  MIN_ELEV,
  fitGalaxyMetrics,
  placeHome,
  projectGalaxy,
} from '../src/galaxy3d.ts'

test('the base uses a stable gap on the outer ring, independent of repository order', () => {
  const planets = [
    { gx: -1, gy: 0, gz: 0 },
    { gx: 0, gy: 0.04, gz: 0.87 },
    { gx: 0.38, gy: -0.03, gz: -0.23 },
  ]
  const port = placeHome(planets)
  assert.ok(Math.abs(Math.hypot(port.gx, port.gz) - 1.14) < 1e-9)
  assert.deepEqual(placeHome(planets.slice().reverse()), port)
  assert.notDeepEqual(placeHome([]), port)
  for (const p of planets) assert.ok(Math.hypot(port.gx - p.gx, port.gz - p.gz) > 0.7)
})

test('the home orbit stays in the field through a full turn on desktop and mobile', () => {
  for (const [width, height] of [
    [1240, 545],
    [304, 370],
    [814, 252],
    [556, 164],
  ]) {
    for (const elev of [MIN_ELEV, DEFAULT_ELEV, MAX_ELEV]) {
      const metrics = fitGalaxyMetrics(width, height, Math.max(DEFAULT_ELEV, elev), HOME_ORBIT)
      for (let i = 0; i < 72; i++) {
        const camera = {
          ...metrics,
          elev,
          spin: (i * Math.PI) / 36,
          roll: DEFAULT_ROLL,
          dist: DEFAULT_DIST,
        }
        const p = projectGalaxy(HOME_ORBIT, 0, 0, camera)
        assert.ok(p.x > 0 && p.x < width && p.y > 0 && p.y < height)
      }
    }
  }
})
