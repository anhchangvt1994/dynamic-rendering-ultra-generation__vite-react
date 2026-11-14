import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { createBattle, makeCombatant } from './state.mjs'
import { createRng } from './rng.mjs'
import { critStage, hitChance, rollCrit, rollHit } from './accuracy.mjs'

const duel = (a = {}, b = {}) => {
  const s = createBattle({ seed: 1, mode: '1v1', sides: [{ name: 'A', team: [makeCombatant({ uid: 'a', side: 0, species: 1, ...a })] }, { name: 'B', team: [makeCombatant({ uid: 'b', side: 1, species: 1, ...b })] }], terrain: 'grass' })
  return [s, s.sides[0].team[0], s.sides[1].team[0]]
}
const boost = (stat, n) => ({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0, [stat]: n })

test('accuracy with stages and the grid factor', () => {
  const [s, a, b] = duel()
  assert.equal(hitChance({ acc: 100, id: 'x' }, a, b, 4096, s), 100)
  assert.equal(hitChance({ acc: 100, id: 'x' }, a, b, 2048, s), 50)
  a.boosts = boost('acc', 1)
  assert.equal(hitChance({ acc: 100, id: 'x' }, a, b, 4096, s), 133)
  a.boosts = boost('acc', 0)
  b.boosts = boost('eva', 1)
  assert.equal(hitChance({ acc: 100, id: 'x' }, a, b, 4096, s), 75)
  assert.equal(hitChance({ acc: true, id: 'x' }, a, b, 4096, s), true)
})
test('weather changes Thunder and Blizzard', () => {
  const [s, a, b] = duel()
  s.field.weather = 'rain'
  assert.equal(hitChance(MOVES.thunder, a, b, 4096, s), true)
  s.field.weather = 'sun'
  assert.equal(hitChance(MOVES.thunder, a, b, 4096, s), 50)
  s.field.weather = 'snow'
  assert.equal(hitChance(MOVES.blizzard, a, b, 4096, s), true)
})
test('rollHit: true always hits, 100 consumes a roll and hits', () => {
  const r = createRng(3)
  assert.equal(rollHit(r, true), true)
  for (let i = 0; i < 100; i++) assert.equal(rollHit(r, 100), true)
})
test('crit stage sources and odds', () => {
  const [, a] = duel()
  assert.equal(critStage({ crit: 1 }, a), 0)
  assert.equal(critStage({ crit: 2 }, a), 1)
  a.volatile.focusEnergy = 1
  assert.equal(critStage({ crit: 1 }, a), 2)
  assert.equal(critStage({ crit: 4 }, a), 3, 'clamped at 3')
  const rng = createRng(11)
  const rate = (stage, n = 24000) => {
    let hit = 0
    for (let i = 0; i < n; i++) if (rollCrit(rng, stage)) hit++
    return hit / n
  }
  assert.ok(Math.abs(rate(0) - 1 / 24) < 0.004)
  assert.ok(Math.abs(rate(1) - 1 / 8) < 0.008)
  assert.ok(Math.abs(rate(2) - 1 / 2) < 0.015)
  assert.equal(rate(3, 200), 1)
})
