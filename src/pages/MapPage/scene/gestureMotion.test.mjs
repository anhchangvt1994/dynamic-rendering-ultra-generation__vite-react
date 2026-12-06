import test from 'node:test'
import assert from 'node:assert/strict'
import * as motion from './gestureMotion.mjs'

test('recent pointer samples produce signed velocity and stale release stops', () => {
  assert.deepEqual(motion.velocityFromSamples([], 100), { x: 0, y: 0 })
  assert.deepEqual(motion.velocityFromSamples([{ x: 0, y: 0, t: 0 }], 0), { x: 0, y: 0 })
  const samples = [{ x: 900, y: 0, t: 0 }, { x: 0, y: 0, t: 100 }, { x: -100, y: 50, t: 150 }]
  assert.deepEqual(motion.velocityFromSamples(samples, 150), { x: -2000, y: 1000 })
  assert.deepEqual(motion.velocityFromSamples(samples, 350), { x: 0, y: 0 })
  const queuedSamples = [{ x: 0, y: 0, t: 100 }, { x: -40, y: 0, t: 140 }, { x: -80, y: 0, t: 180 }]
  assert.deepEqual(motion.velocityFromSamples(queuedSamples, 180), { x: -1000, y: 0 })
  assert.deepEqual(motion.velocityFromSamples(queuedSamples, 181), { x: -1000, y: 0 })
})
test('fast flick crosses multiple islands; slow, reduced, and edge releases stay predictable', () => {
  assert.ok(motion.projectCarouselIndex(2.2, 8, 9, false) >= 4)
  assert.equal(motion.projectCarouselIndex(2.2, 0.1, 9, false), 2)
  assert.equal(motion.projectCarouselIndex(2.2, 8, 9, true), 2)
  assert.equal(motion.projectCarouselIndex(0, -20, 9, false), 0)
  assert.equal(motion.projectCarouselIndex(8, 20, 9, false), 8)
})
test('pan integrates exponential decay independently of frame rate', () => {
  const one = motion.integrateVelocity(0, -100, 0.1, 5)
  let split = { position: 0, velocity: -100 }
  for (let i = 0; i < 10; i++) split = motion.integrateVelocity(split.position, split.velocity, 0.01, 5)
  assert.ok(Math.abs(one.position - split.position) < 1e-8)
  assert.ok(one.position < 0 && one.velocity > -100)
  assert.ok(Number.isFinite(motion.integrateVelocity(0, 100, 10, 5).position))
})
test('spring preserves fling direction initially and converges without runaway', () => {
  let s = motion.springStep(2.2, 8, 5, 1 / 60)
  assert.ok(s.position > 2.2 && s.velocity > 0)
  for (let i = 0; i < 240; i++) s = motion.springStep(s.position, s.velocity, 5, 1 / 60)
  assert.ok(Math.abs(s.position - 5) < 0.001)
  assert.ok(Math.abs(s.velocity) < 0.001)
})
