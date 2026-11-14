import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, makeCombatant } from './state.mjs'
import { effectiveSpeed, orderActions } from './order.mjs'

const mk = (uid, side, spe, extra = {}) => makeCombatant({ uid, side, species: 25, stats: { hp: 100, atk: 50, def: 50, spa: 50, spd: 50, spe }, ...extra })
const battle = (a, b, seed = 1) => createBattle({ seed, mode: '1v1', sides: [{ name: 'A', team: [a] }, { name: 'B', team: [b] }], terrain: 'grass' })
const act = (uid, priority = 0, phase = 1) => ({ uid, phase, priority })

test('faster goes first', () => {
  const s = battle(mk('a', 0, 100), mk('b', 1, 120))
  assert.deepEqual(orderActions(s, [act('a'), act('b')]).map((x) => x.uid), ['b', 'a'])
})
test('priority beats speed', () => {
  const s = battle(mk('a', 0, 50), mk('b', 1, 200))
  assert.deepEqual(orderActions(s, [act('a', 1), act('b')]).map((x) => x.uid), ['a', 'b'])
})
test('movement actions resolve before attacks', () => {
  const s = battle(mk('a', 0, 10), mk('b', 1, 200))
  assert.deepEqual(orderActions(s, [act('b', 0, 1), act('a', 0, 0)]).map((x) => x.uid), ['a', 'b'])
})
test('paralysis halves speed, Choice Scarf ×1.5, stages and Tailwind apply', () => {
  const s = battle(mk('a', 0, 100, { status: 'par' }), mk('b', 1, 60))
  assert.equal(effectiveSpeed(s, s.sides[0].team[0]), 50)
  const t = battle(mk('a', 0, 100, { item: 'choicescarf' }), mk('b', 1, 60))
  assert.equal(effectiveSpeed(t, t.sides[0].team[0]), 150)
  const u = battle(mk('a', 0, 100, { boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 1, acc: 0, eva: 0 } }), mk('b', 1, 60))
  assert.equal(effectiveSpeed(u, u.sides[0].team[0]), 150)
  u.field.tailwind[0] = 4
  assert.equal(effectiveSpeed(u, u.sides[0].team[0]), 300)
})
test('Trick Room reverses speed inside a priority bracket but not priority', () => {
  const s = battle(mk('a', 0, 50), mk('b', 1, 200))
  s.field.trickRoom = 5
  assert.deepEqual(orderActions(s, [act('a'), act('b')]).map((x) => x.uid), ['a', 'b'])
  assert.deepEqual(orderActions(s, [act('a'), act('b', 1)]).map((x) => x.uid), ['b', 'a'])
})
test('speed ties: same seed gives the same order; different seeds give both orders', () => {
  const seen = new Set()
  for (let seed = 1; seed <= 40; seed++) {
    const run = () => orderActions(battle(mk('a', 0, 100), mk('b', 1, 100), seed), [act('a'), act('b')]).map((x) => x.uid).join()
    const first = run()
    for (let i = 0; i < 20; i++) assert.equal(run(), first)
    seen.add(first)
  }
  assert.equal(seen.size, 2)
})
