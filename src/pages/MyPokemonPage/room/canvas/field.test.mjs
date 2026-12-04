import assert from 'node:assert/strict'
import test from 'node:test'
import { skinField } from './field.mjs'

// a flow whose frame 1 is frame 0 moved right by 0.25 and stretched noisily
const json = { frames: 2, frame: { w: 100, h: 100 }, flow: { cols: 2, tile: 16 } }
const mkFlow = (noise) => {
  const width = 32, height = 16, data = new Uint8ClampedArray(width * height * 4), low = new Uint8ClampedArray(width * height * 4)
  for (let K = 0; K < 2; K++) for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const o = (y * width + K * 16 + x) * 4
    let u = (x + 0.5) / 16 - (K ? 0.25 : 0), v = (y + 0.5) / 16
    if (K && noise && (x + y) % 5 === 0) u += 0.06
    const n = Math.round(Math.min(1, Math.max(0, u)) * 65535), m = Math.round(v * 65535)
    data[o] = n >> 8; low[o] = n & 255; data[o + 1] = m >> 8; low[o + 1] = m & 255; data[o + 2] = x < 2 ? 0 : 255; data[o + 3] = 255
  }
  return { width, height, data, low }
}

test('field: one grid per frame; identity in frame 0; frame 1 maps a pixel to where its skin sat in frame 0', () => {
  const f = skinField(mkFlow(false), json, 8)
  assert.equal(f.grid, 8)
  assert.equal(f.cols, 2)
  const at = (K, gx, gy) => { const i = ((Math.floor(K / f.cols) * f.grid + gy) * f.cols * f.grid + (K % f.cols) * f.grid + gx) * 4; return [...f.data.subarray(i, i + 4)] }
  const [u0, v0, c0] = at(0, 4, 4)
  assert.ok(Math.abs(u0 - 4.5 / 8) < 0.03 && Math.abs(v0 - 4.5 / 8) < 0.03 && c0 > 0.9)
  const [u1, , c1] = at(1, 5, 4)
  assert.ok(Math.abs(u1 - (5.5 / 8 - 0.25)) < 0.03, `u1 ${u1}`)
  assert.ok(c1 > 0.9)
})

test('field is smooth: a noisy flow gives neighbouring nodes nearly the same displacement', () => {
  const f = skinField(mkFlow(true), json, 8)
  const base = (K, gx, gy) => f.data[((gy) * f.cols * f.grid + K * f.grid + gx) * 4]
  for (let gx = 3; gx < 6; gx++) assert.ok(Math.abs(base(1, gx + 1, 4) - base(1, gx, 4) - 1 / 8) < 0.03, `node ${gx}`)
})

test('nodes with no sure flow around them have zero confidence', () => {
  const f = skinField(mkFlow(false), json, 8)
  assert.ok(f.data[((4) * f.cols * f.grid + 8 + 0) * 4 + 2] < 0.6, 'left edge cells carry no confidence')
})
