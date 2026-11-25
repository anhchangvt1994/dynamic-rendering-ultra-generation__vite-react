import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { A, B, dealt, duel, has } from './testkit.mjs'
import { stepMut } from './turn.mjs'
import { findCombatant } from './state.mjs'
import { behindInLane, pierceFactor } from './pierce.mjs'

const open = (s) => { s.started = true; return s }
// b stands at the net in lane 1, b2 right behind it
const lined = (o = {}) => {
  const s = open(duel({ mode: '2v2', extraA: [{}], extraB: [{}], ...o }))
  const b2 = findCombatant(s, 'b2')
  A(s).pos = { lane: 1, col: 0 }
  findCombatant(s, 'a2').pos = { lane: 0, col: 0 }
  B(s).pos = { lane: 1, col: 0 }
  b2.pos = { lane: 1, col: 1 }
  return { s, b2 }
}

test('pierce factor follows (A/D − 1) × 0.5, capped at 0.5', () => {
  const { s } = lined({ a: { stats: { atk: 300 } }, b: { stats: { def: 300 } } })
  assert.equal(pierceFactor(s, A(s), MOVES['tackle'], B(s), false), 0)
  A(s).stats.atk = 450
  assert.equal(pierceFactor(s, A(s), MOVES['tackle'], B(s), false), 0.25)
  A(s).stats.atk = 600
  B(s).stats.def = 200
  assert.equal(pierceFactor(s, A(s), MOVES['tackle'], B(s), false), 0.5)
})
test("a special move compares special attack with the front's special defence", () => {
  const { s } = lined({ a: { stats: { spa: 450, atk: 50 } }, b: { stats: { spd: 300, def: 999 } } })
  assert.equal(pierceFactor(s, A(s), MOVES['water-gun'], B(s), false), 0.25)
})
test("a crit ignores the front's defensive boosts and multiplies the factor by 1.5", () => {
  const { s } = lined({ a: { stats: { atk: 450 } }, b: { stats: { def: 300 } } })
  B(s).boosts.def = 2
  assert.equal(pierceFactor(s, A(s), MOVES['tackle'], B(s), false), 0)
  assert.equal(pierceFactor(s, A(s), MOVES['tackle'], B(s), true), 0.375)
})
test('behindInLane lists the front’s allies further back in the same lane', () => {
  const { s, b2 } = lined()
  assert.deepEqual(behindInLane(s, B(s)).map((c) => c.uid), [b2.uid])
  b2.pos = { lane: 2, col: 1 }
  assert.deepEqual(behindInLane(s, B(s)), [])
})
test('the Pokémon behind in the lane takes a pierce share; the front takes the full hit', () => {
  const { s, b2 } = lined({ a: { stats: { spa: 400, spe: 300 } }, b: { stats: { spd: 100 } } })
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'water-gun', target: 'b' } }, { uid: 'a2' }, { uid: 'b' }, { uid: 'b2' }])
  assert.ok(dealt(ev, 'b') > 0)
  const share = ev.find((e) => e.t === 'damage' && e.uid === b2.uid)
  assert.ok(share && share.reason === 'pierce' && share.shield === 'b' && share.amount > 0)
  assert.ok(share.amount < dealt(ev, 'b'))
})
test("a sturdy front stops the shot: nothing reaches the one behind", () => {
  const { s, b2 } = lined({ a: { stats: { spa: 100, spe: 300 } }, b: { stats: { spd: 300 } } })
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'water-gun', target: 'b' } }, { uid: 'a2' }, { uid: 'b' }, { uid: 'b2' }])
  assert.ok(!ev.some((e) => e.t === 'damage' && e.uid === b2.uid))
})
test("when the front faints from the hit the back still takes the share computed from the front's defence", () => {
  const { s, b2 } = lined({ a: { stats: { spa: 400, spe: 300 } }, b: { stats: { spd: 100 } } })
  B(s).hp = 1
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'water-gun', target: 'b' } }, { uid: 'a2' }, { uid: 'b' }, { uid: 'b2' }])
  assert.ok(B(s).fainted)
  assert.ok(ev.some((e) => e.t === 'damage' && e.uid === b2.uid && e.reason === 'pierce' && e.amount > 0))
})
test('melee reach uses the start-of-turn cells: a faster target that steps away is still hit', () => {
  const s = open(duel({ a: { stats: { spe: 300 } }, b: { stats: { spe: 50 } } }))
  A(s).pos = { lane: 1, col: 0 }
  B(s).pos = { lane: 1, col: 0 }
  const ev = stepMut(s, [{ uid: 'a', move: ['down', 'down'] }, { uid: 'b', use: { move: 'tackle', target: 'a' } }])
  assert.deepEqual(A(s).pos, { lane: 1, col: 2 })
  assert.ok(dealt(ev, 'a') > 0)
})
test('melee out of reach at the start of the turn fails without spending energy', () => {
  const s = open(duel())
  A(s).pos = { lane: 1, col: 2 }
  B(s).pos = { lane: 1, col: 2 }
  B(s).energy = 60
  const ev = stepMut(s, [{ uid: 'a' }, { uid: 'b', use: { move: 'tackle', target: 'a' } }])
  assert.ok(has(ev, 'miss', { uid: 'b', reason: 'outOfReach' }))
  assert.equal(B(s).energy, 80)
})
test('an emptied aimed lane misses as dodged and nobody takes pierce damage', () => {
  const { s, b2 } = lined({ a: { stats: { spa: 600, spe: 10 } }, b: { stats: { spe: 300, spd: 50 } } })
  b2.pos = { lane: 2, col: 1 }
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'water-gun', target: 'b' } }, { uid: 'a2' }, { uid: 'b', move: 'left' }, { uid: 'b2' }])
  const grazed = ev.find((e) => e.t === 'damage' && e.uid === 'b')
  assert.ok(has(ev, 'miss', { uid: 'a', reason: 'dodged' }) || grazed?.grazed === true)
  assert.ok(!ev.some((e) => e.t === 'damage' && e.reason === 'pierce'))
})
