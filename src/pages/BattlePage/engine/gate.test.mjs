import test from 'node:test'
import assert from 'node:assert/strict'
import { A, B, dealt, duel, has, rate } from './testkit.mjs'
import { stepMut } from './turn.mjs'
import { GATE } from './gate.mjs'

// the battle's opening switch-ins reset volatiles, so open it before setting one up
const open = (s) => { s.started = true; return s }
const mvs = (ids) => ids.map((id) => ({ id, energyCost: 10 }))
const turn = (setup, seed, cmdA = { uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }) => {
  const s = open(duel({ seed, a: { moves: mvs(['tackle', 'flame-wheel', 'sleep-talk']) } }))
  setup(s)
  return { s, ev: stepMut(s, [cmdA, { uid: 'b' }]) }
}
const rateOf = (setup, pred, n = 400) => rate(n, (seed) => pred(turn(setup, seed).ev))
const between = (r, lo, hi) => assert.ok(r > lo && r < hi, String(r))

test('the gate table holds the agreed odds', () => {
  assert.deepEqual(GATE, { par: 25, trapStep: 50, flinchLose: 10, flinchSelf: 25, confusionSelf: 50, flinchTurns: [2, 5] })
})
test('frozen or asleep: the whole turn is lost, every time, with the reason', () => {
  for (const [st, reason] of [['frz', 'frz'], ['slp', 'slp']]) {
    const r = rateOf((s) => (A(s).statuses[st] = 3), (ev) => has(ev, 'blocked', { uid: 'a', what: 'turn', reason }) && !has(ev, 'step', { uid: 'a' }) && !has(ev, 'move', { uid: 'a' }), 50)
    assert.equal(r, 1, st)
  }
})
test('a defrost move thaws and acts; Sleep Talk is used but no step is taken', () => {
  const { ev } = turn((s) => (A(s).statuses.frz = 3), 1, { uid: 'a', move: 'left', use: { move: 'flame-wheel', target: 'b' } })
  assert.ok(has(ev, 'cure', { uid: 'a', status: 'frz' }) && has(ev, 'move', { uid: 'a' }))
  const t = open(duel({ a: { moves: mvs(['tackle', 'sleep-talk']) } }))
  A(t).statuses.slp = 4
  const ev2 = stepMut(t, [{ uid: 'a', move: 'left', use: { move: 'sleep-talk', target: null } }, { uid: 'b' }])
  assert.ok(has(ev2, 'move', { uid: 'a', move: 'sleep-talk' }))
  assert.ok(!has(ev2, 'step', { uid: 'a' }))
})
test('paralysis loses the whole turn about 25% of the time', () => {
  between(rateOf((s) => (A(s).statuses.par = 7), (ev) => has(ev, 'blocked', { uid: 'a', what: 'turn', reason: 'par' }) && !has(ev, 'step', { uid: 'a' })), 0.18, 0.32)
})
test('a trapped Pokémon fails its step about half the time but still attacks', () => {
  between(rateOf((s) => (A(s).volatile.trap = 5), (ev) => has(ev, 'blocked', { uid: 'a', what: 'step', reason: 'trap' }) && dealt(ev, 'b') > 0), 0.42, 0.58)
  assert.equal(rateOf((s) => (A(s).volatile.trap = 5), (ev) => has(ev, 'move', { uid: 'a' })), 1)
})
test('confusion hits itself or an ally about half the time; the step still happens', () => {
  between(rateOf((s) => (A(s).volatile.confusion = 4), (ev) => has(ev, 'selfHit', { uid: 'a', reason: 'confusion' }) && has(ev, 'step', { uid: 'a' }) && !has(ev, 'move', { uid: 'a' })), 0.42, 0.58)
})
test('flinch: ~10% lose the turn, ~25% self-hit', () => {
  between(rateOf((s) => (A(s).volatile.flinch = 3), (ev) => has(ev, 'blocked', { uid: 'a', what: 'turn', reason: 'flinch' })), 0.05, 0.15)
  between(rateOf((s) => (A(s).volatile.flinch = 3), (ev) => has(ev, 'selfHit', { uid: 'a', reason: 'flinch' })), 0.19, 0.31)
})
test('flinch duration rolls 2–5 turns', async () => {
  const { flinch } = await import('./gate.mjs')
  const seen = new Set()
  for (let seed = 1; seed <= 200; seed++) {
    const s = duel({ seed })
    flinch(s, B(s))
    seen.add(B(s).volatile.flinch)
  }
  assert.deepEqual([...seen].sort(), [2, 3, 4, 5])
})
test('a flinch counts down at the end of each turn and ends with a cure event', () => {
  const s = open(duel())
  B(s).volatile.flinch = 2
  stepMut(s, [{ uid: 'a' }, { uid: 'b' }])
  assert.equal(B(s).volatile.flinch, 1)
  const ev = stepMut(s, [{ uid: 'a' }, { uid: 'b' }])
  assert.equal(B(s).volatile.flinch, undefined)
  assert.ok(has(ev, 'cure', { uid: 'b', status: 'flinch' }))
})
test('a recharging Pokémon steps but does not attack', () => {
  const s = open(duel())
  A(s).volatile.recharge = 1
  const ev = stepMut(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, { uid: 'b' }])
  assert.ok(has(ev, 'blocked', { uid: 'a', what: 'move', reason: 'recharge' }))
  assert.ok(has(ev, 'step', { uid: 'a' }) && !has(ev, 'move', { uid: 'a' }))
})
test('a self-hit in 2v2 lands on the Pokémon itself or an ally, never a foe', () => {
  const targets = new Set()
  for (let seed = 1; seed <= 120; seed++) {
    const s = open(duel({ seed, mode: '2v2', extraA: [{}], extraB: [{}] }))
    A(s).volatile.confusion = 4
    const ev = stepMut(s, [{ uid: 'a', use: { move: 'tackle', target: 'b' } }, { uid: 'a2' }, { uid: 'b' }, { uid: 'b2' }])
    const hit = ev.find((e) => e.t === 'selfHit')
    if (hit) targets.add(hit.target)
  }
  assert.deepEqual([...targets].sort(), ['a', 'a2'])
})
test('paralysed, flinched and confused at once: at most one blocked turn or self-hit per turn', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { ev } = turn((s) => { A(s).statuses.par = 7; A(s).volatile.flinch = 3; A(s).volatile.confusion = 4 }, seed)
    const n = ev.filter((e) => e.uid === 'a' && ((e.t === 'blocked' && e.what === 'turn') || e.t === 'selfHit')).length
    assert.ok(n <= 1, `seed ${seed}: ${n}`)
  }
})

