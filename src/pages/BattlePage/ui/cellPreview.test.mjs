import test from 'node:test'
import assert from 'node:assert/strict'
import { A, B, duel } from '../engine/testkit.mjs'
import { findCombatant } from '../engine/state.mjs'
import { incoming, previewMove } from '../engine/preview.mjs'
import { REASON_TEXT, cellPreviews } from './cellPreview.mjs'

const pct = (n, hp) => Math.max(0, Math.min(100, Math.round((100 * n) / hp)))

test('each reachable cell carries deal and take as % of current HP from the engine numbers', () => {
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 100 } } })
  const map = cellPreviews(s, 'a', { move: 'flamethrower', target: 'b' })
  assert.ok(map.size >= 5)
  for (const [key, p] of map) {
    const dealt = previewMove(s, 'a', { move: 'flamethrower', target: 'b' }, p.path)
    const took = incoming(s, 'a', p.path)
    assert.equal(p.deal.pct, pct(dealt.expected.max, B(s).hp), key)
    assert.equal(p.take.pct, pct(took.worst.max, A(s).hp), key)
    assert.equal(p.take.move, took.worst.move)
  }
  assert.ok(map.has(`${A(s).pos.lane}:${A(s).pos.col}`), 'the current cell is included')
})
test('a status move hides deal and lists its effects', () => {
  const s = duel({ a: { moves: [{ id: 'swords-dance', energyCost: 5 }] } })
  const p = [...cellPreviews(s, 'a', { move: 'swords-dance', target: null }).values()][0]
  assert.equal(p.deal, null)
  assert.deepEqual(p.effects[0], { kind: 'boost', stat: 'atk', stages: 2, factor: 2, self: true })
})
test('no move chosen yet: only the take bar', () => {
  const s = duel()
  const p = [...cellPreviews(s, 'a', { move: null, target: null }).values()][0]
  assert.equal(p.deal, null)
  assert.ok(p.take)
})
test('asleep: only the current cell, blockedAll, reason stuck with chance 100', () => {
  const s = duel()
  A(s).statuses.slp = 3
  const map = cellPreviews(s, 'a', { move: 'tackle', target: 'b' })
  assert.equal(map.size, 1)
  const p = [...map.values()][0]
  assert.equal(p.blockedAll, true)
  assert.deepEqual(p.stuck, { chance: 100, reason: 'slp' })
  assert.equal(p.reason.code, 'stuck')
})
test('the targeted foe fainted: the bar measures the first living foe', () => {
  const s = duel({ mode: '2v2', extraA: [{}], extraB: [{}] })
  B(s).fainted = true
  const p = [...cellPreviews(s, 'a', { move: 'tackle', target: 'b' }).values()][0]
  assert.equal(p.target, 'b2')
  const none = duel()
  B(none).fainted = true
  assert.equal([...cellPreviews(none, 'a', { move: 'tackle', target: 'b' }).values()][0].deal, null)
})
test('reason priority: stuck beats dodge; dodge when faster and leaving the lane; not enough energy marks the cell', () => {
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 100 } } })
  A(s).pos = { lane: 1, col: 1 }
  const side = cellPreviews(s, 'a', { move: 'tackle', target: 'b' }).get('0:1')
  assert.equal(side.reason.code, 'dodge')
  A(s).statuses.par = 5
  assert.equal(cellPreviews(s, 'a', { move: 'tackle', target: 'b' }).get('0:1').reason.code, 'stuck')
  const slow = duel({ a: { stats: { spe: 100 } }, b: { stats: { spe: 200 } } })
  A(slow).pos = { lane: 1, col: 1 }
  assert.equal(cellPreviews(slow, 'a', { move: 'tackle', target: 'b' }).get('0:1').reason.code, 'noDodge')
  const poor = duel({ a: { moves: [{ id: 'hyper-beam', energyCost: 40 }] } })
  A(poor).energy = 45
  const cell = [...cellPreviews(poor, 'a', { move: 'hyper-beam', target: 'b' }).values()].find((p) => p.steps === 1)
  assert.equal(cell.affordable, false)
  assert.equal(cell.reason.code, 'energy')
})
test('an ally in front gives the shield reason', () => {
  const s = duel({ mode: '2v2', extraA: [{ stats: { spd: 300, def: 300 } }], extraB: [{}], b: { moves: [{ id: 'water-gun', energyCost: 4 }] } })
  s.started = true
  findCombatant(s, 'a2').pos = { lane: 1, col: 0 }
  A(s).pos = { lane: 1, col: 1 }
  B(s).pos = { lane: 1, col: 0 }
  findCombatant(s, 'b2').moves = [{ id: 'protect', energyCost: 10 }]
  const p = cellPreviews(s, 'a', { move: 'tackle', target: 'b' }).get('1:1')
  assert.equal(p.take.shield, 'a2')
  assert.equal(p.reason.code, 'shield')
})
test('every reason code has a Vietnamese text', () => {
  for (const k of ['stuck', 'dodge', 'noDodge', 'shield', 'outOfReach', 'energy', 'none']) assert.equal(typeof REASON_TEXT[k], 'string')
})
test('nine cells for a fast Pokémon compute in under 16 ms', () => {
  const s = duel({ a: { stats: { spe: 300 } }, b: { stats: { spe: 100 } } })
  A(s).pos = { lane: 1, col: 1 }
  cellPreviews(s, 'a', { move: 'flamethrower', target: 'b' })
  const t0 = performance.now()
  for (let i = 0; i < 20; i++) cellPreviews(s, 'a', { move: 'flamethrower', target: 'b' })
  const ms = (performance.now() - t0) / 20
  assert.ok(ms < 16, `${ms.toFixed(2)} ms`)
})
test('asleep or frozen: no green bar, no effects', () => {
  for (const st of ['slp', 'frz']) {
    const s = duel()
    A(s).statuses[st] = 3
    const p = [...cellPreviews(s, 'a', { move: 'tackle', target: 'b' }).values()][0]
    assert.equal(p.deal, null, st)
    assert.deepEqual(p.effects, [])
  }
})
test('a fixed move (charging, locked) is free: no cell is marked short of energy', () => {
  const s = duel({ a: { moves: [{ id: 'solar-beam', energyCost: 10 }] } })
  s.started = true
  A(s).volatile.charging = { move: 'solar-beam', target: 'b' }
  A(s).energy = 22
  for (const p of cellPreviews(s, 'a', { move: 'solar-beam', target: 'b' }).values()) assert.equal(p.affordable, true, p.path.join())
})
