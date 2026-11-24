import { isFinalForm } from './data/final-forms.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../MapPage/data/gyms.mjs'
import { SPECIES } from './data/battle-data.mjs'
import { makeCombatant } from './engine/state.mjs'
import { buildEncounter } from './encounter.mjs'

const mine = (n, extra = {}) => Array.from({ length: n }, (_, i) => makeCombatant({ uid: `p${i + 1}`, side: 0, species: 25, level: 30, types: ['electric'], stats: { hp: 100 }, moves: [{ id: 'tackle', energyCost: 8 }], ...extra }))
const ctx = {
  gyms: GYMS,
  npcs: [{ id: 'npc-1', name: 'An', cls: 'fisher', regionId: 'kanto' }, { id: 'npc-2', name: 'Bảo', cls: 'hiker', regionId: 'kanto' }],
  zoneKind: 'grass',
  regionId: 'kanto',
}
const enc = (pick, team, seed = 1) => buildEncounter({ pick, playerTeam: team, playerLevel: 30, seed, mapContext: ctx })

test('an empty team is blocked with a Vietnamese reason', () => {
  const e = enc({ kind: 'gym', id: 'kanto-brock' }, [])
  assert.match(e.blocked, /Đội hình/)
})
test('a wild Pokémon: 1v1 normally, 1v1 plus a note against a legendary with a lone Pokémon, 2v1 with two', () => {
  const wild = enc({ kind: 'pokemon', id: '19' }, mine(1))
  assert.equal(wild.mode, '1v1')
  assert.equal(wild.sides[1].team.length, 1)
  assert.equal(wild.note, null)
  assert.ok(Math.abs(wild.sides[1].team[0].level - 30) <= 3)
  const lone = enc({ kind: 'pokemon', id: '150' }, mine(1))
  assert.equal(lone.mode, '1v1')
  assert.match(lone.note, /2 chọi 1/)
  const duo = enc({ kind: 'pokemon', id: '150' }, mine(3))
  assert.equal(duo.mode, '2v1')
  assert.ok(duo.sides[1].team.every((c) => c.legendary))
  assert.equal(duo.sides[0].team.length, 3, 'the whole team comes, two take the field')
  assert.equal(SPECIES[150].legendary, true)
})
test('a Kanto gym fields four final forms on an arena of its type', () => {
  const e = enc({ kind: 'gym', id: 'kanto-brock' }, mine(1))
  assert.equal(e.sides[1].team.length, 4)
  assert.ok(e.sides[1].team.every((c) => isFinalForm(c.species)))
  assert.equal(e.arena, 'cave')
  assert.equal(e.sides[1].name, 'Brock')
  assert.equal(enc({ kind: 'gym', id: 'kanto-misty' }, mine(1)).arena, 'water')
  assert.equal(enc({ kind: 'gym', id: 'kanto-blaine' }, mine(1)).arena, 'volcano')
  assert.deepEqual(enc({ kind: 'gym', id: 'kanto-blaine' }, mine(1)).field, { weather: 'sun' })
})
test('an NPC brings as many Pokémon as you do (up to three) and prefers its class types', () => {
  const one = enc({ kind: 'npc', id: 'npc-1' }, mine(1))
  assert.equal(one.mode, '1v1')
  assert.equal(one.sides[1].team.length, 1)
  const four = enc({ kind: 'npc', id: 'npc-1' }, mine(4))
  assert.equal(four.mode, '2v2')
  assert.equal(four.sides[1].team.length, 3)
  assert.ok(four.sides[1].team.every((c) => c.types.some((t) => t === 'water')), 'a fisher fields water Pokémon')
  assert.equal(four.arena, 'water')
  assert.equal(four.sides[1].name, 'An')
})
test('the same seed gives the same opponents; another seed does not', () => {
  const key = (e) => JSON.stringify(e.sides[1].team.map((c) => [c.species, c.level, c.moves.map((m) => m.id)]))
  assert.equal(key(enc({ kind: 'npc', id: 'npc-2' }, mine(2), 5)), key(enc({ kind: 'npc', id: 'npc-2' }, mine(2), 5)))
  assert.notEqual(key(enc({ kind: 'npc', id: 'npc-2' }, mine(2), 5)), key(enc({ kind: 'npc', id: 'npc-2' }, mine(2), 6)))
})
test('opponent uids never clash with the player and the player is always side 0', () => {
  const e = enc({ kind: 'npc', id: 'npc-1' }, mine(2))
  const uids = [...e.sides[0].team, ...e.sides[1].team].map((c) => c.uid)
  assert.equal(new Set(uids).size, uids.length)
  assert.ok(e.sides[0].team.every((c) => c.side === 0) && e.sides[1].team.every((c) => c.side === 1))
})
test('an unknown pick is blocked', () => {
  assert.match(enc({ kind: 'npc', id: 'nope' }, mine(1)).blocked, /Không tìm thấy/)
})
