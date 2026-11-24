import test from 'node:test'
import assert from 'node:assert/strict'
import { A, B, duel } from './testkit.mjs'
import { freezeTiers, maxCells, pathCost, speedTier, stepCost } from './mobility.mjs'

test('speed tier compares with the mean effective speed of the active foes', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  assert.equal(speedTier(s, A(s)), 'fast')
  assert.equal(speedTier(s, B(s)), 'slow') // 100 / 150 = 0.667 ≤ 0.67
  const even = duel()
  assert.equal(speedTier(even, A(even)), 'mid')
})

test('costs per cell: fast 10, mid 20, slow 30; flying or levitate is one step cheaper', () => {
  const s = duel({ a: { stats: { spe: 100 }, types: ['flying'] }, b: { stats: { spe: 100 } } })
  assert.equal(stepCost(s, A(s)), 10)
  assert.equal(stepCost(s, B(s)), 20)
  const slow = duel({ a: { stats: { spe: 50 }, ability: 'levitate' }, b: { stats: { spe: 100 } } })
  assert.equal(stepCost(slow, A(slow)), 20)
  const fastFly = duel({ a: { stats: { spe: 200 }, types: ['flying'] }, b: { stats: { spe: 100 } } })
  assert.equal(stepCost(fastFly, A(fastFly)), 10)
})

test('the tier is frozen at the start of the turn and Trick Room does not flip it', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  freezeTiers(s)
  A(s).boosts.spe = -6
  s.field.trickRoom = 5
  assert.equal(speedTier(s, A(s)), 'fast')
  assert.equal(maxCells(s, A(s)), 2)
  const t = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  t.field.trickRoom = 5
  assert.equal(speedTier(t, A(t)), 'fast')
})

test('path cost is cells × cost per cell', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  assert.equal(pathCost(s, A(s), []), 0)
  assert.equal(pathCost(s, A(s), ['left', 'up']), 20)
  assert.equal(pathCost(s, B(s), ['left']), 30)
})

test('no active foe leaves every tier at mid', () => {
  const s = duel()
  B(s).fainted = true
  assert.equal(speedTier(s, A(s)), 'mid')
})
