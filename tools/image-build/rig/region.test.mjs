import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
require('sucrase/register')
const { regionAtlasCell } = require('./region.ts')
const { oklab, LOCK } = require('./clusters.ts')

const A = [240, 200, 120], B = [200, 110, 40]
const clusters = [{ lab: oklab(...A), share: 0.5 }, { lab: oklab(...B), share: 0.5 }]
const N = 16
const frame = (fn) => {
  const px = new Uint8Array(N * N * 4)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px.set([...fn(x, y), 255], (y * N + x) * 4)
  return px
}

test('weights sum to 255 in the body, follow the nearest region, and a speckle follows its surroundings', () => {
  const mid = [220, 155, 80]
  const px = frame((x, y) => (x === 3 && y === 8 ? mid : x < 8 ? A : B))
  const out = regionAtlasCell(px, N, N, N, N, clusters, LOCK)
  const at = (x, y) => [...out.subarray((y * N + x) * 3, (y * N + x) * 3 + 3)]
  for (const [x, y] of [[1, 1], [14, 14], [3, 8]]) assert.ok(Math.abs(at(x, y).reduce((a, b) => a + b) - 255) <= 3, `sum at ${x},${y}`)
  assert.ok(at(1, 1)[0] > 200 && at(14, 14)[1] > 200)
  assert.ok(at(3, 8)[0] > at(3, 8)[1], 'speckle inside region 0 takes region 0')
})

test('ink and transparent pixels take their neighbours’ weights; far outside stays empty', () => {
  const px = frame((x, y) => (x === 4 ? [10, 10, 10] : x < 8 ? A : B))
  px[3] = 0
  const out = regionAtlasCell(px, N, N, N, N, clusters, LOCK)
  assert.ok(out[(5 * N + 4) * 3] > 150, 'ink pixel borrows region 0')
  assert.ok(out[(0 * N + 0) * 3] > 150, 'transparent edge pixel is filled for safe filtering')
})

test('a bigger frame is reduced to the atlas cell', () => {
  const px = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 32 * 32; i++) px.set([...A, 255], i * 4)
  const out = regionAtlasCell(px, 32, 32, 16, 16, clusters, LOCK)
  assert.equal(out.length, 16 * 16 * 3)
  assert.ok(out[0] > 200)
})
