import test from 'node:test'
import assert from 'node:assert/strict'
import { battleBlockReason, canBattle, combatantFromBuild, computeStats } from './teamAdapter.mjs'

test('stats follow the official formula', () => {
  assert.deepEqual(computeStats([35, 55, 40, 50, 50, 90], 50, { iv: 31, ev: 0 }), [110, 75, 60, 70, 70, 110])
  // 252 EV adds 63 to the pre-level sum, a +10% nature multiplies the final stat
  const hp = computeStats([35, 55, 40, 50, 50, 90], 50, { iv: 31, ev: 252 })[0]
  assert.equal(hp, Math.floor(((70 + 31 + 63) * 50) / 100) + 60)
  const atk = computeStats([35, 55, 40, 50, 50, 90], 50, { iv: 31, ev: 0, nature: { atk: 1.1 } })[1]
  assert.equal(atk, Math.floor(75 * 1.1))
})
test('a team needs at least one Pokémon to battle', () => {
  assert.equal(canBattle([]), false)
  assert.equal(canBattle([null, null]), false)
  assert.equal(canBattle([null, 'abc']), true)
  assert.match(battleBlockReason([]), /đội/i)
  assert.equal(battleBlockReason(['abc']), null)
})
test('a build from the database becomes a combatant', () => {
  const c = combatantFromBuild(
    { level: 42, stats: [110, 75, 60, 70, 70, 110], ability: { name: 'static' }, moves: ['thunderbolt', 'tackle', 'not-a-move', 'swords-dance'], nickname: 'Sparky' },
    25,
    { uid: 'p1', side: 0 }
  )
  assert.equal(c.uid, 'p1')
  assert.equal(c.level, 42)
  assert.deepEqual(c.types, ['electric'])
  assert.deepEqual(c.stats, { hp: 110, atk: 75, def: 60, spa: 70, spd: 70, spe: 110 })
  assert.equal(c.hp, 110)
  assert.equal(c.ability, 'static')
  assert.deepEqual(c.moves.map((m) => m.id), ['thunderbolt', 'tackle', 'swords-dance'])
  assert.ok(c.moves.every((m) => m.energyCost >= 5 && m.energyCost <= 40))
  assert.equal(c.name, 'Sparky')
})
test('moves given as objects and unsupported moves are handled', () => {
  const c = combatantFromBuild({ level: 30, stats: [90, 50, 50, 50, 50, 50], moves: [{ move: 'tackle' }, { id: 'counter' }] }, 19, { uid: 'p2', side: 1 })
  assert.deepEqual(c.moves.map((m) => m.id), ['tackle'])
  assert.equal(c.ability, null)
})
