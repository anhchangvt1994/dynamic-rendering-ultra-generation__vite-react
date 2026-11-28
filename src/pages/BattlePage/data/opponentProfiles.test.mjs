import test from 'node:test'
import assert from 'node:assert/strict'
import { CLASSES } from '../../MapPage/npc.mjs'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { buildEncounter } from '../encounter.mjs'
import { makeCombatant } from '../engine/state.mjs'
import { MOVES } from './battle-data.mjs'
import { learnsetFor } from './canonicalLearnsets.mjs'
import { CLASS_PROFILES, LEADER_SIGNATURES, opponentProfile } from './opponentProfiles.mjs'

const playerMon = (uid = 'p1', species = 6, level = 45) => makeCombatant({
  uid, side: 0, species, level, types: ['fire', 'flying'],
  stats: { hp: 200, atk: 120, def: 100, spa: 140, spd: 110, spe: 130 },
  moves: [{ id: 'flamethrower', energyCost: 10 }, { id: 'air-slash', energyCost: 10 }],
})

test('every one of the 34 NPC classes has an explicit themed profile with valid roles', () => {
  const validRoles = new Set(['tank', 'support', 'brawler', 'ranged', 'disruptor'])
  for (const cls of CLASSES) {
    const p = CLASS_PROFILES[cls.id]
    assert.ok(p, `missing class profile for ${cls.id}`)
    assert.ok(Array.isArray(p.types) && p.types.length > 0, `${cls.id} must have types`)
    assert.ok(Array.isArray(p.roles) && p.roles.length >= 2, `${cls.id} must have complementary roles`)
    for (const r of p.roles) assert.ok(validRoles.has(r), `invalid role ${r} in ${cls.id}`)
  }
  assert.equal(Object.keys(CLASS_PROFILES).length, 34)
})

test('all generated NPC and leader moves come from each species canonical learnset', () => {
  const mapContext = {
    gyms: GYMS,
    npcs: CLASSES.map((c, i) => ({ id: `kanto-npc-${i + 1}`, cls: c.id, name: `Test ${c.id}`, regionId: 'kanto' })),
    zoneKind: 'grass',
    regionId: 'kanto',
  }
  const team = [playerMon('p1'), playerMon('p2', 9)]
  for (const npc of mapContext.npcs) {
    const enc = buildEncounter({ pick: { kind: 'npc', id: npc.id, rosterSeed: 20261128 }, playerTeam: team, playerLevel: 45, seed: 99, mapContext })
    for (const c of enc.sides[1].team) {
      const legal = new Set(learnsetFor(c.species))
      assert.ok(legal.size > 0, `species ${c.species} has learnset`)
      for (const m of c.moves) {
        assert.ok(legal.has(m.id), `NPC ${npc.id} #${c.species} learned illegal move ${m.id}`)
        assert.ok(MOVES[m.id] && !MOVES[m.id].unsupported)
      }
    }
  }
  for (const gym of GYMS.slice(0, 20)) {
    const enc = buildEncounter({ pick: { kind: 'gym', id: gym.id, rosterSeed: 20261128 }, playerTeam: team, playerLevel: 50, seed: 99, mapContext })
    for (const c of enc.sides[1].team) {
      const legal = new Set(learnsetFor(c.species))
      for (const m of c.moves) assert.ok(legal.has(m.id), `Leader ${gym.id} #${c.species} illegal move ${m.id}`)
    }
  }
})

test('ticket rosterSeed pins the daily team across battle seeds while distinct days rotate species/moves', () => {
  const mapContext = {
    gyms: GYMS,
    npcs: [{ id: 'kanto-npc-2', cls: 'fisher', name: 'Ngư phủ', regionId: 'kanto' }],
    zoneKind: 'sea',
    regionId: 'kanto',
  }
  const team = [playerMon('p1'), playerMon('p2', 25)]
  const day1a = buildEncounter({ pick: { kind: 'npc', id: 'kanto-npc-2', rosterSeed: 1001, rosterDay: '2026-11-28' }, playerTeam: team, playerLevel: 40, seed: 11, mapContext })
  const day1b = buildEncounter({ pick: { kind: 'npc', id: 'kanto-npc-2', rosterSeed: 1001, rosterDay: '2026-11-28' }, playerTeam: team, playerLevel: 40, seed: 222, mapContext })
  const day2 = buildEncounter({ pick: { kind: 'npc', id: 'kanto-npc-2', rosterSeed: 2002, rosterDay: '2026-11-29' }, playerTeam: team, playerLevel: 40, seed: 11, mapContext })
  assert.deepEqual(day1a.sides[1].team.map((c) => [c.species, c.moves]), day1b.sides[1].team.map((c) => [c.species, c.moves]), 'same ticket rosterSeed keeps identical roster across reloads/seeds')
  assert.notDeepEqual(day1a.sides[1].team.map((c) => c.species), day2.sides[1].team.map((c) => c.species), 'different UTC day rotates species')
  assert.ok(day1a.enemyRoles && Object.keys(day1a.enemyRoles).length === 2)
  assert.ok(opponentProfile('gym', 'kanto-brock') && LEADER_SIGNATURES['kanto-brock'])
})
