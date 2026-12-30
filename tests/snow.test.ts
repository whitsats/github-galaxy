import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Matrix4, Vector3 } from 'three'
import { SnowTrail } from '../src/snow.ts'

function boots() {
  const walker = new Group()
  walker.scale.setScalar(0.1)
  walker.position.y = 1.016
  const left = new Group()
  left.position.set(-0.188, 0.41, 0.064)
  const right = new Group()
  right.position.set(0.188, 0.41, -0.04)
  return { walker, left, right }
}

test('snow prints follow the planted foot, stay on the slope and skip water', () => {
  const trail = new SnowTrail()
  const { walker, left, right } = boots()
  const surface = (n: Vector3) => 1.016 + n.x * 0.08
  trail.step(walker, left, () => 0.962, 0)
  assert.equal(trail.count, 0)
  trail.step(walker, left, surface, 1)
  trail.step(walker, right, surface, 1.4)
  assert.equal(trail.count, 2)
  const matrix = new Matrix4()
  for (let i = 0; i < 2; i++) {
    trail.getMatrixAt(i, matrix)
    const p = new Vector3().setFromMatrixPosition(matrix)
    assert.equal(Math.sign(p.x), i === 0 ? -1 : 1)
    assert.ok(Math.abs(p.length() - surface(p.clone().normalize())) < 0.002)
    const up = new Vector3(0, 1, 0).transformDirection(matrix)
    assert.ok(up.y > 0.98 && up.x < -0.04)
  }
})

test('snow trails recycle their slots and restart cleanly after expiry or scene changes', () => {
  const trail = new SnowTrail()
  const { walker, left, right } = boots()
  const snow = () => 1.016
  for (let i = 0; i < 55; i++) trail.step(walker, left, snow, i * 0.15)
  assert.equal(trail.count, trail.instanceMatrix.count)
  trail.updateTrail(18, true)
  assert.equal(trail.visible, false)
  trail.step(walker, right, snow, 19)
  trail.updateTrail(19, true)
  assert.equal(trail.count, 1)
  assert.equal(trail.geometry.getAttribute('born').getX(0), 19)
  trail.updateTrail(20, false)
  assert.equal(trail.count, 0)
})
