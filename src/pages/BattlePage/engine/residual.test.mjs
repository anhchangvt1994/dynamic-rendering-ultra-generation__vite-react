import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, findCombatant, makeCombatant } from './state.mjs'
import { endOfTurn } from './residual.mjs'

const STATS = { hp: 160, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }
const duel = (a = {}, b = {}) =>
  createBattle({
    seed: 1,
    mode: '1v1',
    sides: [
      { name: 'A', team: [makeCombatant({ uid: 'a', side: 0, species: 1, stats: STATS, ...a })] },
      { name: 'B', team: [makeCombatant({ uid: 'b', side: 1, species: 1, stats: STATS, ...b })] },
    ],
    terrain: 'grass',
  })
const A = (s) => findCombatant(s, 'a')
const B = (s) => findCombatant(s, 'b')
const turn = (s) => { const ev = []; endOfTurn(s, ev); return ev }

test('burn 1/16, poison 1/8', () => {
  const s = duel({ status: 'brn' }, { status: 'psn' })
  turn(s)
  assert.equal(A(s).hp, 150)
  assert.equal(B(s).hp, 140)
})
test('toxic grows 1/16 each turn', () => {
  const s = duel({ status: 'tox', statusTurns: 1 })
  turn(s)
  assert.equal(A(s).hp, 150)
  turn(s)
  assert.equal(A(s).hp, 130)
  turn(s)
  assert.equal(A(s).hp, 100)
})
test('Leech Seed drains 1/8 and heals the seeder', () => {
  const s = duel({ hp: 100 }, { volatile: { leechSeed: 'a' } })
  turn(s)
  assert.equal(B(s).hp, 140)
  assert.equal(A(s).hp, 120)
})
test('Leftovers heal 1/16; Black Sludge heals Poison types and hurts others', () => {
  const s = duel({ hp: 100, item: 'leftovers' })
  turn(s)
  assert.equal(A(s).hp, 110)
  const t = duel({ item: 'blacksludge', types: ['poison'], hp: 100 }, { item: 'blacksludge', hp: 100 })
  turn(t)
  assert.equal(A(t).hp, 110)
  assert.equal(B(t).hp, 80)
})
test('a trap hurts 1/8 for five or six turns', () => {
  const s = duel({}, { volatile: { trap: 5 } })
  for (let i = 0; i < 5; i++) turn(s)
  assert.equal(B(s).hp, 160 - 5 * 20)
  turn(s)
  assert.equal(B(s).hp, 160 - 5 * 20)
})
test('events follow the residual order: weather, terrain heal, items, leech, poison, burn', () => {
  const s = duel({ status: 'brn', item: 'leftovers', hp: 100, volatile: { leechSeed: 'b' } })
  s.field.weather = 'sand'
  s.field.weatherTurns = 5
  s.field.terrain = 'grassy'
  s.field.terrainTurns = 5
  const kinds = turn(s).filter((e) => e.uid === 'a' && (e.t === 'damage' || e.t === 'heal')).map((e) => e.cause)
  assert.deepEqual(kinds, ['sand', 'grassy', 'leftovers', 'leechseed', 'burn'])
})
test('a fainted Pokémon is not touched by later residuals', () => {
  const s = duel({ status: 'psn', hp: 1 }, { status: 'brn' })
  const ev = turn(s)
  assert.equal(A(s).fainted, true)
  assert.equal(ev.filter((e) => e.t === 'faint' && e.uid === 'a').length, 1)
})
