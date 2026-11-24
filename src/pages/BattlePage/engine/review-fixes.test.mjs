import test from 'node:test'
import assert from 'node:assert/strict'
import { SPECIAL } from './special.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { A, B, duel, has, use } from './testkit.mjs'
import { step } from './index.mjs'
import { legalCommands, stepMut } from './turn.mjs'

const stay = (uid, u) => ({ uid, move: 'stay', use: u })
const tackle = (t) => ({ move: 'tackle', target: t })

test('F1: a replacement that faints on entry hazards ends the battle at once', () => {
  const s = duel({ a: { stats: { atk: 999, spe: 200 } }, b: { hp: 1 }, extraB: [{ hp: 1 }] })
  s.started = true // the opening switch-ins are over; the hazard is laid afterwards
  s.field.hazards[1].stealthrock = 1
  const ev = stepMut(s, [stay('a', tackle('b')), stay('b', tackle('a'))])
  assert.equal(s.over?.winner, 0)
  assert.ok(has(ev, 'over', { winner: 0 }))
  assert.equal(s.phase, 'over')
})
test('F1b: a hazard KO with reserves left asks for another replacement, not a free turn', () => {
  const s = duel({ a: { stats: { atk: 999, spe: 200 } }, b: { hp: 1 }, extraB: [{ hp: 1 }, {}, {}] })
  s.started = true
  s.field.hazards[1].stealthrock = 1
  stepMut(s, [stay('a', tackle('b')), stay('b', tackle('a'))])
  assert.equal(s.phase, 'replace')
  stepMut(s, [{ replace: { side: 1, uid: 'b3' } }])
  assert.equal(s.phase, 'command')
  assert.equal(s.sides[1].active[0], 'b3')
})
test('F2: Howl-style ally moves never land on the foe', () => {
  const s = duel()
  use(s, 'a', 'howl')
  assert.equal(B(s).boosts.atk, 0)
  assert.equal(A(s).boosts.atk, 1)
})
test('F3: a move with a drawback or condition is playable only because the engine really plays that rule', () => {
  for (const id of ['explosion', 'self-destruct', 'misty-explosion', 'memento', 'steel-beam', 'high-jump-kick', 'focus-punch', 'outrage', 'thrash', 'petal-dance', 'belch', 'last-resort', 'final-gambit', 'mind-blown'])
    if (MOVES[id]) {
      assert.ok(!MOVES[id].unsupported, id)
      assert.ok(SPECIAL[id], `${id} is playable but has no rule for its drawback`)
    }
  assert.ok(!MOVES.tackle.unsupported && !MOVES.flamethrower.unsupported)
})
test('F5: every status move offered as playable really does something', () => {
  for (const id of ['belly-drum', 'substitute', 'rest', 'taunt', 'encore', 'haze', 'moonlight'])
    if (MOVES[id]) assert.ok(SPECIAL[id]?.run, `${id} has no rule`)
  for (const m of Object.values(MOVES)) {
    if (m.cls !== 'status' || m.unsupported) continue
    const e = m.effect
    const does = SPECIAL[m.id]?.run || e.copyBoosts || e.status || e.boosts || e.weather || e.terrain || e.pseudoWeather || e.sideCondition || e.volatile || m.heal
    assert.ok(does, `${m.id} is offered but does nothing`)
  }
  assert.ok(!MOVES.recover.unsupported && !MOVES['swords-dance'].unsupported && !MOVES['thunder-wave'].unsupported && !MOVES.protect.unsupported)
})
test('F4: a step plus a move that the remaining energy cannot pay is refused', () => {
  const s = duel({ a: { energy: 25 } })
  assert.throws(() => step(s, [{ uid: 'a', move: 'left', use: { move: 'hyper-beam', target: 'b' } }, stay('b', tackle('a'))]), /bad_command.*energy/)
  assert.doesNotThrow(() => step(s, [{ uid: 'a', move: 'stay', use: { move: 'hyper-beam', target: 'b' } }, stay('b', tackle('a'))]))
  assert.doesNotThrow(() => step(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, stay('b', tackle('a'))]))
  const l = legalCommands(s, 'a')
  assert.ok(l.uses.some((u) => u.move === 'hyper-beam'))
  assert.ok(!l.stepUses.some((u) => u.move === 'hyper-beam'))
  assert.ok(l.stepUses.some((u) => u.move === 'tackle'))
})
