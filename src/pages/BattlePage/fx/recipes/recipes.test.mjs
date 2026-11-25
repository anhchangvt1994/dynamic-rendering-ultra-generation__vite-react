import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../../data/battle-data.mjs'
import { PRIMITIVE_NAMES } from '../gpu/index.mjs'
import { ARCHETYPES, archetypeRecipe } from './archetypes.mjs'
import { MATERIALS } from '../materials.mjs'
import { recipeFor, recipeSignature } from './index.mjs'

const PRIMS = new Set(PRIMITIVE_NAMES)
const MELEE = new Set(['rush', 'slash', 'bite', 'punch', 'slam'])

test('ARCHETYPES lists all 24 archetypes from spec §5.3', () => {
  assert.equal(ARCHETYPES.length, 24)
  for (const name of ['projectile', 'beam', 'lightning', 'barrage', 'lob', 'homing', 'rush', 'slash', 'bite', 'punch', 'slam', 'burst', 'quake', 'sweep', 'rain', 'storm', 'drain', 'swap', 'power-up', 'dance', 'shield', 'heal', 'terrain', 'weather']) {
    assert.ok(ARCHETYPES.includes(name), name)
  }
})

test('every one of the 797 moves resolves to a recipe whose primitives are registered', () => {
  const ids = Object.keys(MOVES)
  assert.equal(ids.length, 797)
  for (const id of ids) {
    const r = recipeFor(id)
    assert.equal(r.id, id)
    assert.ok(['S', 'A', 'B'].includes(r.tier), id)
    assert.ok(ARCHETYPES.includes(r.archetype), `${id}: ${r.archetype}`)
    assert.ok(r.tracks.length > 0, id)
    for (const tr of r.tracks) assert.ok(PRIMS.has(tr.primitive), `${id}: unknown primitive ${tr.primitive}`)
  }
})

test('signatures stay unique across all 797 moves', () => {
  const seen = new Map()
  for (const id of Object.keys(MOVES)) {
    const sig = recipeSignature(recipeFor(id))
    assert.ok(!seen.has(sig), `${id} collides with ${seen.get(sig)}: ${sig}`)
    seen.set(sig, id)
  }
})

test('melee moves use melee archetypes; area moves telegraph their tiles', () => {
  for (const id of ['tackle', 'close-combat', 'bite', 'mach-punch', 'iron-tail']) {
    assert.ok(MELEE.has(recipeFor(id).archetype), `${id}: ${recipeFor(id).archetype}`)
  }
  for (const id of ['earthquake', 'surf', 'blizzard']) {
    const r = recipeFor(id)
    assert.equal(r.tileFx, 'telegraph', id)
  }
  assert.ok(archetypeRecipe('beam', MATERIALS.ice, MOVES['ice-beam']).tracks.some((t) => t.primitive === 'beam'))
})

test('every damaging move gets at least one bespoke vfx set-piece on impact; no generated move keeps a washed-out flipbook impact', async () => {
  const { MOVES } = await import('../../data/battle-data.mjs')
  const { recipeFor } = await import('./index.mjs')
  for (const [id, mv] of Object.entries(MOVES)) {
    if (mv.cls === 'status') continue
    const r = recipeFor(id)
    assert.ok(r.tracks.some((t) => t.phase === 'impact' && t.primitive === 'vfx'), `${id} has no vfx impact`)
    if (r.tier !== 'S') assert.ok(!r.tracks.some((t) => t.phase === 'impact' && t.primitive === 'flipbook'), `${id} still has a flipbook impact`)
  }
})
