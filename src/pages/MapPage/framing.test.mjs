import test from 'node:test'
import assert from 'node:assert/strict'
import { declutter, pickNearest, spriteLimits, spriteScale, pixelsOf } from './framing.mjs'

test('spriteScale holds a sprite between the pixel limits', () => {
  const o = { base: 5, fovDeg: 40, viewportH: 600, minPx: 44, maxPx: 90 }
  const far = spriteScale({ ...o, dist: 900 })
  const near = spriteScale({ ...o, dist: 20 })
  const mid = spriteScale({ ...o, dist: 120 })
  assert.ok(Math.abs(pixelsOf(far, 900, 40, 600) - 44) < 1e-6)
  assert.ok(Math.abs(pixelsOf(near, 20, 40, 600) - 90) < 1e-6)
  assert.ok(Math.abs(mid - 5) < 1e-9 || pixelsOf(mid, 120, 40, 600) >= 44)
})
test('phones get smaller limits than desktops, but never under 40px', () => {
  assert.ok(spriteLimits(320).minPx >= 40)
  assert.ok(spriteLimits(1280).minPx >= spriteLimits(320).minPx)
})
test('declutter keeps the higher priority of two crowding points', () => {
  const pts = [
    { x: 0, y: 0, size: 40, priority: 1 },
    { x: 10, y: 0, size: 40, priority: 5 },
    { x: 200, y: 0, size: 40, priority: 0 },
  ]
  const kept = declutter(pts)
  assert.ok(kept.has(1) && kept.has(2) && !kept.has(0))
})
test('declutter keeps everything that has room', () => {
  const pts = Array.from({ length: 5 }, (_, i) => ({ x: i * 100, y: 0, size: 40, priority: i }))
  assert.equal(declutter(pts).size, 5)
})
test('pickNearest takes the closest to the camera within reach, else nothing', () => {
  const pts = [
    { x: 100, y: 100, r: 20, depth: 5 },
    { x: 110, y: 100, r: 20, depth: 2 },
    { x: 400, y: 400, r: 20, depth: 1 },
  ]
  assert.equal(pickNearest(pts, { x: 105, y: 100 }), 1)
  assert.equal(pickNearest(pts, { x: 250, y: 250 }), -1)
})
test('a finger gets at least the minimum radius even for a tiny sprite', () => {
  assert.equal(pickNearest([{ x: 100, y: 100, r: 4, depth: 1 }], { x: 120, y: 112 }, 28), 0)
  assert.equal(pickNearest([{ x: 100, y: 100, r: 4, depth: 1 }], { x: 160, y: 112 }, 28), -1)
})

test('declutter never keeps more than max', () => {
  const pts = Array.from({ length: 10 }, (_, i) => ({ x: i * 200, y: 0, size: 40, priority: i }))
  const kept = declutter(pts, 0.7, 4)
  assert.equal(kept.size, 4)
  assert.ok(kept.has(9) && kept.has(8) && !kept.has(0))
})

import { declutterOnScreen } from './framing.mjs'
test('off-screen and filtered-out points never use up the on-screen budget', () => {
  const bounds = { w: 400, h: 800, margin: 40 }
  const far = Array.from({ length: 30 }, (_, i) => ({ x: 2000 + i * 100, y: 300, size: 50, priority: 100, depth: 0.5 }))
  const behind = [{ x: 200, y: 300, size: 50, priority: 100, depth: 1.4 }]
  const hidden = [{ x: 100, y: 100, size: 50, priority: 100, depth: 0.5, hidden: true }]
  const near = [0, 1, 2].map((i) => ({ x: 60 + i * 140, y: 400, size: 50, priority: 1, depth: 0.5 }))
  const all = [...far, ...behind, ...hidden, ...near]
  const kept = declutterOnScreen(all, bounds, 0.95, 3)
  assert.deepEqual([...kept].sort((a, b) => a - b), [32, 33, 34])
})
test('on-screen points still thin out by priority and the max', () => {
  const bounds = { w: 400, h: 800, margin: 40 }
  const pts = [
    { x: 100, y: 100, size: 50, priority: 5, depth: 0 },
    { x: 110, y: 100, size: 50, priority: 9, depth: 0 },
    { x: 300, y: 500, size: 50, priority: 1, depth: 0 },
    { x: 300, y: 650, size: 50, priority: 0, depth: 0 },
  ]
  assert.deepEqual([...declutterOnScreen(pts, bounds, 0.95, 3)].sort(), [1, 2, 3])
  assert.deepEqual([...declutterOnScreen(pts, bounds, 0.95, 2)].sort(), [1, 2])
})

import { declutterLimits } from './framing.mjs'
test('the declutter cap is high enough to show every character a region puts on one screen', () => {
  for (const w of [360, 430, 768, 1280, 1920]) {
    const { gap, max } = declutterLimits(w)
    assert.ok(max >= 56, `${w}px cap ${max}`)
    assert.ok(gap <= 0.6, `${w}px gap ${gap}`)
  }
})
