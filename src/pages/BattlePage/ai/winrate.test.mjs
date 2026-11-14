import test from 'node:test'
import assert from 'node:assert/strict'
import { estimateWinrate } from './winrate.mjs'
import { battle, team } from './aikit.mjs'

test('a huge gap is a near-certain win', () => {
  const s = battle({ a: team([150], 70, 0, 1), b: team([19], 5, 1, 2) })
  const w = estimateWinrate(s, { games: 60, seed: 1 })
  assert.ok(w.p0 >= 0.98, JSON.stringify(w))
})
test('mirror teams are close to even', () => {
  const s = battle({ a: team([6, 9, 3], 50, 0, 1), b: team([6, 9, 3], 50, 1, 1) })
  const w = estimateWinrate(s, { games: 200, seed: 2 })
  assert.ok(Math.abs(w.p0 - w.p1) < 0.2, JSON.stringify(w))
  assert.ok(Math.abs(w.p0 + w.p1 + w.draws - 1) < 1e-9)
})
test('the state it was given is left untouched', () => {
  const s = battle({ a: team([25], 30, 0, 1), b: team([4], 30, 1, 2) })
  const before = JSON.stringify(s)
  estimateWinrate(s, { games: 10, seed: 3 })
  assert.equal(JSON.stringify(s), before)
})
test('same seed, same estimate', () => {
  const s = battle({ a: team([25], 30, 0, 1), b: team([4], 30, 1, 2) })
  assert.deepEqual(estimateWinrate(s, { games: 30, seed: 5 }), estimateWinrate(s, { games: 30, seed: 5 }))
})
