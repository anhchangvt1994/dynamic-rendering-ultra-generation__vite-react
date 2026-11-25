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

test('every id in hero-list output has a hero recipe of tier S', async () => {
  const { HERO_IDS, recipeFor: rf } = await import('../index.mjs')
  assert.ok(HERO_IDS.length >= 100, `only ${HERO_IDS.length}`)
  assert.equal(new Set(HERO_IDS).size, HERO_IDS.length)
  for (const id of HERO_IDS) {
    assert.ok(MOVES[id], `${id} is not a move`)
    const r = rf(id)
    assert.equal(r.tier, 'S', id)
    assert.ok(r.tracks.filter((t) => t.primitive === 'vfx').length >= 1, `${id} lacks a finale`)
    assert.ok(r.timing.anticipation <= TIMING.heroAnticipation, id)
  }
})

test('preloadRecipes loads only the hero recipes of the moves present', async () => {
  const { preloadRecipes, loadedHeroes, hasHero } = await import('../index.mjs')
  const before = loadedHeroes().length
  const got = preloadRecipes(['overheat', 'tackle', 'overheat', 'hyper-beam', 'splash'])
  assert.deepEqual(got.sort(), ['hyper-beam', 'overheat'])
  assert.ok(hasHero('overheat') && !hasHero('tackle'))
  assert.ok(loadedHeroes().length >= before)
  assert.ok(!loadedHeroes().includes('dragon-pulse') || before > 0, 'unrelated hero recipes are not loaded by this call')
})

test('fire moves never use a directional flame cone on cast or rotated downward on impact (heat-wave, overheat, fire-blast)', () => {
  for (const id of ['heat-wave', 'overheat', 'fire-blast', 'flamethrower', 'eruption', 'flare-blitz']) {
    const r = recipeFor(id)
    for (const tr of r.tracks) {
      if (tr.primitive !== 'vfx') continue
      if (tr.phase === 'cast' || tr.phase === 'impact') {
        assert.notEqual(tr.params.kind, 'flame', `${id} ${tr.phase} must not use directional flame`)
      }
    }
    assert.ok(r.tracks.some((tr) => tr.phase === 'impact' && tr.primitive === 'vfx' && (tr.params.kind === 'inferno' || tr.params.kind === 'barrage')), id)
  }
})
