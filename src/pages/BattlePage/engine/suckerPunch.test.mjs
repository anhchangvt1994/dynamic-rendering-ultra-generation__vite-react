import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { stepMut } from './turn.mjs'
import { duel, mv, has } from './testkit.mjs'

const fighters = (foeMove, foeSpeed = 1) =>
  duel({
    a: { stats: { spe: 1 }, moves: [mv('sucker-punch'), mv('tackle')] },
    b: { stats: { spe: foeSpeed }, moves: [mv(foeMove), mv('tackle')] },
  })
const turn = (s, foeMove) => stepMut(s, [
  { uid: 'a', move: 'stay', use: { move: 'sucker-punch', target: 'b' } },
  { uid: 'b', move: 'stay', use: foeMove === 'swords-dance' ? { move: foeMove } : { move: foeMove, target: 'a' } },
])

test('Sucker Punch is a playable move: dark, +1 priority, not flagged unsupported', () => {
  assert.equal(MOVES['sucker-punch'].priority, 1)
  assert.ok(!MOVES['sucker-punch'].unsupported)
})

test('Sucker Punch strikes first when the foe is about to attack, even if slower', () => {
  const s = fighters('tackle')
  const ev = turn(s, 'tackle')
  const moves = ev.filter((e) => e.t === 'move').map((e) => e.move)
  assert.deepEqual(moves, ['sucker-punch', 'tackle'])
  assert.ok(ev.some((e) => e.t === 'damage' && e.uid === 'b' && !e.cause))
})

test('Sucker Punch fails against a foe that chose a status move', () => {
  const s = fighters('swords-dance')
  const ev = turn(s, 'swords-dance')
  assert.ok(has(ev, 'fail', { uid: 'a', reason: 'suckerPunch' }))
  assert.ok(!ev.some((e) => e.t === 'damage' && e.uid === 'b' && !e.cause))
})

test('Sucker Punch fails when the foe has already moved this turn', () => {
  // quick-attack shares the +1 bracket and the foe is much faster, so it acts first
  const s = fighters('quick-attack', 150)
  const ev = turn(s, 'quick-attack')
  assert.deepEqual(ev.filter((e) => e.t === 'move').map((e) => e.uid), ['b'])
  assert.ok(has(ev, 'fail', { uid: 'a', reason: 'suckerPunch' }))
})
