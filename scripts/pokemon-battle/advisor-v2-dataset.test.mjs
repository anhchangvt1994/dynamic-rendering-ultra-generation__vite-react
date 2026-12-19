import test from 'node:test'
import assert from 'node:assert/strict'
import { battleSeed, selectGyms, pairRow, mixedSeed } from './advisor-v2-dataset.mjs'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'

test('battle seeds are the fixed documented list', () => {
  assert.deepEqual([1, 2, 3].map(battleSeed), [7930, 15849, 23768])
})

test('opponent subsets: even = the 52 even positions, odd = the other 52, all = every encounter, no overlap between even and odd', () => {
  const even = selectGyms('even'), odd = selectGyms('odd'), all = selectGyms('all')
  assert.equal(all.length, GYMS.length)
  assert.equal(even.length + odd.length, all.length)
  assert.equal(even.length, 52)
  assert.equal(new Set([...even, ...odd].map((g) => g.id)).size, all.length)
  assert.throws(() => selectGyms('half'), /unknown subset/)
})

test('one pair: a fresh team vs one encounter gives readable features and one win flag per seed, identical when repeated', () => {
  const gym = GYMS.find((g) => g.id === 'kanto-brock')
  const a = pairRow({ teamSeed: 920000, gym, seeds: 2 })
  const b = pairRow({ teamSeed: 920000, gym, seeds: 2 })
  assert.deepEqual(a, b)
  assert.equal(a.features.length, 8)
  assert.ok(a.features.every(Number.isFinite))
  assert.equal(a.wins.length, 2)
  assert.ok(a.wins.every((w) => w === 0 || w === 1))
  assert.equal(a.teamSeed, 920000)
  assert.equal(a.gymId, 'kanto-brock')
  assert.equal(typeof a.held, 'boolean')
})

test('the seeds of a pair are a prefix: asking for 3 gives the same first 2 outcomes', () => {
  const gym = GYMS.find((g) => g.id === 'kanto-brock')
  const two = pairRow({ teamSeed: 920001, gym, seeds: 2 })
  const three = pairRow({ teamSeed: 920001, gym, seeds: 3 })
  assert.deepEqual(three.wins.slice(0, 2), two.wins)
})

test('mixed seeds: a deterministic, well spread 32-bit seed per (team, opponent, index), unlike the arithmetic battleSeed list', () => {
  assert.equal(mixedSeed(920000, 'kanto-brock', 1), mixedSeed(920000, 'kanto-brock', 1))
  const seeds = new Set()
  for (let t = 0; t < 20; t++) for (let k = 1; k <= 8; k++) seeds.add(mixedSeed(930000 + t, 'kanto-misty', k))
  assert.equal(seeds.size, 160)
  for (const s of seeds) assert.ok(Number.isInteger(s) && s >= 0 && s < 2 ** 32)
  assert.notEqual(mixedSeed(920000, 'kanto-brock', 1), mixedSeed(920000, 'kanto-misty', 1))
})

test('mixed pair: every seed has its OWN encounter features, the win flags are for those encounters, and the old fields stay', () => {
  const gym = GYMS.find((g) => g.id === 'kanto-brock')
  const row = pairRow({ teamSeed: 920000, gym, seeds: 3, mixed: true })
  assert.equal(row.schema, 3)
  assert.equal(row.featuresBySeed.length, 3)
  assert.ok(row.featuresBySeed.every((f) => f.length === 8 && f.every(Number.isFinite)))
  assert.deepEqual(row.features, row.featuresBySeed[0])
  assert.equal(row.wins.length, 3)
  // the opponent roster differs between seeds, so the features differ too
  assert.ok(new Set(row.featuresBySeed.map((f) => f.join(','))).size > 1)
  // a prefix again
  const two = pairRow({ teamSeed: 920000, gym, seeds: 2, mixed: true })
  assert.deepEqual(two.wins, row.wins.slice(0, 2))
  assert.deepEqual(two.featuresBySeed, row.featuresBySeed.slice(0, 2))
  // the default (non-mixed) rows are unchanged: no schema marker
  assert.equal(pairRow({ teamSeed: 920000, gym, seeds: 1 }).schema, undefined)
})

test('a first turn planned before the opening effects land (sun lowers a speed tier) is replanned instead of crashing the battle', async () => {
  const { playEncounter } = await import('../../src/pages/BattlePage/advisor/simulate.mjs')
  const { randomSpec, buildRealTeam } = await import('./random-team.mjs')
  const { isHeldTeam } = await import('./advisor-v2-dataset.mjs')
  const teamSeed = 960014
  const gym = GYMS.find((g) => g.id === 'kalos-ramos')
  const spec = randomSpec(teamSeed)
  const playerTeam = buildRealTeam({ ids: spec.ids, level: spec.level, jitter: spec.jit, heldSeed: isHeldTeam(teamSeed) ? teamSeed : null })
  // Drought on our side plus Chlorophyll on theirs: the 2-cell path Auto picked before the opening is illegal after it.
  const result = playEncounter({
    pick: { kind: 'gym', id: gym.id },
    playerTeam,
    playerLevel: spec.level,
    seed: mixedSeed(teamSeed, gym.id, 7),
    mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
  })
  assert.ok([0, 1, 'draw', 'timeout'].includes(result.winner))
})
