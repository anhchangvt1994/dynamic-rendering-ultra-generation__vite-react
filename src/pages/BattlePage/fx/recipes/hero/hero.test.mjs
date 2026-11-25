import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../../../data/battle-data.mjs'
import { MATERIALS } from '../../materials.mjs'
import { PRIMITIVE_NAMES } from '../../gpu/index.mjs'
import { TIMING } from '../../timing.mjs'
import { recipeFor } from '../index.mjs'
import { GATE_HERO_IDS } from './index.mjs'

const PRIMS = new Set(PRIMITIVE_NAMES)

test('each of the 8 gate recipes is tier S, uses its material, hits timing windows and stays inside particle budget', () => {
  assert.deepEqual([...GATE_HERO_IDS].sort(), ['close-combat', 'earthquake', 'flamethrower', 'ice-beam', 'psychic', 'shadow-ball', 'surf', 'thunderbolt'])
  for (const id of GATE_HERO_IDS) {
    const r = recipeFor(id)
    assert.equal(r.tier, 'S', id)
    assert.equal(r.material, MATERIALS[MOVES[id].type], id)
    assert.ok(r.timing.anticipation <= TIMING.heroAnticipation, `${id} anticipation`)
    assert.ok(r.timing.travel >= TIMING.travel[0] && r.timing.travel <= TIMING.travel[1], `${id} travel`)
    assert.ok(r.timing.impact >= TIMING.impact[0] && r.timing.impact <= TIMING.impact[1], `${id} impact`)
    let particles = 0
    for (const tr of r.tracks) {
      assert.ok(PRIMS.has(tr.primitive), `${id}: unknown primitive ${tr.primitive}`)
      if (tr.primitive === 'particles') particles += tr.params.count ?? 0
    }
    assert.ok(particles <= 400, `${id} particle count ${particles}`)
    assert.ok(r.tracks.length >= 4, `${id} should have rich multi-track choreography`)
  }
  assert.equal(recipeFor('flamethrower').decal, 'scorch')
  assert.equal(recipeFor('thunderbolt').decal, 'spark-mark')
  assert.equal(recipeFor('surf').decal, 'puddle')
  assert.equal(recipeFor('earthquake').decal, 'crack')
  assert.equal(recipeFor('ice-beam').decal, 'frost')
  assert.equal(recipeFor('surf').tileFx, 'telegraph')
  assert.equal(recipeFor('earthquake').tileFx, 'telegraph')
})
