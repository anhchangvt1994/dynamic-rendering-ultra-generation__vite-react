import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, makeCombatant, activeOf } from './state.mjs'
import { createRng, nextFloat, nextInt, chance, shuffle } from './rng.mjs'

const mk = (uid, side, extra = {}) => makeCombatant({ uid, side, species: 25, ...extra })
const sides = (a, b) => [{ name: 'A', team: a }, { name: 'B', team: b }]

test('1v1 puts one Pokémon per side on the middle lane, column 0 unless told otherwise', () => {
  const s = createBattle({ seed: 1, mode: '1v1', sides: sides([mk('a1', 0), mk('a2', 0)], [mk('b1', 1)]), terrain: 'grass' })
  assert.equal(activeOf(s, 0).length, 1)
  assert.equal(activeOf(s, 1).length, 1)
  assert.deepEqual(activeOf(s, 0)[0].pos, { lane: 1, col: 0 })
  assert.equal(activeOf(s, 0)[0].uid, 'a1')
})
test('2v2 uses lanes 0 and 2', () => {
  const s = createBattle({ seed: 1, mode: '2v2', sides: sides([mk('a1', 0), mk('a2', 0)], [mk('b1', 1), mk('b2', 1)]), terrain: 'grass' })
  assert.deepEqual(activeOf(s, 0).map((c) => c.pos.lane), [0, 2])
  assert.deepEqual(activeOf(s, 1).map((c) => c.pos.lane), [0, 2])
})
test('2v1: the lone side must be all legendary', () => {
  const duo = [mk('a1', 0), mk('a2', 0)]
  const ok = createBattle({ seed: 1, mode: '2v1', sides: sides(duo, [mk('b1', 1, { legendary: true })]), terrain: 'cave' })
  assert.equal(activeOf(ok, 0).length, 2)
  assert.equal(activeOf(ok, 1).length, 1)
  assert.throws(() => createBattle({ seed: 1, mode: '2v1', sides: sides(duo, [mk('b1', 1)]), terrain: 'cave' }), /mode_invalid/)
})
test('a side with no Pokémon is invalid', () => {
  assert.throws(() => createBattle({ seed: 1, mode: '1v1', sides: sides([], [mk('b1', 1)]), terrain: 'grass' }), /mode_invalid/)
})
test('state survives JSON and the rng continues identically', () => {
  const s = createBattle({ seed: 7, mode: '1v1', sides: sides([mk('a1', 0)], [mk('b1', 1)]), terrain: 'grass' })
  const copy = JSON.parse(JSON.stringify(s))
  assert.deepEqual(copy, s)
  assert.equal(nextFloat(copy.rng), nextFloat(s.rng))
})
test('rng helpers', () => {
  const a = createRng(5)
  const b = createRng(5)
  assert.equal(nextFloat(a), nextFloat(b))
  for (let i = 0; i < 200; i++) {
    const n = nextInt(a, 4)
    assert.ok(n >= 0 && n < 4)
  }
  let hits = 0
  for (let i = 0; i < 4000; i++) if (chance(a, 1, 4)) hits++
  assert.ok(hits > 850 && hits < 1150, `hits ${hits}`)
  assert.deepEqual(shuffle(createRng(3), [1, 2, 3, 4, 5]).sort(), [1, 2, 3, 4, 5])
  assert.deepEqual(shuffle(createRng(3), [1, 2, 3, 4, 5]), shuffle(createRng(3), [1, 2, 3, 4, 5]))
})

test('startCol opens both sides on that column, in both 1v1 and 2v2', () => {
  const one = createBattle({ seed: 1, mode: '1v1', sides: sides([mk('a1', 0)], [mk('b1', 1)]), terrain: 'grass', startCol: 1 })
  assert.deepEqual(activeOf(one, 0)[0].pos, { lane: 1, col: 1 })
  assert.deepEqual(activeOf(one, 1)[0].pos, { lane: 1, col: 1 })
  const two = createBattle({ seed: 1, mode: '2v2', sides: sides([mk('a1', 0), mk('a2', 0)], [mk('b1', 1), mk('b2', 1)]), terrain: 'grass', startCol: 1 })
  assert.deepEqual(activeOf(two, 0).map((c) => c.pos), [{ lane: 0, col: 1 }, { lane: 2, col: 1 }])
  assert.deepEqual(activeOf(two, 1).map((c) => c.pos), [{ lane: 0, col: 1 }, { lane: 2, col: 1 }])
})