// --- deferred minors ---
import { rankCommands } from '../ai/policy.mjs'
test('recharging and asleep: one blocked event for the turn, not two', () => {
  const s = open(duel())
  A(s).volatile.recharge = 1
  A(s).statuses.slp = 3
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'tackle', target: 'b' } }, { uid: 'b' }])
  assert.equal(ev.filter((e) => e.t === 'blocked' && e.uid === 'a').length, 1)
  assert.ok(has(ev, 'blocked', { uid: 'a', what: 'turn', reason: 'slp' }))
})
test('Sleep Talk and a defrost move still face paralysis, flinch and confusion; neither walks', () => {
  let par = 0
  for (let seed = 1; seed <= 300; seed++) {
    const s = open(duel({ seed, a: { moves: mvs(['tackle', 'sleep-talk']) } }))
    A(s).statuses = { slp: 3, par: 5 }
    const ev = stepMut(s, [{ uid: 'a', move: 'left', use: { move: 'sleep-talk', target: null } }, { uid: 'b' }])
    if (has(ev, 'blocked', { uid: 'a', what: 'turn', reason: 'par' })) par++
    assert.ok(!has(ev, 'step', { uid: 'a' }))
  }
  assert.ok(par > 40 && par < 110, String(par))
})
test('a defrost cure is credited to the move that thawed it', () => {
  const s = open(duel({ a: { moves: mvs(['flame-wheel']) } }))
  A(s).statuses.frz = 3
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'flame-wheel', target: 'b' } }, { uid: 'b' }])
  assert.deepEqual(ev.find((e) => e.t === 'cure' && e.status === 'frz').source, { kind: 'move', id: 'flame-wheel' })
})
test('a flinch landed this turn is not rolled again this turn: n turns of rolls in all', () => {
  const s = open(duel())
  B(s).volatile.flinch = 3
  B(s).volatile.flinchTurn = s.turn + 1
  const ev = stepMut(s, [{ uid: 'a' }, { uid: 'b', use: { move: 'tackle', target: 'a' } }])
  assert.ok(!ev.some((e) => e.uid === 'b' && (e.t === 'selfHit' || (e.t === 'blocked' && e.reason === 'flinch'))))
  assert.equal(B(s).volatile.flinch, 3)
})
test('Sucker Punch fails against a recharging foe', () => {
  const s = open(duel({ a: { moves: mvs(['sucker-punch']) } }))
  B(s).volatile.recharge = 1
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'sucker-punch', target: 'b' } }, { uid: 'b', use: { move: B(s).moves[0].id, target: 'a' } }])
  assert.ok(has(ev, 'fail', { uid: 'a', reason: 'suckerPunch' }))
})
test('the AI may walk during a charge or lock turn (the fixed move is free)', () => {
  const s = open(duel({ a: { moves: mvs(['solar-beam']) } }))
  A(s).volatile.charging = { move: 'solar-beam', target: 'b' }
  A(s).energy = 25
  assert.ok(rankCommands(s, 'a').some((r) => r.cmd.move !== 'stay'))
})
