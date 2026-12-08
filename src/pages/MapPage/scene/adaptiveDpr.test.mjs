import test from 'node:test'
import assert from 'node:assert/strict'
import { createAdaptiveDpr } from './adaptiveDpr.mjs'

const feed = (a, ms, n) => { let out = null; for (let i = 0; i < n; i++) out = a.sample(ms) ?? out; return out }

test('keeps the sharp resolution while frames stay inside the budget', () => {
  const a = createAdaptiveDpr({ max: 2 })
  assert.equal(feed(a, 16, 300), null)
  assert.equal(a.dpr, 2)
})
test('steps down one notch per slow window, never below the floor', () => {
  const a = createAdaptiveDpr({ max: 2, min: 1.25, window: 10 })
  assert.equal(feed(a, 40, 10), 1.75)
  assert.equal(feed(a, 40, 10), 1.5)
  assert.equal(feed(a, 40, 10), 1.25)
  assert.equal(feed(a, 40, 10), null)
  assert.equal(a.dpr, 1.25)
})
test('ignores stalls (tab switch, long tasks) rather than counting them as slow frames', () => {
  const a = createAdaptiveDpr({ max: 2, window: 10 })
  assert.equal(feed(a, 3000, 30), null)
  assert.equal(a.dpr, 2)
})
test('a device stuck at a few frames per second still steps down', () => {
  const a = createAdaptiveDpr({ max: 2, window: 10 })
  assert.equal(feed(a, 370, 10), 1.75)
})
