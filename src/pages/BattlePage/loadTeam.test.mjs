import test from 'node:test'
import assert from 'node:assert/strict'
import { averageLevel, membersToCombatants } from './loadTeam.mjs'

const build = (level, moves = ['thunderbolt', 'tackle']) => ({ level, stats: [100, 60, 50, 70, 50, 90], ability: { name: 'static' }, moves })
const people = new Map([['u1', { speciesId: 25, nickname: 'Sparky' }], ['u2', { speciesId: 6 }], ['u3', { speciesId: 9 }]])
const builds = new Map([['u1', build(30)], ['u2', build(34)], ['u3', build(40)]])

test('an empty team gives no combatants', () => {
  assert.deepEqual(membersToCombatants([], people, builds), [])
  assert.deepEqual(membersToCombatants([null, null], people, builds), [])
})
test('holes between Pokémon are skipped and the order is kept', () => {
  const team = membersToCombatants(['u1', null, 'u3'], people, builds)
  assert.deepEqual(team.map((c) => c.uid), ['u1', 'u3'])
  assert.ok(team.every((c) => c.side === 0))
  assert.equal(team[0].name, 'Sparky')
  assert.deepEqual(team[0].types, ['electric'])
})
test('moves the engine does not know are dropped; a missing ability becomes null', () => {
  const b = new Map([['u1', { level: 20, stats: [90, 50, 50, 50, 50, 50], moves: ['not-a-move', 'tackle'] }]])
  const [c] = membersToCombatants(['u1'], people, b)
  assert.deepEqual(c.moves.map((m) => m.id), ['tackle'])
  assert.equal(c.ability, null)
})
test('a Pokémon without a build or an individual record is left out, never a crash', () => {
  const team = membersToCombatants(['u1', 'ghost', 'u2'], people, new Map([['u1', build(30)]]))
  assert.deepEqual(team.map((c) => c.uid), ['u1'])
})
test('at most six, and the average level rounds', () => {
  const ids = ['u1', 'u2', 'u3', 'u1', 'u2', 'u3', 'u1']
  assert.equal(membersToCombatants(ids, people, builds).length, 6)
  assert.equal(averageLevel(membersToCombatants(['u1', 'u2'], people, builds)), 32)
  assert.equal(averageLevel([]), 5)
})
