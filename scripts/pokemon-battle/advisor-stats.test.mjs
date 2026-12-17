import test from 'node:test'
import assert from 'node:assert/strict'
import { wilson, posteriorMean, noiseFloor, bootstrapByTeam, seededRandom } from './advisor-stats.mjs'
import { calibrationGap } from './advisor-fit.mjs'

test('wilson interval: hand-checked values and bounds stay inside 0..1', () => {
  const [lo, hi] = wilson(50, 100)
  assert.ok(Math.abs(lo - 0.4038) < 0.001 && Math.abs(hi - 0.5962) < 0.001)
  const [l0, h0] = wilson(0, 20)
  assert.equal(l0, 0)
  assert.ok(h0 > 0.1 && h0 < 0.2) // an observed 0/20 does not prove "impossible"
  const [l1, h1] = wilson(20, 20)
  assert.ok(l1 > 0.8 && l1 < 0.9 && h1 === 1)
  assert.deepEqual(wilson(0, 0), [0, 1]) // no data: no claim
})

test('posterior mean moves from the prior toward the data as simulations accumulate', () => {
  assert.equal(posteriorMean(0.3, 10, 0, 0), 0.3) // no simulations: the prior alone
  assert.equal(posteriorMean(0.3, 10, 10, 10), 0.65) // (3 + 10) / 20
  const late = posteriorMean(0.3, 10, 900, 1000)
  assert.ok(Math.abs(late - 0.9) < 0.01) // a big sample overrules the prior
  assert.equal(posteriorMean(0.3, 0, 7, 10), 0.7) // strength 0 = plain empirical rate
})

test('noise floor: a perfectly calibrated predictor still shows a sizeable max-bin gap on small bins', () => {
  const rand = seededRandom(7)
  const pred = Array.from({ length: 600 }, () => rand())
  const floor = noiseFloor(pred, { reps: 200, minBin: 30, rand: seededRandom(11) })
  assert.ok(floor.median > 0.02 && floor.median < 0.12, `median ${floor.median}`)
  assert.ok(floor.p90 >= floor.median)
  // more data per bin lowers the floor: the gap is an estimate, not a property of the model
  const bigPred = Array.from({ length: 6000 }, () => rand())
  const bigFloor = noiseFloor(bigPred, { reps: 100, minBin: 30, rand: seededRandom(13) })
  assert.ok(bigFloor.median < floor.median)
  // and the gap function agrees with the one the release gate uses
  const y = pred.map((p) => (rand() < p ? 1 : 0))
  assert.equal(typeof calibrationGap(pred, y), 'number')
})

test('bootstrap by team resamples whole teams, never single battles', () => {
  const rows = []
  for (let team = 0; team < 12; team++) for (let g = 0; g < 5; g++) rows.push({ team, v: team })
  const seen = []
  const [lo, hi] = bootstrapByTeam(rows, (sample) => { seen.push(sample); return sample.reduce((s, r) => s + r.v, 0) / sample.length }, { reps: 50, rand: seededRandom(3) })
  assert.ok(lo <= hi)
  for (const sample of seen) {
    assert.equal(sample.length % 5, 0) // teams enter with all their 5 battles or not at all
    const counts = new Map()
    for (const r of sample) counts.set(r.team, (counts.get(r.team) ?? 0) + 1)
    for (const c of counts.values()) assert.equal(c % 5, 0)
  }
})

test('seeded random is reproducible and different seeds differ', () => {
  const a = seededRandom(5), b = seededRandom(5), c = seededRandom(6)
  const run = (r) => Array.from({ length: 4 }, r)
  assert.deepEqual(run(a), run(b))
  assert.notDeepEqual(run(seededRandom(5)), run(c))
})
