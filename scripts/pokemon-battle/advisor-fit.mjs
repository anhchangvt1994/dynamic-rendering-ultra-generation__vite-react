#!/usr/bin/env node
/**
 * Fits the Team Advisor's win-rate formula (a small logistic regression over advisor/features.mjs) on simulated
 * battles and judges it on teams it never saw. model.json is written ONLY when the release gate passes:
 * AUC >= 0.75, calibration gap <= 0.08, Brier gain >= 0.15 over always guessing the base rate.
 *
 * Usage: node scripts/pokemon-battle/advisor-fit.mjs --train train.jsonl --test test.jsonl [--out src/pages/BattlePage/advisor/model.json]
 * Each line of the .jsonl files: { "features": number[], "win": 0 | 1, ... } as written by advisor-dataset.mjs.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const GATE = { auc: 0.75, calibrationGap: 0.08, brierGain: 0.15 }

const sigmoid = (x) => 1 / (1 + Math.exp(-x))
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

/** Area under the ROC curve (rank-sum with ties averaged); 0.5 when only one class is present. */
export function auc(scores, labels) {
  const order = scores.map((s, i) => [s, i]).sort((a, b) => a[0] - b[0])
  const rank = new Array(scores.length)
  for (let i = 0; i < order.length; ) {
    let j = i
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++
    for (let k = i; k <= j; k++) rank[order[k][1]] = (i + j) / 2 + 1
    i = j + 1
  }
  const pos = labels.filter((y) => y === 1).length
  const neg = labels.length - pos
  if (!pos || !neg) return 0.5
  const sumPos = labels.reduce((s, y, i) => s + (y === 1 ? rank[i] : 0), 0)
  return (sumPos - (pos * (pos + 1)) / 2) / (pos * neg)
}

/** Largest |mean prediction - observed win rate| over 10% bins that hold at least `minBin` battles. */
export function calibrationGap(pred, y, { minBin = 30 } = {}) {
  const bins = Array.from({ length: 10 }, () => ({ p: [], y: [] }))
  pred.forEach((p, i) => {
    const b = bins[Math.min(9, Math.floor(p * 10))]
    b.p.push(p)
    b.y.push(y[i])
  })
  return bins.filter((b) => b.p.length >= minBin).reduce((gap, b) => Math.max(gap, Math.abs(mean(b.p) - mean(b.y))), 0)
}

const brier = (pred, y) => mean(pred.map((p, i) => (p - y[i]) ** 2))
/** 1 - Brier(model) / Brier(constant base rate): how much better than always guessing the average. */
export const brierGain = (pred, y, baseRate) => 1 - brier(pred, y) / brier(new Array(y.length).fill(baseRate), y)

export const passesGate = (m) => m.auc >= GATE.auc && m.calibrationGap <= GATE.calibrationGap && m.brierGain >= GATE.brierGain

/** [[p5, p95], ...] of every column: the region the formula was trained on. */
export function percentileRange(X, lo = 0.05, hi = 0.95) {
  return X[0].map((_, k) => {
    const col = X.map((r) => r[k]).sort((a, b) => a - b)
    const at = (q) => col[Math.round(q * (col.length - 1))]
    return [at(lo), at(hi)]
  })
}

export const predictRow = (model, row) => sigmoid(model.intercept + model.weights.reduce((s, w, k) => s + (w * (row[k] - model.mean[k])) / model.scale[k], 0))

/** Solves A x = b (Gaussian elimination with partial pivoting). */
function solve(A, b) {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    const d = M[c][c] || 1e-12
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / d
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-12))
}

/** Ridge logistic regression by Newton / IRLS on standardised features. Returns { intercept, weights, mean, scale } (weights are on the standardised scale). */
export function fitLogistic(X, y, { l2 = 1e-3, iters = 60 } = {}) {
  const d = X[0].length
  const mu = Array.from({ length: d }, (_, k) => mean(X.map((r) => r[k])))
  const sd = Array.from({ length: d }, (_, k) => Math.sqrt(mean(X.map((r) => (r[k] - mu[k]) ** 2))) || 1)
  const Z = X.map((r) => [1, ...r.map((v, k) => (v - mu[k]) / sd[k])])
  let beta = new Array(d + 1).fill(0)
  for (let it = 0; it < iters; it++) {
    const p = Z.map((z) => sigmoid(z.reduce((s, v, k) => s + v * beta[k], 0)))
    const g = new Array(d + 1).fill(0)
    const H = Array.from({ length: d + 1 }, () => new Array(d + 1).fill(0))
    Z.forEach((z, i) => {
      const w = Math.max(p[i] * (1 - p[i]), 1e-6)
      for (let a = 0; a <= d; a++) {
        g[a] += z[a] * (y[i] - p[i])
        for (let b = 0; b <= d; b++) H[a][b] += w * z[a] * z[b]
      }
    })
    for (let a = 1; a <= d; a++) {
      g[a] -= l2 * beta[a]
      H[a][a] += l2
    }
    const step = solve(H, g)
    beta = beta.map((v, k) => v + step[k])
    if (Math.max(...step.map(Math.abs)) < 1e-8) break
  }
  return { intercept: beta[0], weights: beta.slice(1), mean: mu, scale: sd }
}

