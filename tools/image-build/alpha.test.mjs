import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
require('sucrase/register')
const sharp = require('sharp')
const { thinSafeAlpha } = require('./pipeline.ts')

const fixture = async () => {
  const w = 96, h = 64, raw = Buffer.alloc(w * h)
  // A solid body with an isolated thin antenna attached to its top.
  for (let y = 24; y < 58; y++) for (let x = 24; x < 72; x++) raw[y * w + x] = 255
  for (let y = 6; y < 25; y++) for (let x = 46; x < 49; x++) raw[y * w + x] = 255
  return sharp(raw, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer()
}

test('alpha has one continuous edge, never a detached second contour', async () => {
  const mask = await fixture()
  const alpha = await thinSafeAlpha(mask, 96, 64)
  for (const y of [30, 40, 50]) {
    let previous = 0
    for (let x = 10; x < 48; x++) {
      const value = alpha[y * 96 + x]
      assert.ok(value >= previous, `alpha reverses toward body at ${x},${y}: ${previous} -> ${value}`)
      previous = value
    }
  }
})

test('thin antenna and solid body survive without filling transparent background', async () => {
  const alpha = await thinSafeAlpha(await fixture(), 96, 64)
  assert.ok(alpha[12 * 96 + 47] > 180, 'antenna survives')
  assert.equal(alpha[40 * 96 + 40], 255)
  assert.equal(alpha[2 * 96 + 2], 0)
})
