import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutKanto } from './kantoLayout.mjs'
import { storyLayout } from './storyLayout.mjs'
import { characterZones } from './clearance.mjs'
import * as T from './kantoTerrain.mjs'

test('riverbank grasses stay dry and clear of characters, paths and houses', async () => {
  const { bankGrass } = await import('./streamDressing.mjs')
  const L = layoutKanto(layoutRegion(REGIONS.find(r => r.id === 'kanto'))), story = storyLayout(L)
  const grass = bankGrass(L, story), stages = characterZones(L)
  assert.ok(grass.length > 20 && grass.length <= 500)
  assert.deepEqual(grass, bankGrass(L, story))
  assert.ok(grass.some(p => Math.abs(p.x / 3 - Math.round(p.x / 3)) > 0.05), 'tufts must not line up on the sampling grid')
  assert.ok(new Set(grass.map(p => p.blades)).size > 1, 'vary the number of blades per tuft')
  for (const p of grass) {
    assert.ok(T.walkable(p.x, p.z))
    assert.ok(Math.abs(p.y - T.groundAt(p.x, p.z)) < 1e-6)
    assert.ok(stages.every(s => Math.hypot(p.x - s.x, p.z - s.z) > s.r + 1))
    assert.ok(L.houses.every(h => Math.hypot(p.x - h.x, p.z - h.z) > 14 * h.s + 2))
    assert.ok(story.paths.every(path => path.points.every(q => Math.hypot(p.x - q.x, p.z - q.z) > path.width + 3)))
  }
})
test('water ribbon follows the river centre, with no degenerate UVs or triangles', async () => {
  const { streamRibbon } = await import('./streamDressing.mjs')
  const g = streamRibbon(), p = g.attributes.position, uv = g.attributes.uv
  assert.ok(p.count > 100)
  assert.ok([...p.array, ...uv.array].every(Number.isFinite))
  for (let i = 0; i < p.count; i++) {
    const r = T.riverAt(p.getX(i), p.getZ(i))
    assert.ok(r.d <= r.w + 0.1)
    assert.ok(Math.abs(p.getY(i) - (T.SEA + 0.4)) < 1e-6)
  }
  g.dispose()
})

test('waterfall and river share one palette: luminance steps down gently, never white-to-dark', async () => {
  const { waterTones } = await import('./streamDressing.mjs')
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const t = waterTones('#85bdb9', '#527f8c', '#f5f0d9')
  assert.ok(lum(t.fall) >= lum(t.river), 'fall is a touch lighter than the river')
  assert.ok(lum(t.fall) - lum(t.river) < 0.14, 'but not the near-white of the old fall')
  assert.ok(lum(t.fall) < lum(t.foam) - 0.2, 'fall stays clearly below foam white')
  assert.match(t.river, /^#[0-9a-f]{6}$/i)
})

test('meadow grass covers open grassland densely, clear of stages, paths, houses, water and slopes', async () => {
  const { meadowGrass } = await import('./streamDressing.mjs')
  const L = layoutKanto(layoutRegion(REGIONS.find(r => r.id === 'kanto'))), story = storyLayout(L)
  const grass = meadowGrass(L, story), stages = characterZones(L)
  assert.ok(grass.length >= 300 && grass.length <= 1100, `count ${grass.length}`)
  assert.deepEqual(grass, meadowGrass(L, story))
  for (const p of grass) {
    assert.ok(T.walkable(p.x, p.z) && T.slopeAt(p.x, p.z) <= 0.4 && T.heightAt(p.x, p.z) < 14)
    assert.ok(Math.abs(p.y - T.groundAt(p.x, p.z)) < 1e-6)
    assert.ok(stages.every(s => Math.hypot(p.x - s.x, p.z - s.z) > s.r + 1))
    assert.ok(L.houses.every(h => Math.hypot(p.x - h.x, p.z - h.z) > 14 * h.s + 2))
    assert.ok(story.paths.every(path => path.points.every(q => Math.hypot(p.x - q.x, p.z - q.z) > path.width + 3)))
  }
})
