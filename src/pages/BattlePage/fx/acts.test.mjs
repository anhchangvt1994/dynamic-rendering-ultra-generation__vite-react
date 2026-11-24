import test from 'node:test'
import assert from 'node:assert/strict'
import { actOf } from './acts.mjs'
import { duel } from '../engine/testkit.mjs'
import { stepMut } from '../engine/turn.mjs'

test('events are split into actions: each Pokémon’s step and move share an index, end of turn gets its own', () => {
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 50 } } })
  s.started = true
  const ev = stepMut(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, { uid: 'b', move: 'left', use: { move: 'tackle', target: 'a' } }])
  const acts = actOf(ev)
  const idx = (pred) => acts[ev.findIndex(pred)]
  assert.equal(idx((e) => e.t === 'step' && e.uid === 'a'), idx((e) => e.t === 'move' && e.uid === 'a'))
  assert.notEqual(idx((e) => e.t === 'move' && e.uid === 'a'), idx((e) => e.t === 'move' && e.uid === 'b'))
  assert.ok(ev.some((e) => e.t === 'residual'), 'the engine marks where the end of turn starts')
  assert.ok(acts[ev.findIndex((e) => e.t === 'residual')] > idx((e) => e.t === 'move' && e.uid === 'b'))
  assert.equal(acts.length, ev.length)
})
