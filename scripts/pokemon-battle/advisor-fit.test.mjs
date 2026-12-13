import test from 'node:test'
import assert from 'node:assert/strict'
import * as fitter from './advisor-fit.mjs'
import { auc, brierGain, calibrationGap, fitLogistic, passesGate, percentileRange, predictRow } from './advisor-fit.mjs'

const population = (start, teams = 24, opponents = 52) => Array.from({ length: teams }, (_, t) =>
  Array.from({ length: opponents }, (_, g) => ({ teamSeed: start + t, gymId: `gym-${g}`, features: Array(8).fill(0), win: g % 2 }))).flat()

test('release population rejects overlapping teams and insufficient independent coverage', () => {
  assert.equal(typeof fitter.validatePopulation, 'function')
  const train = population(0), independent = population(100)
  assert.doesNotThrow(() => fitter.validatePopulation(train, independent))
  assert.throws(() => fitter.validatePopulation(train, train), /overlap/)
  assert.throws(() => fitter.validatePopulation(train, population(100, 23)), /24/)
  assert.throws(() => fitter.validatePopulation(train, population(100, 24, 51)), /52/)
  assert.throws(() => fitter.validatePopulation(train, independent.map(r => ({ ...r, gymId: 'same' }))), /52|duplicate/)
  assert.throws(() => fitter.validatePopulation(train, [{ ...independent[0], teamSeed: undefined }]), /identity/)
})

// deterministic pseudo-random numbers so the tests never flake
const lcg = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

test('auc is 1 for a perfect ranking, 0.5 for no information, 0 for a reversed one', () => {
  assert.equal(auc([0.9, 0.8, 0.2, 0.1], [1, 1, 0, 0]), 1)
  assert.equal(auc([0.5, 0.5, 0.5, 0.5], [1, 0, 1, 0]), 0.5)
  assert.equal(auc([0.1, 0.2, 0.8, 0.9], [1, 1, 0, 0]), 0)
})

test('calibrationGap is 0 when predictions equal the observed frequency and large when they do not', () => {
  const y = Array.from({ length: 40 }, (_, i) => (i < 10 ? 1 : 0)) // 25%
  assert.equal(calibrationGap(new Array(40).fill(0.25), y), 0)
  assert.ok(calibrationGap(new Array(40).fill(0.75), y) > 0.4)
})

test('calibrationGap ignores bins with too few samples', () => {
  const pred = [...new Array(40).fill(0.25), 0.95]
  const y = [...Array.from({ length: 40 }, (_, i) => (i < 10 ? 1 : 0)), 0]
  assert.equal(calibrationGap(pred, y), 0)
})

test('brierGain is positive for a model better than always guessing the base rate, and 0 for the base rate itself', () => {
  const y = [1, 1, 0, 0, 1, 0, 0, 0]
  const base = y.reduce((a, b) => a + b, 0) / y.length
  assert.equal(brierGain(new Array(y.length).fill(base), y, base), 0)
  assert.ok(brierGain([0.9, 0.9, 0.1, 0.1, 0.9, 0.1, 0.1, 0.1], y, base) > 0.5)
})

test('fitLogistic recovers the direction of each feature and ranks held-out rows well', () => {
  const rnd = lcg(7)
  const make = (n) => {
    const X = []
    const y = []
    for (let i = 0; i < n; i++) {
      const row = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]
      const p = 1 / (1 + Math.exp(-(2.5 * row[0] - 1.5 * row[1])))
      X.push(row)
      y.push(rnd() < p ? 1 : 0)
    }
    return { X, y }
  }
  const train = make(2000)
  const test_ = make(1000)
  const model = fitLogistic(train.X, train.y)
  assert.ok(model.weights[0] > 0.5 && model.weights[1] < -0.3 && Math.abs(model.weights[2]) < 0.3, JSON.stringify(model.weights))
  assert.ok(auc(test_.X.map((r) => predictRow(model, r)), test_.y) > 0.8)
})

test('percentileRange returns the 5th..95th percentile of every column', () => {
  const X = Array.from({ length: 101 }, (_, i) => [i, 100 - i])
  const [a, b] = percentileRange(X)
  assert.deepEqual(a, [5, 95])
  assert.deepEqual(b, [5, 95])
})

test('the release gate needs AUC >= 0.75, calibration gap <= 0.08 and Brier gain >= 0.15', () => {
  assert.equal(passesGate({ auc: 0.75, calibrationGap: 0.08, brierGain: 0.15 }), true)
  assert.equal(passesGate({ auc: 0.74, calibrationGap: 0.05, brierGain: 0.2 }), false)
  assert.equal(passesGate({ auc: 0.8, calibrationGap: 0.09, brierGain: 0.2 }), false)
  assert.equal(passesGate({ auc: 0.8, calibrationGap: 0.05, brierGain: 0.1 }), false)
})
