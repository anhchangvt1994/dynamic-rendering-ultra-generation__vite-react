import test from 'node:test'
import assert from 'node:assert/strict'
import { boxFromAlpha, fitFor, layoutFor } from './visibleBox.mjs'

const rgba = (w, h, rect) => {
  const d = new Uint8ClampedArray(w * h * 4)
  for (let y = rect.y0; y <= rect.y1; y++) for (let x = rect.x0; x <= rect.x1; x++) d[(y * w + x) * 4 + 3] = 255
  return d
}

test('the visible box is the bounding box of the pixels that are not transparent', () => {
  const b = boxFromAlpha(rgba(10, 10, { x0: 2, y0: 3, x1: 5, y1: 8 }), 10, 10)
  assert.deepEqual([b.x0, b.x1, b.y0, b.y1], [0.2, 0.6, 0.3, 0.9])
})
test('faint antialiasing pixels do not widen the box', () => {
  const d = rgba(10, 10, { x0: 4, y0: 4, x1: 5, y1: 5 })
  d[(0 * 10 + 0) * 4 + 3] = 8
  const b = boxFromAlpha(d, 10, 10)
  assert.deepEqual([b.x0, b.x1], [0.4, 0.6])
})
test('a fully transparent image has no box', () => {
  assert.equal(boxFromAlpha(new Uint8ClampedArray(400), 10, 10), null)
})
test('layout centres the visible mass on the cell and plants its feet, wherever the tail sticks out', () => {
  const l = layoutFor({ x0: 0.1, x1: 0.9, y0: 0.2, y1: 0.8 })
  assert.equal(l.cx, 0.5)
  assert.equal(l.by1, 0.8)
  assert.equal(l.hf, 0.6)
  assert.equal(l.wf, 0.8)
  const tail = layoutFor({ x0: 0, x1: 0.5, y0: 0, y1: 1 })
  assert.equal(tail.cx, 0.25, 'the sprite is shifted by its own box, not by the image middle')
})
test('an unreadable image falls back to a plain centred layout', () => {
  assert.deepEqual(layoutFor(null), { cx: 0.5, by1: 0.95, hf: 0.9, wf: 0.8 })
})

test('fitFor scales the visible mass to the frame and moves its centre to the frame centre', () => {
  const tail = { x0: 0, x1: 0.8, y0: 0.2, y1: 0.8 }
  const f = fitFor(tail, { fill: 0.8 })
  assert.equal(f.s, 1)
  assert.equal(Math.round(f.dx * 1000) / 1000, 0.1, 'a mass that hugs the left edge is pushed right by its own offset')
  assert.equal(f.dy, 0)
})
test('fitFor never blows a tiny mass up past the cap, and shrinks a mass that overfills', () => {
  assert.equal(fitFor({ x0: 0.45, x1: 0.55, y0: 0.45, y1: 0.55 }, { fill: 0.8, max: 2 }).s, 2)
  assert.equal(fitFor({ x0: 0, x1: 1, y0: 0, y1: 1 }, { fill: 0.8 }).s, 0.8)
})
test('feet anchor plants the bottom of the mass on the ground line of the frame', () => {
  const f = fitFor({ x0: 0.25, x1: 0.75, y0: 0.1, y1: 0.7 }, { fill: 0.9, anchor: 'feet' })
  const bottom = 0.5 + (0.7 - 0.5) * f.s + f.dy
  assert.equal(Math.round(bottom * 1000) / 1000, 0.95)
})
test('without a box the frame is left alone', () => {
  assert.deepEqual(fitFor(null), { s: 1, dx: 0, dy: 0 })
})
