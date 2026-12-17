#!/usr/bin/env node
/**
 * Scores the win-probability candidates A-G of docs/superpowers/specs/2026-12-16-win-probability-v2-design.md.
 *
 *   node scripts/pokemon-battle/advisor-v2-compare.mjs --train DIR --test DIR [--out result.json]            final run (score TEST once)
 *   node scripts/pokemon-battle/advisor-v2-compare.mjs --train DIR --dry [--out result.json]                 code check on TRAIN teams only
 *
 * Every parameter (ridge, opponent-effect ridge, k) is chosen on TRAIN by team-grouped cross-validation; TEST is never used for a choice.
 * --dry holds out the last quarter of the TRAIN teams as a pseudo-test with MC seeds 0-1 and outcome seed 2: it checks that the code
 * runs and the numbers are sane. Nothing is decided from a dry run.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fitLogistic, predictRow, auc, calibrationGap, brierGain, GATE, passesGate } from './advisor-fit.mjs'
import { expandFeatures } from '../../src/pages/BattlePage/advisor/basis.mjs'
import { bootstrapByTeam, noiseFloor, posteriorMean, seededRandom } from './advisor-stats.mjs'
import { expandSeeds, fitGymEffects, fitIsotonic, fitPlatt, groupedFolds, logit, sigmoid } from './advisor-v2-models.mjs'

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const clampP = (p) => Math.min(1 - 1e-6, Math.max(1e-6, p))

export function loadPairs(dir) {
  return readdirSync(dir).filter((f) => /^team-\d+\.jsonl$/.test(f)).sort()
    .flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => ({ ...JSON.parse(l) })))
    .map((p) => ({ ...p, team: p.teamSeed }))
}

export function assertDisjointTeams(train, test) {
  const seen = new Set(train.map((p) => p.team))
  if (test.some((p) => seen.has(p.team))) throw new Error('train/test team overlap')
}

const fitPairs = (pairs, { basis, l2, seeds }) => {
  const rows = expandSeeds(pairs).filter((r) => r.seedIndex < seeds)
  return fitLogistic(rows.map((r) => expandFeatures(r.features, basis)), rows.map((r) => r.win), { l2 })
}
const predictPairs = (fit, basis, pairs) => pairs.map((p) => predictRow(fit, expandFeatures(p.features, basis)))
const logLoss = (pairs, preds) => mean(pairs.map((p, i) => { const q = clampP(preds[i]); const w = p.wins.reduce((a, b) => a + b, 0); return -(w * Math.log(q) + (p.wins.length - w) * Math.log(1 - q)) / p.wins.length }))
const brierOf = (pairs, preds) => mean(pairs.flatMap((p, i) => p.wins.map((w) => (preds[i] - w) ** 2)))

/** Out-of-fold predictions of a base model (grouped by team). */
function oofBase(pairs, opts, k = 5) {
  const folds = groupedFolds(pairs, k)
  const out = new Array(pairs.length)
  for (const held of folds) {
    const heldSet = new Set(held)
    const fit = fitPairs(pairs.filter((_, i) => !heldSet.has(i)), opts)
    for (const i of held) out[i] = predictRow(fit, expandFeatures(pairs[i].features, opts.basis))
  }
  return out
}

function chooseL2(pairs, basis, grid = [0.1, 1, 10, 100, 1000]) {
  const scored = grid.map((l2) => ({ l2, loss: logLoss(pairs, oofBase(pairs, { basis, l2, seeds: 99 })) }))
  return scored.reduce((a, b) => (b.loss < a.loss ? b : a))
}

/** Second stage (recalibration, opponent effects) fitted on out-of-fold scores, itself cross-fitted so its own score is honest. */
function crossFit(pairs, scores, fitStage, k = 5) {
  const folds = groupedFolds(pairs, k)
  const out = new Array(pairs.length)
  for (const held of folds) {
    const heldSet = new Set(held)
    const keep = pairs.map((_, i) => i).filter((i) => !heldSet.has(i))
    const stage = fitStage(keep.map((i) => pairs[i]), keep.map((i) => scores[i]))
    for (const i of held) out[i] = stage(pairs[i], scores[i])
  }
  return out
}

const perSeed = (pairs, scores) => ({ s: pairs.flatMap((p, i) => p.wins.map(() => scores[i])), y: pairs.flatMap((p) => p.wins) })
const stageIsotonic = (pairs, scores) => { const { s, y } = perSeed(pairs, scores); const f = fitIsotonic(s, y); return (_, x) => f(x) }
const stagePlatt = (pairs, scores) => { const { s, y } = perSeed(pairs, scores); const f = fitPlatt(s, y); return (_, x) => f(x) }
const stageGym = (ridge) => (pairs, scores) => {
  const effects = fitGymEffects(pairs.map((p, i) => ({ gymId: p.gymId, pred: scores[i], wins: p.wins.reduce((a, b) => a + b, 0), n: p.wins.length })), { ridge })
  return (pair, x) => sigmoid(logit(x) + (effects[pair.gymId] ?? 0))
}

