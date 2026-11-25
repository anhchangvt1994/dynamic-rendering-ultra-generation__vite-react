import test from 'node:test'
import assert from 'node:assert/strict'
import { TIMING, numberSize, shakeFor } from './timing.mjs'

test('TIMING pins the spec constants', () => {
  assert.deepEqual(TIMING.anticipation, [0.15, 0.25])
  assert.equal(TIMING.heroAnticipation, 0.45)
  assert.equal(TIMING.release, 0.1)
  assert.deepEqual(TIMING.travel, [0.2, 0.5])
  assert.deepEqual(TIMING.impact, [0.25, 0.5])
  assert.deepEqual(TIMING.after, [0.3, 0.8])
  assert.equal(TIMING.critStop, 0.14)
  assert.equal(TIMING.superStop, 0.1)
  assert.equal(TIMING.critSlowmo, 0.12)
  assert.equal(TIMING.maxShakePx, 6)
  assert.equal(TIMING.maxZoom, 0.04)
  assert.equal(TIMING.zoomMinWidth, 481)
  assert.equal(TIMING.flashPerSecond, 3)
})

test('numberSize: 9% sm, 10% md, 40% md, 41% lg; shakeFor(50) === 6, shakeFor(0) === 0', () => {
  assert.equal(numberSize(0), 'sm')
  assert.equal(numberSize(9), 'sm')
  assert.equal(numberSize(10), 'md')
  assert.equal(numberSize(40), 'md')
  assert.equal(numberSize(41), 'lg')
  assert.equal(numberSize(100), 'lg')
  assert.equal(shakeFor(0), 0)
  assert.equal(shakeFor(25), 3)
  assert.equal(shakeFor(50), 6)
  assert.equal(shakeFor(100), 6)
})
