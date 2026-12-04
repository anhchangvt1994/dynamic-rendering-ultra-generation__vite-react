import test from 'node:test'
import { IDLE_LIMIT } from './constants.mjs'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { A, B, duel, has, mv, playOut, scripted } from './testkit.mjs'
import { legalCommands, result, stepMut } from './turn.mjs'
import { step } from './index.mjs'
import { findCombatant } from './state.mjs'

const stay = (uid, use) => ({ uid, move: 'stay', use })
const tackle = (target) => ({ move: 'tackle', target })

test('a 1v1 plays to a result', () => {
  const s = duel({ a: { stats: { atk: 200 } } })
  const ev = playOut(s)
  assert.equal(s.over.winner, 0)
  assert.ok(has(ev, 'over', { winner: 0 }))
  assert.ok(ev.filter((e) => e.t === 'turn').length >= 2)
})
test('2v2: four Pokémon act, fastest first', () => {
  const s = duel({ mode: '2v2', a: { stats: { spe: 150 } }, extraA: [{ stats: { spe: 120 } }], b: { stats: { spe: 100 } }, extraB: [{ stats: { spe: 90 } }] })
  const ev = stepMut(s, [stay('a', tackle('b')), stay('a2', tackle('b2')), stay('b', tackle('a')), stay('b2', tackle('a2'))])
  const movers = ev.filter((e) => e.t === 'move').map((e) => e.uid)
  assert.deepEqual(movers, ['a', 'a2', 'b', 'b2'])
})
test('2v1: two against one legendary', () => {
  const s = duel({ mode: '2v1', extraA: [{}], b: { legendary: true, stats: { hp: 400 } } })
  const ev = stepMut(s, scripted(s))
  assert.equal(ev.filter((e) => e.t === 'move').length, 3)
})
test('a Pokémon that faints before its turn does not act; its partner still does', () => {
  const s = duel({ mode: '2v2', a: { stats: { spe: 200, atk: 999 } }, extraA: [{}], b: { hp: 1 }, extraB: [{}] })
  const ev = stepMut(s, [stay('a', tackle('b')), stay('a2', tackle('b2')), stay('b', tackle('a')), stay('b2', tackle('a2'))])
  assert.equal(findCombatant(s, 'b').fainted, true)
  assert.ok(!ev.some((e) => e.t === 'move' && e.uid === 'b'))
  assert.ok(ev.some((e) => e.t === 'move' && e.uid === 'b2'))
})
test('after a faint the next Pokémon comes in automatically when there is no choice', () => {
  const s = duel({ a: { stats: { atk: 999, spe: 200 } }, b: { hp: 1 }, extraB: [{}] })
  const ev = stepMut(s, scripted(s))
  assert.equal(s.sides[1].active[0], 'b2')
  assert.ok(has(ev, 'switchIn', { uid: 'b2' }))
  assert.equal(s.phase, 'command')
})
test('with a real choice the engine asks, and a replacement command answers', () => {
  const s = duel({ a: { stats: { atk: 999, spe: 200 } }, b: { hp: 1 }, extraB: [{}, {}] })
  const ev = stepMut(s, scripted(s))
  assert.ok(has(ev, 'needReplacement', { side: 1, count: 1 }))
  assert.equal(s.phase, 'replace')
  assert.throws(() => stepMut(s, scripted(s)), /bad_command/)
  stepMut(s, [{ replace: { side: 1, uid: 'b3' } }])
  assert.equal(s.sides[1].active[0], 'b3')
  assert.equal(s.phase, 'command')
})
test('bad commands are rejected with bad_command', () => {
  const s = duel()
  assert.throws(() => step(s, [stay('a', tackle('b'))]), /missing command for b/)
  assert.throws(() => step(s, [{ uid: 'a', move: 'up', use: tackle('b') }, stay('b', tackle('a'))]), /cannot step up/)
  assert.throws(() => step(s, [stay('a', { move: 'nope', target: 'b' }), stay('b', tackle('a'))]), /cannot use/)
  assert.throws(() => step(s, [stay('a', tackle('b')), stay('a', tackle('b')), stay('b', tackle('a'))]), /two commands/)
  const d = duel({ mode: '2v2', extraA: [{}], extraB: [{}] })
  findCombatant(d, 'a').pos = { lane: 0, col: 0 }
  findCombatant(d, 'a2').pos = { lane: 1, col: 0 }
  // an ally that stays put keeps its cell: both would end there
  assert.throws(() => step(d, [{ uid: 'a', move: 'right' }, stay('a2'), stay('b'), stay('b2')]), /share a cell/)
})
test('step leaves the input state alone', () => {
  const s = duel()
  const before = JSON.stringify(s)
  const { state, events } = step(s, scripted(s))
  assert.equal(JSON.stringify(s), before)
  assert.equal(state.turn, 1)
  assert.ok(events.length > 0)
})
test('a stalemate of support-only moves ends early in a level draw', () => {
  const s = duel({ a: { moves: [mv('swords-dance')] }, b: { moves: [mv('swords-dance')] } })
  playOut(s, 400)
  assert.deepEqual(result(s), { winner: 'draw', turns: IDLE_LIMIT, stalemate: true })
})
test('energy regenerates between turns', () => {
  const s = duel({ a: { energy: 50 } })
  stepMut(s, scripted(s))
  assert.equal(A(s).energy, 50 - 5 + 20)
})
test('a Choice item locks the moves; with no energy only Struggle remains', () => {
  const s = duel({ a: { item: 'choicescarf' } })
  stepMut(s, [stay('a', tackle('b')), stay('b', tackle('a'))])
  assert.deepEqual([...new Set(legalCommands(s, 'a').uses.map((u) => u.move))], ['tackle'])
  const t = duel({ a: { energy: 0 } })
  assert.deepEqual([...new Set(legalCommands(t, 'a').uses.map((u) => u.move))], ['struggle'])
})
test('recharge forces a skipped turn', () => {
  const s = duel({ a: { stats: { spe: 200 } } })
  stepMut(s, [stay('a', { move: 'hyper-beam', target: 'b' }), stay('b', tackle('a'))])
  assert.ok(A(s).volatile.recharge || A(s).fainted === false)
  const ev = stepMut(s, [stay('a', legalCommands(s, 'a').uses[0]), stay('b', tackle('a'))])
  assert.ok(has(ev, 'blocked', { uid: 'a', what: 'move', reason: 'recharge' }))
})
test('stepping aside before a straight shot lands makes it miss; a melee hit still lands', () => {
  // S1: only a Pokémon that acts before the shooter can step out of its way
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 50 } } })
  const ev = stepMut(s, [{ uid: 'a', move: 'left', use: tackle('b') }, stay('b', { move: 'flamethrower', target: 'a' })])
  assert.ok(has(ev, 'miss', { uid: 'b', reason: 'dodged' }))
  assert.ok(has(ev, 'move', { uid: 'b', move: 'flamethrower' }), 'the shot was still fired, and cost energy')
  const t = duel({ a: { stats: { spe: 50 } }, b: { stats: { spe: 200 } } })
  const ev2 = stepMut(t, [{ uid: 'a', move: 'left', use: tackle('b') }, stay('b', tackle('a'))])
  assert.ok(ev2.some((e) => e.t === 'damage' && e.uid === 'a'))
})
test('events stay in order and the turn is bracketed', () => {
  const s = duel()
  const ev = stepMut(s, scripted(s))
  assert.equal(ev[0].t, 'switchIn')
  assert.ok(ev.findIndex((e) => e.t === 'turn') < ev.findIndex((e) => e.t === 'move'))
  assert.equal(ev.at(-1).t, 'turnEnd')
  assert.ok(MOVES.tackle)
  assert.ok(B(s))
})

