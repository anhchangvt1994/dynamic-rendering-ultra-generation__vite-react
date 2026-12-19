/** Statistics shared by the win-probability comparison. Pure functions; every random draw takes an injected generator. */
import { calibrationGap } from './advisor-fit.mjs'

/** Small deterministic generator (mulberry32) so a comparison can be repeated exactly. */
export function seededRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Wilson score interval for `wins` of `n`. No data = no claim: [0, 1]. */
export function wilson(wins, n, z = 1.96) {
  if (!n) return [0, 1]
  const p = wins / n
  const denom = 1 + (z * z) / n
  const centre = (p + (z * z) / (2 * n)) / denom
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom
  return [Math.max(0, centre - half), Math.min(1, centre + half)]
}

/** Mean of a Beta posterior: a prior probability worth `strength` simulated battles, updated by `wins` of `n` real simulations. */
export function posteriorMean(prior, strength, wins, n) {
  const total = strength + n
  return total === 0 ? prior : (prior * strength + wins) / total
}

const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))]

/**
 * The calibration gap a PERFECTLY calibrated predictor would still show with these predictions and bin sizes:
 * outcomes are drawn from the predictions themselves. A gap within this range says nothing about the model.
 */
export function noiseFloor(pred, { reps = 200, minBin = 30, rand = Math.random } = {}) {
  const gaps = []
  for (let r = 0; r < reps; r++) {
    const y = pred.map((p) => (rand() < p ? 1 : 0))
    gaps.push(calibrationGap(pred, y, { minBin }))
  }
  gaps.sort((a, b) => a - b)
  return { median: quantile(gaps, 0.5), p90: quantile(gaps, 0.9), p95: quantile(gaps, 0.95), reps }
}

/** 95% percentile interval of `metric(sample)` when whole teams (rows sharing `row.team`) are resampled with replacement. */
export function bootstrapByTeam(rows, metric, { reps = 500, rand = Math.random } = {}) {
  const teams = new Map()
  for (const row of rows) {
    const list = teams.get(row.team) ?? []
    list.push(row)
    teams.set(row.team, list)
  }
  const groups = [...teams.values()]
  const values = []
  for (let r = 0; r < reps; r++) {
    const sample = []
    for (let i = 0; i < groups.length; i++) sample.push(...groups[Math.floor(rand() * groups.length)])
    values.push(metric(sample))
  }
  values.sort((a, b) => a - b)
  return [quantile(values, 0.025), quantile(values, 0.975)]
}

/**
 * 95% interval of mean Brier(a) - mean Brier(b) over the SAME outcomes (rows aligned by index), resampling whole teams.
 * Above zero means b is the better predictor.
 */
export function pairedBrierDifference(rowsA, rowsB, { reps = 1000, rand = Math.random } = {}) {
  if (rowsA.length !== rowsB.length) throw new Error('paired rows must be the same outcomes')
  const merged = rowsA.map((r, i) => ({ team: r.team, d: (r.pred - r.y) ** 2 - (rowsB[i].pred - rowsB[i].y) ** 2 }))
  return bootstrapByTeam(merged, (s) => s.reduce((a, r) => a + r.d, 0) / s.length, { reps, rand })
}
