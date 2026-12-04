import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutKanto } from './kantoLayout.mjs'
import { characterZones } from './clearance.mjs'
import { walkable } from './kantoTerrain.mjs'
import { lampSites } from './lamps.mjs'

const L = layoutKanto(layoutRegion(REGIONS[0]))
test('few street lamps and window glows, deterministic, on dry land and off the character stages', () => {
  const a = lampSites(L)
  assert.deepEqual(lampSites(L), a)
  assert.ok(a.posts.length >= 3 && a.posts.length <= 8, `${a.posts.length} posts`)
  assert.equal(a.windows.length, L.houses.length)
  for (const p of a.posts) {
    assert.ok(walkable(p.x, p.z))
    for (const z of characterZones(L)) assert.ok(Math.hypot(p.x - z.x, p.z - z.z) > 3, 'post inside a stage core')
  }
  assert.ok(a.beam.y > 40, 'lantern high on the lighthouse')
})