// --- S1: one action per Pokémon (gate → walk → move) ---
import { dealt } from './testkit.mjs'

test('the faster Pokémon steps out of the lane before the slower one shoots: the shot misses as dodged', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  const ev = stepMut(s, [{ uid: 'a', move: 'left' }, { uid: 'b', use: { move: 'water-gun', target: 'a' } }])
  assert.ok(has(ev, 'miss', { uid: 'b', reason: 'dodged' }))
})
test('the slower Pokémon cannot outrun a faster shooter', () => {
  const s = duel({ a: { stats: { spe: 100 } }, b: { stats: { spe: 150 } } })
  const ev = stepMut(s, [{ uid: 'a', move: 'left' }, { uid: 'b', use: { move: 'water-gun', target: 'a' } }])
  assert.ok(dealt(ev, 'a') > 0)
})
test('each Pokémon steps then uses its move before the next one acts', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  const ev = stepMut(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, { uid: 'b', move: 'left', use: { move: 'tackle', target: 'a' } }])
  const seq = ev.filter((e) => e.t === 'step' || e.t === 'move').map((e) => `${e.t}:${e.uid}`)
  assert.deepEqual(seq, ['step:a', 'move:a', 'step:b', 'move:b'])
})
test('swapping allies: the outcome depends only on the seed and a failed step refunds and explains', () => {
  let sawBlocked = false
  for (let seed = 1; seed <= 20; seed++) {
    const run = () => {
      const s = duel({ seed, mode: '2v2', extraA: [{}], extraB: [{}] })
      const [x, y] = s.sides[0].active.map((u) => findCombatant(s, u))
      x.pos = { lane: 0, col: 1 }
      y.pos = { lane: 1, col: 1 }
      x.energy = y.energy = 60
      const foes = s.sides[1].active.map((u) => ({ uid: u }))
      const ev = stepMut(s, [{ uid: x.uid, move: 'right' }, { uid: y.uid, move: 'right' }, ...foes])
      return { ev, x: { ...x.pos, energy: x.energy } }
    }
    const one = run()
    assert.equal(JSON.stringify(one), JSON.stringify(run()))
    const blocked = one.ev.find((e) => e.t === 'blocked' && e.reason === 'occupied')
    if (blocked) {
      sawBlocked = true
      assert.equal(blocked.what, 'step')
      assert.deepEqual({ lane: one.x.lane, col: one.x.col }, { lane: 0, col: 1 })
      assert.equal(one.x.energy, Math.min(100, 60 + 20))
    }
  }
  assert.ok(sawBlocked, 'some seed orders the blocked ally first')
})