function chooseGymRidge(pairs, scores, grid = [1, 5, 20, 80]) {
  const scored = grid.map((ridge) => ({ ridge, loss: logLoss(pairs, crossFit(pairs, scores, stageGym(ridge))) }))
  return scored.reduce((a, b) => (b.loss < a.loss ? b : a))
}

/** k for the posterior mean: three rotations of 2 MC seeds + 1 outcome seed on TRAIN, using the out-of-fold prior. */
function chooseK(pairs, prior, grid = [0, 1, 2, 4, 8, 16, 32, 64]) {
  const usable = pairs.map((p, i) => ({ p, i })).filter(({ p }) => p.wins.length >= 3)
  const scored = grid.map((k) => {
    const errs = []
    for (const { p, i } of usable) for (const out of [0, 1, 2]) {
      const mc = [0, 1, 2].filter((s) => s !== out)
      const q = posteriorMean(prior[i], k, mc.reduce((a, s) => a + p.wins[s], 0), mc.length)
      errs.push((q - p.wins[out]) ** 2)
    }
    return { k, brier: mean(errs) }
  })
  return scored.reduce((a, b) => (b.brier < a.brier ? b : a))
}

let BOOT_REPS = 300
function score(name, rows, baseRate, extra = {}) {
  const pred = rows.map((r) => r.pred)
  const y = rows.map((r) => r.y)
  const metrics = (sample) => {
    const p = sample.map((r) => r.pred), yy = sample.map((r) => r.y)
    return { auc: auc(p, yy), gap: calibrationGap(p, yy), gain: brierGain(p, yy, baseRate), brier: mean(p.map((v, i) => (v - yy[i]) ** 2)) }
  }
  const m = metrics(rows)
  const boot = (key) => bootstrapByTeam(rows, (s) => metrics(s)[key], { reps: BOOT_REPS, rand: seededRandom(2026) })
  const floor = noiseFloor(pred, { reps: Math.min(200, BOOT_REPS), rand: seededRandom(77) })
  return {
    name, outcomes: rows.length, ...m,
    ci: { auc: boot('auc'), gap: boot('gap'), gain: boot('gain'), brier: boot('brier') },
    noiseFloorP90: floor.p90, noiseFloorMedian: floor.median,
    passesGate: passesGate({ auc: m.auc, calibrationGap: m.gap, brierGain: m.gain }),
    ...extra,
  }
}

export function runComparison({ train, test, mcSeeds, outcomeSeeds, mcSizes, bootReps = 300 }) {
  BOOT_REPS = bootReps
  const baseRate = mean(train.flatMap((p) => p.wins))
  const chosen = {}
  const trainOof = {}
  const full = {}

  // A: the current approach: linear, ridge 1, ONE seed per pair
  full.A = { fit: fitPairs(train, { basis: 'linear', l2: 1, seeds: 1 }), basis: 'linear' }
  // B: the same model on every seed (win rates)
  full.B = { fit: fitPairs(train, { basis: 'linear', l2: 1, seeds: 99 }), basis: 'linear' }
  trainOof.B = oofBase(train, { basis: 'linear', l2: 1, seeds: 99 })
  // C: quadratic basis, ridge by grouped CV
  chosen.C = chooseL2(train, 'quadratic')
  full.C = { fit: fitPairs(train, { basis: 'quadratic', l2: chosen.C.l2, seeds: 99 }), basis: 'quadratic' }
  trainOof.C = oofBase(train, { basis: 'quadratic', l2: chosen.C.l2, seeds: 99 })

  const testPred = {}
  for (const id of ['A', 'B', 'C']) testPred[id] = predictPairs(full[id].fit, full[id].basis, test)

  const stages = {}
  for (const base of ['B', 'C']) {
    for (const [tag, stage] of [['iso', stageIsotonic], ['platt', stagePlatt]]) {
      const id = `D-${tag}(${base})`
      stages[id] = { base, stage }
    }
  }
  chosen.gymRidge = chooseGymRidge(train, trainOof.C)
  stages['E'] = { base: 'C', stage: stageGym(chosen.gymRidge.ridge) }

  const trainStageScore = {}
  for (const [id, { base, stage }] of Object.entries(stages)) {
    const oof = crossFit(train, trainOof[base], stage)
    trainStageScore[id] = { brier: brierOf(train, oof), oof }
    const fitted = stage(train, trainOof[base])
    testPred[id] = test.map((p, i) => fitted(p, testPred[base][i]))
  }
  const offline = { B: { brier: brierOf(train, trainOof.B), oof: trainOof.B }, C: { brier: brierOf(train, trainOof.C), oof: trainOof.C }, ...trainStageScore }
  const bestOffline = Object.entries(offline).reduce((a, b) => (b[1].brier < a[1].brier ? b : a))[0]
  chosen.bestOffline = { id: bestOffline, trainBrier: offline[bestOffline].brier }
  chosen.k = chooseK(train, offline[bestOffline].oof)

  const outcomes = (p) => outcomeSeeds.map((s) => ({ team: p.team, y: p.wins[s] }))
  const rowsFor = (preds) => test.flatMap((p, i) => outcomes(p).map((o) => ({ ...o, pred: preds[i] })))
  const results = []
  const ids = ['A', 'B', 'C', ...Object.keys(stages)]
  for (const id of ids) results.push(score(id, rowsFor(testPred[id]), baseRate))
  for (const n of mcSizes) {
    const mc = (p) => mcSeeds.slice(0, n).reduce((a, s) => a + p.wins[s], 0)
    results.push(score(`F(n=${n})`, rowsFor(test.map((p) => mc(p) / n)), baseRate, { clientSims: n }))
    results.push(score(`G(n=${n},${bestOffline})`, rowsFor(test.map((p, i) => posteriorMean(testPred[bestOffline][i], chosen.k.k, mc(p), n))), baseRate, { clientSims: n }))
  }
  return { baseRate, chosen, bestOffline, results, trainPairs: train.length, testPairs: test.length }
}

