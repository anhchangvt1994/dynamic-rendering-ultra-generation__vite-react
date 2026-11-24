import test from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer } from '../fx/player.mjs'
import { applyBeatToSnapshot, displayModelOf, snapshotOf } from './playback.mjs'
import { createBattle, makeCombatant } from '../engine/state.mjs'

test('beats update a display snapshot without changing the engine state', () => {
  const c = (uid, side) => makeCombatant({ uid, side, species: 1, stats: { hp: 100, atk: 50, def: 50, spa: 50, spd: 50, spe: 50 } })
  const battle = createBattle({ seed: 1, mode: '1v1', sides: [{ name: 'a', team: [c('a', 0)] }, { name: 'b', team: [c('b', 1)] }], terrain: 'grass' })
  const original = JSON.stringify(battle)
  const display = snapshotOf(battle)
  const stepped = applyBeatToSnapshot(display, { kind: 'step', uid: 'a', to: { lane: 0, col: 1 } })
  const hit = applyBeatToSnapshot(stepped, { kind: 'impact', hp: { uid: 'b', delta: -25 } })
  const boosted = applyBeatToSnapshot(hit, { kind: 'boost', uid: 'a', stat: 'atk', stages: 2 })
  assert.deepEqual(stepped.combatants.a.pos, { lane: 0, col: 1 })
  assert.equal(hit.combatants.b.hp, 75)
  assert.equal(boosted.combatants.a.boosts.atk, 2)
  assert.equal(JSON.stringify(battle), original)
})
test('switch-in fills the first fainted active slot, and faint clears hp', () => {
  const before = { active: [['a'], ['b']], combatants: {
    a: { uid: 'a', hp: 0, fainted: true, boosts: {}, pos: { lane: 1, col: 0 } },
    b: { uid: 'b', hp: 80, fainted: false, boosts: {}, pos: { lane: 1, col: 0 } },
    c: { uid: 'c', hp: 90, fainted: false, boosts: {}, pos: { lane: 1, col: 0 } },
  }, weather: null, terrain: null }
  const next = applyBeatToSnapshot(before, { kind: 'switchIn', uid: 'c', side: 0, pos: { lane: 0, col: 2 } })
  assert.deepEqual(next.active[0], ['c'])
  assert.deepEqual(next.combatants.c.pos, { lane: 0, col: 2 })
  assert.equal(applyBeatToSnapshot(next, { kind: 'faint', uid: 'c' }).combatants.c.hp, 0)
})
test('the timeline player yields each due beat once, honours hit-stop, and skips exactly the rest', () => {
  const beats = [{ at: 0, dur: 0.1, kind: 'step', uid: 'a', to: { lane: 1, col: 1 } }, { at: 0.1, dur: 0.1, kind: 'impact', uid: 'a', hp: { uid: 'b', delta: -10 }, hitStop: 0.2 }, { at: 0.2, dur: 0.1, kind: 'boost', uid: 'a', stat: 'atk', stages: 1 }]
  const player = createPlayer(beats)
  const first = player.update(0.15)
  assert.deepEqual(first, beats.slice(0, 2))
  const frozen = player.update(0.1)
  assert.deepEqual(frozen, [])
  const rest = player.skip()
  assert.deepEqual(rest, beats.slice(2))
  assert.equal(player.done(), true)
})

test('a snapshot becomes the per-uid maps the screen components read, for state and snapshot alike', () => {
  const c = (uid, side) => makeCombatant({ uid, side, species: 1, stats: { hp: 100, atk: 50, def: 50, spa: 50, spd: 50, spe: 50 } })
  const battle = createBattle({ seed: 1, mode: '1v1', sides: [{ name: 'a', team: [c('a', 0)] }, { name: 'b', team: [c('b', 1)] }], terrain: 'grass' })
  const model = displayModelOf(snapshotOf(battle))
  assert.equal(model.hp.a, 100)
  assert.equal(model.maxHp.b, 100)
  assert.equal(model.fainted.a, false)
  assert.deepEqual(model.pos.a, battle.sides[0].team[0].pos)
  assert.deepEqual(model.active, [['a'], ['b']])
  assert.ok(model.combatants.a, 'combatants stay available for positions and fx')
  assert.equal('weather' in model, true)
  const stepped = displayModelOf(applyBeatToSnapshot(snapshotOf(battle), { kind: 'step', uid: 'a', to: { lane: 0, col: 1 } }))
  assert.deepEqual(stepped.pos.a, { lane: 0, col: 1 })
})
