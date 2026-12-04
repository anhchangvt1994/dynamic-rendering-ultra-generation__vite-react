import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutKanto as kantoLayout } from './kantoLayout.mjs'
import { calmProps, CAPS } from './calmProps.mjs'
import { storyLayout } from './storyLayout.mjs'

const L = kantoLayout(layoutRegion(REGIONS[0]))
const story = storyLayout(L)
const calm = calmProps(L, story)
const groups = { ...Object.fromEntries(Object.entries(calm.trees).map(([k, v]) => [`tree:${k}`, v])), rocks: calm.rocks, flowers: calm.flowers }

test('calm selection is deterministic, capped and never empties a kind', () => {
  assert.deepEqual(calmProps(L, story), calm)
  for (const [k, v] of Object.entries(calm.trees)) { assert.ok(v.length <= CAPS[k], k); assert.ok(v.length >= 2, `${k} kept`) }
  assert.ok(calm.rocks.length <= CAPS.rocks && calm.rocks.length >= 2)
  assert.ok(calm.flowers.length <= CAPS.flowers && calm.flowers.length >= 2)
  const trees = Object.values(calm.trees).flat().length
  assert.ok(trees <= 40, `trees ${trees}`)
  assert.ok(trees < Object.values(L.trees).flat().length, 'fewer than before')
})

test('every kept prop belongs to a cluster of at least two', () => {
  for (const [k, v] of Object.entries(groups)) for (const p of v) assert.ok(v.some((q) => q !== p && Math.hypot(p.x - q.x, p.z - q.z) <= 14), `${k} lone prop`)
})

test('kept props stay clear of trails and scene interiors', () => {
  for (const v of Object.values(groups)) for (const p of v) {
    for (const s of story.scenes) assert.ok(Math.hypot(p.x - s.x, p.z - s.z) > 17, 'scene')
    for (const path of story.paths) for (const q of path.points) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > path.width + 3, 'path')
  }
})
