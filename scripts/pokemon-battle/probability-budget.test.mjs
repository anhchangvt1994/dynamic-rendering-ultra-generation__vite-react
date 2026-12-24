import test from 'node:test'
import assert from 'node:assert/strict'
import { samplingBudget } from './probability-budget.mjs'

const valid = { epsilon: .08, alpha: .05, cases: 1248, secondsPerBattle: 1, workers: 12 }
test('Hoeffding budget rounds up and reports total work and ideal wall time', () => {
  assert.deepEqual(samplingBudget(valid), { perCase: 289, battles: 360672, idealSeconds: 30056 })
})
test('tighter accuracy or confidence requires more independent draws', () => {
  const base = samplingBudget(valid).perCase
  assert.ok(samplingBudget({ ...valid, epsilon: .04 }).perCase > base)
  assert.ok(samplingBudget({ ...valid, alpha: .01 }).perCase > base)
})
test('budget rejects invalid domains and unsafe integer work counts', () => {
  for (const key of Object.keys(valid)) {
    for (const value of [0, -1, NaN, Infinity, '1', null]) assert.throws(() => samplingBudget({ ...valid, [key]: value }), RangeError)
  }
  for (const key of ['epsilon', 'alpha']) assert.throws(() => samplingBudget({ ...valid, [key]: 1 }), RangeError)
  for (const key of ['cases', 'workers']) assert.throws(() => samplingBudget({ ...valid, [key]: 1.5 }), RangeError)
  assert.throws(() => samplingBudget({ ...valid, epsilon: Number.MIN_VALUE }), RangeError)
  assert.throws(() => samplingBudget({ ...valid, cases: Number.MAX_SAFE_INTEGER }), RangeError)
})
