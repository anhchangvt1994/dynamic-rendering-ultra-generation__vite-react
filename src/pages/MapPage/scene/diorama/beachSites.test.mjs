import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutKanto } from './kantoLayout.mjs'
import { storyLayout } from './storyLayout.mjs'
import { characterZones } from './clearance.mjs'
import { SEA, inside, walkable } from './kantoTerrain.mjs'
import { beachSites } from './beachSites.mjs'

const L = layoutKanto(layoutRegion(REGIONS[0]))
const story = storyLayout(L)
const B = beachSites(L, story)
test('raft floats in water, boat/net/fire/ladder stand on dry land; deterministic', () => {
  assert.deepEqual(beachSites(L, story), B)
  assert.ok(!inside(B.raft.x, B.raft.z) && B.raft.y === SEA + 0.35)
  for (const k of ['boat', 'net', 'fire', 'ladder']) assert.ok(walkable(B[k].x, B[k].z), k)
})
test('none sits on a character stage', () => {
  for (const k of ['boat', 'net', 'fire', 'ladder']) for (const z of characterZones(L)) assert.ok(Math.hypot(B[k].x - z.x, B[k].z - z.z) > Math.min(z.r, 9), `${k} on ${z.kind}`)
})
