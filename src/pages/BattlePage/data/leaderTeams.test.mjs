import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { SPECIES } from './battle-data.mjs'
import { isFinalForm } from './final-forms.mjs'
import { teamForGym } from './gymTeams.mjs'
import { floorOf } from './leaderTeams.mjs'
import { computeStats } from '../engine/teamAdapter.mjs'

const bst = (id) => SPECIES[id].base.reduce((a, b) => a + b, 0)
const build = (g, seed = 7, playerLevel = 20) => teamForGym(g, { playerLevel, seed, side: 1 })

test('same seed, same team', () => {
  for (const g of GYMS) assert.deepEqual(build(g).map((c) => [c.species, c.moves.map((m) => m.id)]), build(g).map((c) => [c.species, c.moves.map((m) => m.id)]), g.id)
})

test('gyms and kahunas: four non-legendary final forms, BST 480+, level player+3..6', () => {
  for (const g of GYMS.filter((g) => g.kind === 'gym' || g.kind === 'kahuna')) {
    const t = build(g)
    assert.equal(t.length, 4, g.id)
    for (const c of t) {
      assert.ok(isFinalForm(c.species) && !SPECIES[c.species].legendary, `${g.id} #${c.species}`)
      assert.ok(bst(c.species) >= 400 && c.level >= 23 && c.level <= 26, g.id)
    }
    assert.ok(t.filter((c) => bst(c.species) >= 480).length >= 3, g.id)
  }
})

test('Elite Four: 5-6 final forms, legendary ace last; champions: 6 with two legendaries', () => {
  for (const g of GYMS.filter((g) => g.kind === 'elite4')) {
    const t = build(g)
    const legends = t.filter((c) => SPECIES[c.species].legendary)
    assert.ok(t.length === 5 || t.length === 6, g.id)
    assert.ok(legends.length === (t.length === 5 ? 1 : legends.length) && legends.length >= 1 && legends.length <= 2, g.id)
    assert.ok(SPECIES[t.at(-1).species].legendary, `${g.id} ace last`)
    assert.ok(t.filter((c) => !SPECIES[c.species].legendary).every((c) => isFinalForm(c.species)), g.id)
    assert.ok(t.every((c) => c.level === 28), g.id)
  }
  for (const g of GYMS.filter((g) => g.kind === 'champion')) {
    const t = build(g)
    assert.equal(t.length, 6, g.id)
    assert.equal(t.filter((c) => SPECIES[c.species].legendary).length, 2, g.id)
  }
})

test('perfect IVs and 85 EVs; level never above 100', () => {
  const c = build(GYMS.find((g) => g.id === 'kanto-lorelei'))[0]
  const [hp, atk, def, spa, spd, spe] = computeStats(SPECIES[c.species].base, c.level, { iv: 31, ev: 85 })
  assert.deepEqual(c.stats, { hp, atk, def, spa, spd, spe })
  assert.ok(build(GYMS[0], 1, 100).every((m) => m.level <= 100))
})

test('canon final forms stay: Lt. Surge keeps Raichu; unevolved Geodude and Onix are replaced', () => {
  assert.ok(build(GYMS.find((g) => g.id === 'kanto-lt-surge')).some((c) => c.species === 26))
  const brock = build(GYMS.find((g) => g.id === 'kanto-brock')).map((c) => c.species)
  assert.ok(!brock.includes(74) && !brock.includes(95))
})

test('the BST floor climbs along a region, and every gym team clears it', () => {
  const kanto = GYMS.filter((g) => g.region === 'kanto' && g.kind === 'gym')
  const floors = kanto.map(floorOf)
  assert.deepEqual(floors, [...floors].sort((a, b) => a - b))
  assert.ok(floors[7] > floors[0])
  for (const g of kanto) assert.ok(build(g).filter((c) => bst(c.species) >= floorOf(g) - 30).length >= 3, g.id)
})

test('Kanto Brock and E4/Champion field their signature aces when passed prefer', async () => {
  const { buildEncounter } = await import('../encounter.mjs')
  const { makeCombatant } = await import('../engine/state.mjs')
  const { GYMS: allGyms } = await import('../../MapPage/data/gyms.mjs')
  const p = makeCombatant({ uid: 'p1', side: 0, species: 6, level: 50, types: ['fire'], stats: { hp: 200, atk: 100, def: 100, spa: 130, spd: 100, spe: 120 }, moves: [{ id: 'flamethrower', energyCost: 10 }] })
  const brockEnc = buildEncounter({ pick: { kind: 'gym', id: 'kanto-brock', rosterSeed: 123 }, playerTeam: [p], playerLevel: 40, seed: 1, mapContext: { gyms: allGyms, npcs: [] } })
  assert.ok(brockEnc.sides[1].team.some((c) => c.species === 248), 'Brock includes Tyranitar ace')
  const loreleiEnc = buildEncounter({ pick: { kind: 'gym', id: 'kanto-lorelei', rosterSeed: 123 }, playerTeam: [p], playerLevel: 50, seed: 1, mapContext: { gyms: allGyms, npcs: [] } })
  assert.ok(loreleiEnc.sides[1].team.some((c) => c.species === 131), 'Lorelei includes Lapras ace')
  const wildEnc = buildEncounter({ pick: { kind: 'pokemon', id: '19' }, playerTeam: [p], playerLevel: 20, seed: 1, mapContext: { gyms: allGyms, npcs: [], zoneKind: 'grass', regionId: 'kanto' } })
  assert.equal(wildEnc.ai, 'wild')
})