export function validatePopulation(train, test) {
  const collect = (rows) => {
    const teams = new Map()
    for (const row of rows) {
      if (!Number.isInteger(row.teamSeed) || typeof row.gymId !== 'string' || !row.gymId) throw Error('missing team/opponent identity')
      if (!Array.isArray(row.features) || row.features.length !== 8 || !row.features.every(Number.isFinite) || ![0, 1].includes(row.win)) throw Error('invalid feature vector or outcome')
      const opponents = teams.get(row.teamSeed) ?? new Set()
      if (opponents.has(row.gymId)) throw Error('duplicate team/opponent observation')
      opponents.add(row.gymId)
      teams.set(row.teamSeed, opponents)
    }
    return teams
  }
  const trained = collect(train)
  const heldout = collect(test)
  if (!trained.size) throw Error('empty training population')
  for (const id of heldout.keys()) if (trained.has(id)) throw Error('train/test team overlap')
  if (heldout.size < 24) throw Error('need at least 24 independent test teams')
  for (const opponents of heldout.values()) if (opponents.size < 52) throw Error('need at least 52 distinct opponents per test team')
}

const readJsonl = (file) =>
  readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))

async function main() {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
  const train = readJsonl(arg('train'))
  const test = readJsonl(arg('test'))
  validatePopulation(train, test)
  const out = arg('out', 'src/pages/BattlePage/advisor/model.json')
  const { FEATURES } = await import('../../src/pages/BattlePage/advisor/features.mjs')
  const { expandFeatures, expandedNames } = await import('../../src/pages/BattlePage/advisor/basis.mjs')
  const basis = arg('basis', 'linear')
  if (!['linear', 'quadratic'].includes(basis)) throw new Error('unknown basis')
  const names = expandedNames(FEATURES, basis)
  const rawX = train.map((r) => r.features)
  const X = rawX.map((r) => expandFeatures(r, basis))
  const y = train.map((r) => r.win)
  const fit = fitLogistic(X, y, { l2: Number(arg('l2', 1)) })
  const pred = test.map((r) => predictRow(fit, expandFeatures(r.features, basis)))
  const yt = test.map((r) => r.win)
  const baseRate = mean(y)
  const metrics = {
    auc: +auc(pred, yt).toFixed(4),
    calibrationGap: +calibrationGap(pred, yt).toFixed(4),
    brierGain: +brierGain(pred, yt, baseRate).toFixed(4),
    baseRate: +baseRate.toFixed(4),
    trainBattles: train.length,
    testBattles: test.length,
  }
  console.log('metrics (held-out teams):', JSON.stringify(metrics))
  console.log('standardised weights:', names.map((f, k) => `${f} ${fit.weights[k].toFixed(3)}`).join(', '))
  for (let b = 0; b < 10; b++) {
    const idx = pred.map((p, i) => i).filter((i) => Math.min(9, Math.floor(pred[i] * 10)) === b)
    if (idx.length) console.log(`  bin ${b * 10}-${b * 10 + 10}%: n=${idx.length} predicted ${(100 * mean(idx.map((i) => pred[i]))).toFixed(1)}% actual ${(100 * mean(idx.map((i) => yt[i]))).toFixed(1)}%`)
  }
  if (!passesGate(metrics)) {
    console.log(`GATE FAILED (need auc >= ${GATE.auc}, calibrationGap <= ${GATE.calibrationGap}, brierGain >= ${GATE.brierGain}); model.json NOT written`)
    process.exit(2)
  }
  writeFileSync(out, JSON.stringify({ version: 1, features: FEATURES, basis, expandedFeatures: names, ...fit, range: percentileRange(rawX), metrics }, null, 1))
  console.log('GATE PASSED; wrote', out)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
