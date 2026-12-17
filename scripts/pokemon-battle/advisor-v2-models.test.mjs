import test from 'node:test'
import assert from 'node:assert/strict'
import { fitIsotonic, fitPlatt, fitGymEffects, groupedFolds, expandSeeds } from './advisor-v2-models.mjs'

test('isotonic: pools violators and never decreases; hand-checked 0,1,0,1', () => {
  const f = fitIsotonic([0.1, 0.2, 0.3, 0.4], [0, 1, 0, 1])
  assert.deepEqual([0.1, 0.2, 0.3, 0.4].map(f), [0, 0.5, 0.5, 1])
  // scores between and beyond the training scores take the nearest lower block, or the first / last
  assert.equal(f(0.05), 0)
  assert.equal(f(0.25), 0.5)
  assert.equal(f(0.99), 1)
  const g = fitIsotonic([0.9, 0.1, 0.5, 0.7], [1, 0, 1, 0]) // unsorted input
  const out = [0.1, 0.5, 0.7, 0.9].map(g)
  for (let i = 1; i < out.length; i++) assert.ok(out[i] >= out[i - 1])
})

test('Platt: an already calibrated predictor keeps slope near 1 and intercept near 0; an over-confident one is flattened', () => {
  let s = 12345
  const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296)
  const pred = Array.from({ length: 4000 }, () => 0.05 + 0.9 * rand())
  const y = pred.map((p) => (rand() < p ? 1 : 0))
  const calibrated = fitPlatt(pred, y)
  assert.ok(Math.abs(calibrated.slope - 1) < 0.15 && Math.abs(calibrated.intercept) < 0.15, JSON.stringify(calibrated))
  const sharp = pred.map((p) => 1 / (1 + Math.exp(-3 * Math.log(p / (1 - p))))) // cubed odds: too confident
  const flattened = fitPlatt(sharp, y)
  // cubed odds => the true relation is logit(y) = logit(sharp) / 3; a grid search on the same data gave slope 0.32, intercept 0
  assert.ok(flattened.slope > 0.2 && flattened.slope < 0.45, `slope ${flattened.slope}`)
  assert.ok(Math.abs(flattened.intercept) < 0.15, `intercept ${flattened.intercept}`)
  assert.ok(Math.abs(flattened(0.5) - 0.5) < 0.05)
})

test('gym effects: a gym the model underrates is pushed up, an overrated one down, and a strong prior keeps them near zero', () => {
  const rows = []
  for (let i = 0; i < 40; i++) rows.push({ gymId: 'easy', pred: 0.5, wins: 1, n: 1 })
  for (let i = 0; i < 40; i++) rows.push({ gymId: 'hard', pred: 0.5, wins: 0, n: 1 })
  for (let i = 0; i < 40; i++) rows.push({ gymId: 'fair', pred: 0.5, wins: i % 2, n: 1 })
  const weak = fitGymEffects(rows, { ridge: 0.1 })
  assert.ok(weak.easy > 1 && weak.hard < -1 && Math.abs(weak.fair) < 0.2, JSON.stringify(weak))
  const strong = fitGymEffects(rows, { ridge: 1000 })
  assert.ok(Math.abs(strong.easy) < 0.2 && Math.abs(strong.hard) < 0.2)
})

test('grouped folds keep every row of a team in one fold', () => {
  const rows = []
  for (let t = 0; t < 20; t++) for (let g = 0; g < 6; g++) rows.push({ team: t })
  const folds = groupedFolds(rows, 5)
  assert.equal(folds.length, 5)
  assert.equal(folds.flat().length, rows.length)
  const where = new Map()
  folds.forEach((idx, f) => idx.forEach((i) => { const t = rows[i].team; assert.ok(!where.has(t) || where.get(t) === f); where.set(t, f) }))
})

test('expanding seeds: one row per (pair, seed) with the pair identity kept', () => {
  const rows = expandSeeds([{ teamSeed: 5, gymId: 'g', features: [1, 2], wins: [1, 0, 1] }])
  assert.deepEqual(rows.map((r) => r.win), [1, 0, 1])
  assert.deepEqual(rows.map((r) => r.seedIndex), [0, 1, 2])
  assert.ok(rows.every((r) => r.team === 5 && r.gymId === 'g'))
})
