import test from 'node:test'
import assert from 'node:assert/strict'
import { PAPER_SKY } from './paperSky.mjs'

const sat = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
  return { s: mx - mn, l } // chroma: HSL saturation explodes near white
}
test('paper sky is a pale warm backdrop, never saturated cyan', () => {
  for (const k of ['top', 'mid', 'low', 'background', 'fog', 'cloud', 'cloudShade']) {
    const { s, l } = sat(PAPER_SKY[k])
    assert.ok(s <= 0.25 && l >= 0.6, `${k} ${PAPER_SKY[k]}`)
  }
})

import { cloudBlocksIsland, skyCloudSlots } from './paperSky.mjs'
test('no backdrop cloud sits between the camera and the island, and none is huge', () => {
  assert.ok(cloudBlocksIsland(0, 200, 300) && cloudBlocksIsland(100, -150, 20))
  assert.ok(!cloudBlocksIsland(0, 200, -600) && !cloudBlocksIsland(900, 200, 300))
  const slots = skyCloudSlots(18)
  assert.equal(slots.length, 18)
  assert.deepEqual(slots, skyCloudSlots(18))
  for (const s of slots) { assert.ok(!cloudBlocksIsland(s.x, s.y, s.z)); assert.ok(s.scale <= 42) }
})

import { skyBalloonSlots } from './paperSky.mjs'
test('balloons: never in front of the island or near the camera, well apart, deterministic', () => {
  const b = skyBalloonSlots(5)
  assert.equal(b.length, 5)
  assert.deepEqual(b, skyBalloonSlots(5))
  for (const s of b) { assert.ok(!cloudBlocksIsland(s.x, s.y, s.z)); assert.ok(s.z < 50 && s.scale >= 1.2 && s.scale <= 2.4) }
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) assert.ok(Math.hypot(b[i].x - b[j].x, b[i].y - b[j].y, b[i].z - b[j].z) >= 150)
  assert.equal(skyCloudSlots(30).length, 30)
})