const pct = (x) => (100 * x).toFixed(1)
export function table(report) {
  const head = '| Candidate | AUC | Gap (pts) | Brier gain | Brier | Gate | Gap noise p90 | Gap 95% CI | Brier 95% CI |\n|---|---|---|---|---|---|---|---|---|'
  const rows = report.results.map((r) => `| ${r.name} | ${r.auc.toFixed(3)} | ${pct(r.gap)} | ${pct(r.gain)}% | ${r.brier.toFixed(4)} | ${r.passesGate ? 'PASS' : 'fail'} | ${pct(r.noiseFloorP90)} | ${pct(r.ci.gap[0])}-${pct(r.ci.gap[1])} | ${r.ci.brier[0].toFixed(4)}-${r.ci.brier[1].toFixed(4)} |`)
  return [head, ...rows].join('\n')
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('advisor-v2-compare.mjs')) {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
  const dry = process.argv.includes('--dry')
  let train = loadPairs(arg('train'))
  let test, mcSeeds, outcomeSeeds, mcSizes
  if (dry) {
    const teams = [...new Set(train.map((p) => p.team))].sort((a, b) => a - b)
    const cut = new Set(teams.slice(Math.floor(teams.length * 0.75)))
    test = train.filter((p) => cut.has(p.team))
    train = train.filter((p) => !cut.has(p.team))
    mcSeeds = [0, 1]; outcomeSeeds = [2]; mcSizes = [2]
  } else {
    test = loadPairs(arg('test'))
    // amended design (2026-12-17): 8 seeds per TEST pair; 0-3 are the client-side simulations of F and G, 4-7 the held-out outcomes
    mcSeeds = [0, 1, 2, 3]; outcomeSeeds = [4, 5, 6, 7]; mcSizes = [4]
    if (!test.every((p) => p.wins.length === 8)) throw new Error('TEST pairs need 8 seeds each')
    if (new Set(test.map((p) => p.team)).size < 24) throw new Error('need at least 24 test teams')
    if ([...new Set(test.map((p) => p.team))].some((t) => test.filter((p) => p.team === t).length < 52)) throw new Error('every test team needs 52 opponents')
    if (train.some((p) => p.team > 920041)) train = train.filter((p) => p.team <= 920041)
  }
  assertDisjointTeams(train, test)
  const report = runComparison({ train, test, mcSeeds, outcomeSeeds, mcSizes })
  console.log(`train pairs ${report.trainPairs}, test pairs ${report.testPairs}, train base rate ${pct(report.baseRate)}%`)
  console.log(`chosen: C ridge ${report.chosen.C.l2}; opponent-effect ridge ${report.chosen.gymRidge.ridge}; prior for G = ${report.bestOffline}; k = ${report.chosen.k.k}`)
  console.log(`gate: AUC >= ${GATE.auc}, gap <= ${pct(GATE.calibrationGap)} pts, Brier gain >= ${pct(GATE.brierGain)}%`)
  console.log(table(report))
  if (arg('out')) writeFileSync(arg('out'), JSON.stringify(report, null, 1))
}
