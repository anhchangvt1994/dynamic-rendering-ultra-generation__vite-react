import test from 'node:test'
import assert from 'node:assert/strict'
import { allActive } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'
import { duel, scripted } from '../engine/testkit.mjs'
import { beatsFromEvents } from '../fx/choreo.mjs'
import { applyBeat, fromState, settle } from './displayModel.mjs'

const positionsOf = (s) => Object.fromEntries(allActive(s).map((c) => [c.uid, { side: c.side, lane: c.pos.lane, col: c.pos.col }]))
const everyone = (s) => s.sides.flatMap((side) => side.team)

function replay(s, cmds) {
  const before = structuredClone(s)
  const pos = positionsOf(s)
  const events = stepMut(s, cmds)
  let d = fromState(before)
  for (const b of beatsFromEvents(events, { positions: pos })) d = applyBeat(d, b)
  return { d, after: s, events }
}
const same = (d, s) => {
  for (const c of everyone(s)) {
    assert.equal(d.hp[c.uid], c.hp, `${c.uid} hp`)
    assert.equal(d.fainted[c.uid], c.fainted, `${c.uid} fainted`)
    assert.deepEqual(Object.keys(d.statuses[c.uid] ?? {}).sort(), Object.keys(c.statuses).sort(), `${c.uid} statuses`)
    assert.deepEqual(d.boosts[c.uid], c.boosts, `${c.uid} boosts`)
  }
  for (const c of allActive(s)) assert.deepEqual(d.pos[c.uid], { lane: c.pos.lane, col: c.pos.col }, `${c.uid} pos`)
  assert.deepEqual(d.active, s.sides.map((side) => side.active))
  assert.equal(d.weather, s.field.weather)
}

test('replaying a turn reaches exactly the state the engine reached', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const s = duel({ seed, mode: '2v2', a: { stats: { atk: 140 } }, extraA: [{}, {}], extraB: [{}, {}] })
    for (let turn = 0; turn < 6 && !s.over; turn++) {
      if (s.phase === 'replace') {
        const before = structuredClone(s)
        const events = stepMut(s, s.pending.map((p) => ({ replace: { side: p.side, uid: s.sides[p.side].team.find((c) => !c.fainted && !s.sides[p.side].active.includes(c.uid)).uid } })))
        let d = fromState(before)
        for (const b of beatsFromEvents(events, { positions: positionsOf(before) })) d = applyBeat(d, b)
        same(d, s)
        continue
      }
      const { d, after } = replay(s, scripted(s))
      same(d, after)
    }
  }
})
test('steps, faints, status and boosts show up in the mirror', () => {
  const s = duel({ a: { stats: { atk: 999, spe: 200 } }, b: { hp: 1 }, extraB: [{}] })
  const { d } = replay(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, { uid: 'b', move: 'left', use: { move: 'tackle', target: 'a' } }])
  assert.equal(d.fainted.b, true)
  assert.equal(d.hp.b, 0)
  assert.deepEqual(d.pos.a, { lane: 0, col: 0 })
  assert.deepEqual(d.active[1], ['b2'], 'the reserve came in')
})
test('settle snaps the mirror to the engine state (used when a replay is skipped)', () => {
  const s = duel()
  const d0 = fromState(structuredClone(s))
  stepMut(s, scripted(s))
  const d = settle(d0, s)
  same(d, s)
  assert.equal(d.energy.a, s.sides[0].team[0].energy)
})
test('applyBeat does not change its input', () => {
  const s = duel()
  const d = fromState(s)
  const frozen = JSON.stringify(d)
  applyBeat(d, { kind: 'impact', hp: { uid: 'b', delta: -10 }, at: 0, dur: 1 })
  assert.equal(JSON.stringify(d), frozen)
})
