#!/usr/bin/env node
/**
 * Trains AUTO_WEIGHTS to win more with Auto, measured through gym-gauntlet.mjs (the game's own encounters,
 * production Auto limits). Evolutionary search on a TRAIN split (even-indexed leaders, TRAIN_SEEDS) over several
 * team suites; the result is judged on a HELD-OUT split (odd-indexed leaders, VAL_SEEDS) with a paired sign test,
 * so weights that only memorised the training battles are not recommended.
 *
 * With --teams N the suites are N random rosters (gym-gauntlet --team-seed 100..) and the held-out judgement uses
 * --val-teams M DIFFERENT rosters (seeds 1000..), so a recommendation means "better on teams it never saw".
 * Every battle runs with --det (opponent search bounded by evaluation count, not wall-clock), so a result does not
 * depend on machine load and the same weights always score the same.
 *
 * Usage: node scripts/pokemon-battle/tune-arena.mjs [--rounds 6] [--lambda 8] [--procs 12] [--shards 14]
 *          [--teams 12 --val-teams 16] [--margin 1] [--resume] [--real-team file.json] [--out dir] [--keys a,b,c] [--seed 1]
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AUTO_WEIGHTS } from '../../src/pages/BattlePage/engine/autoWeights.mjs'

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
const ROUNDS = Number(arg('rounds', 6))
const LAMBDA = Number(arg('lambda', 8))
const PROCS = Number(arg('procs', 12))
const TEAMS = Number(arg('teams', 0))
const VAL_TEAMS = Number(arg('val-teams', TEAMS))
const MARGIN = Number(arg('margin', 1))
const RESUME = process.argv.includes('--resume')
const SHARDS = Number(arg('shards', TEAMS ? 1 : 14))
const OUT = arg('out', 'tmp-tune-arena')
const REAL_TEAM = arg('real-team', '.playwright-mcp/real-team-only.json')
const KEYS = arg('keys', Object.keys(AUTO_WEIGHTS).join(',')).split(',')
const TRAIN_SEEDS = TEAMS ? [11] : [11, 23]
const VAL_SEEDS = TEAMS ? [101] : [101, 211, 307]
const FIXED_SUITES = [
  { name: 'real-L33', args: ['--team', REAL_TEAM, '--level', '33'], needs: REAL_TEAM },
  { name: 'user-species-L40', args: ['--profile', 'real', '--species', '306,937,384,130', '--level', '40'] },
  { name: 'balanced-L45', args: ['--profile', 'real', '--species', '143,65,68,94,6,130', '--level', '45'] },
  { name: 'starters-L36', args: ['--profile', 'real', '--species', '9,25,6,3,131,149', '--level', '36'] },
].filter((s) => !s.needs || existsSync(s.needs))
const teamSuites = (from, n) => Array.from({ length: n }, (_, i) => ({ name: `team${from + i}`, args: ['--team-seed', String(from + i)] }))
/** 'even' = the training split, 'odd' = the held-out split (different leaders, seeds and, in --teams mode, different rosters). */
const suitesFor = (subset) => (TEAMS ? (subset === 'even' ? teamSuites(100, TEAMS) : teamSuites(1000, VAL_TEAMS)) : FIXED_SUITES)
mkdirSync(OUT, { recursive: true })

// ---- tiny deterministic RNG so a search can be repeated ----
let rngState = Number(arg('seed', 1)) >>> 0
const rand = () => { rngState = (rngState + 0x6d2b79f5) >>> 0; let t = rngState; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand())

// ---- process pool ----
let running = 0
const waiting = []
const slot = () => new Promise((res) => { if (running < PROCS) { running++; res() } else waiting.push(res) })
const free = () => { const next = waiting.shift(); if (next) next(); else running-- }
let jobId = 0
async function runJob(weightsFile, suite, seed, subset, shard) {
  await slot()
  const out = join(OUT, `r${jobId++}.json`)
  try {
    // a worker the OS killed is retried; a battle that errors would otherwise count as a silent loss, so it fails the run instead
    for (let attempt = 1; ; attempt++) {
      try {
        await new Promise((res, rej) => {
          const p = spawn('node', ['scripts/pokemon-battle/gym-gauntlet.mjs', ...suite.args, '--policy', 'auto', '--seed', String(seed), '--subset', subset,
            '--shard', `${shard}/${SHARDS}`, '--weights', weightsFile, '--out', out, '--det', '--quiet'], { stdio: 'ignore' })
          p.on('exit', (c) => (c === 0 ? res() : rej(new Error(`gauntlet ${suite.name} exit ${c}`))))
        })
        break
      } catch (e) { if (attempt >= 3) throw e; log(`retry ${attempt} after: ${e.message}`) }
    }
    const results = JSON.parse(readFileSync(out, 'utf8')).results
    const broken = results.find((r) => r.error || r.blocked)
    if (broken) throw new Error(`gauntlet ${suite.name} ${broken.id}: ${broken.error ?? broken.blocked}`)
    return results.map((r) => ({ key: `${suite.name}|${seed}|${r.id}`, suite: suite.name, kind: r.kind, win: r.winner === 0 ? 1 : 0, edge: r.edge ?? -1 }))
  } finally { free() }
}
const cache = new Map()
/** Every battle of one weight set on one split: a Map key -> { win, edge, suite }. */
async function evaluate(weights, subset, seeds) {
  const id = `${JSON.stringify(weights)}|${subset}|${seeds}`
  if (cache.has(id)) return cache.get(id)
  const wf = join(OUT, `w${cache.size}.json`)
  writeFileSync(wf, JSON.stringify(weights))
  const jobs = []
  for (const suite of suitesFor(subset)) for (const seed of seeds) for (let k = 0; k < SHARDS; k++) jobs.push(runJob(wf, suite, seed, subset, k))
  const rows = (await Promise.all(jobs)).flat()
  const map = new Map(rows.map((r) => [r.key, r]))
  cache.set(id, map)
  return map
}
const score = (map) => {
  let wins = 0, edge = 0
  for (const r of map.values()) { wins += r.win; edge += r.edge }
  return { n: map.size, wins, edge: +edge.toFixed(2), obj: wins + 0.5 * edge }
}
const bySuite = (map) => {
  const out = {}
  for (const r of map.values()) { const s = (out[r.suite] ??= { n: 0, w: 0 }); s.n++; s.w += r.win }
  const entries = Object.entries(out)
  return entries.length > 6 ? `(${entries.length} teams)` : entries.map(([k, v]) => `${k} ${v.w}/${v.n}`).join(', ')
}
/** Win rate of every suite, for the team-level comparison. */
const perSuite = (map) => {
  const out = {}
  for (const r of map.values()) { const s = (out[r.suite] ??= { n: 0, w: 0 }); s.n++; s.w += r.win }
  return out
}

const original = { ...AUTO_WEIGHTS }
const base = { ...AUTO_WEIGHTS }
const lower = Object.fromEntries(KEYS.map((k) => [k, original[k] * 0.25]))
const upper = Object.fromEntries(KEYS.map((k) => [k, original[k] * 4]))
function log(...a) { console.log(new Date().toISOString().slice(11, 19), ...a) }
// the blend between worst-case and average reply is a weight in [0, 1]; scaling it past 1 would invert the average's sign
if ('minimaxWorst' in upper) upper.minimaxWorst = Math.min(upper.minimaxWorst, 1)

log(`suites: ${suitesFor('even').map((s) => s.name).join(', ')}; keys ${KEYS.length}; rounds ${ROUNDS} x lambda ${LAMBDA}; procs ${PROCS}; margin ${MARGIN}`)
const STATE = join(OUT, 'state.json')
let best = base, bestTrain, startTrain, sigma = 0.3, firstRound = 1
if (RESUME && existsSync(STATE)) {
  const st = JSON.parse(readFileSync(STATE, 'utf8'))
  ;({ best, bestTrain, startTrain, sigma, rngState } = st)
  firstRound = st.round + 1
  log(`RESUME after round ${st.round}: incumbent ${JSON.stringify(bestTrain)}`)
} else {
  bestTrain = score(await evaluate(best, 'even', TRAIN_SEEDS))
  startTrain = bestTrain
  log('BASE train', JSON.stringify(bestTrain), bySuite(await evaluate(best, 'even', TRAIN_SEEDS)))
}
for (let round = firstRound; round <= ROUNDS; round++) {
  const candidates = Array.from({ length: LAMBDA }, () => {
    const cand = { ...best }
    const count = 3 + Math.floor(rand() * 4)
    for (let i = 0; i < count; i++) {
      const k = KEYS[Math.floor(rand() * KEYS.length)]
      cand[k] = +Math.min(upper[k], Math.max(lower[k], cand[k] * Math.exp(sigma * gauss()))).toFixed(3)
    }
    return cand
  })
  // Evaluate one weight set at a time: cache.size names its file only after the
  // evaluation completes. Concurrent evaluations would overwrite that same file.
  const scored = []
  for (const c of candidates) scored.push({ c, s: score(await evaluate(c, 'even', TRAIN_SEEDS)) })
  scored.sort((a, b) => b.s.obj - a.s.obj)
  const top = scored[0]
  log(`round ${round}: best candidate obj ${top.s.obj.toFixed(1)} (wins ${top.s.wins}/${top.s.n}) vs incumbent ${bestTrain.obj.toFixed(1)}`)
  if (top.s.obj > bestTrain.obj + MARGIN) { best = top.c; bestTrain = top.s; log('  ACCEPTED'); sigma = Math.max(0.12, sigma * 0.92) } else sigma = Math.min(0.45, sigma * 1.08)
  writeFileSync(join(OUT, 'best-weights.json'), JSON.stringify(best, null, 1))
  writeFileSync(STATE, JSON.stringify({ round, best, bestTrain, startTrain, sigma, rngState }))
}

// ---- held-out judgement: paired, same battles, base vs tuned ----
log('validating on held-out leaders and seeds…')
const valBase = await evaluate(base, 'odd', VAL_SEEDS)
const valBest = await evaluate(best, 'odd', VAL_SEEDS)
let onlyTuned = 0, onlyBase = 0
for (const [key, r] of valBest) { const b = valBase.get(key); if (!b) continue; if (r.win && !b.win) onlyTuned++; else if (!r.win && b.win) onlyBase++ }
const z = (onlyTuned - onlyBase) / Math.sqrt(Math.max(1, onlyTuned + onlyBase))
const sb = score(valBase), st = score(valBest)
// Battles of one roster are not independent, so the battle-level z overstates certainty. The roster is the real unit:
// compare the win rate of each held-out roster and require the mean per-roster gain to clear a t-test as well.
const psB = perSuite(valBase), psT = perSuite(valBest)
const deltas = Object.keys(psB).map((k) => psT[k].w / psT[k].n - psB[k].w / psB[k].n)
const dMean = deltas.reduce((a, b) => a + b, 0) / Math.max(1, deltas.length)
const dSd = Math.sqrt(deltas.reduce((a, b) => a + (b - dMean) ** 2, 0) / Math.max(1, deltas.length - 1))
const tTeam = deltas.length > 1 && dSd > 0 ? dMean / (dSd / Math.sqrt(deltas.length)) : 0
const verdict = onlyTuned > onlyBase && z >= 1.64 && st.edge >= sb.edge && (!TEAMS || (dMean > 0 && tTeam >= 1.75))
log('TRAIN  base', JSON.stringify(startTrain), '->', JSON.stringify(bestTrain))
log('HELD-OUT base', JSON.stringify(sb), bySuite(valBase))
log('HELD-OUT tuned', JSON.stringify(st), bySuite(valBest))
log(`paired: tuned-only wins ${onlyTuned}, base-only wins ${onlyBase}, z=${z.toFixed(2)} -> ${verdict ? 'RECOMMENDED' : 'NOT recommended'}`)
if (TEAMS) log(`per-roster win-rate change: mean ${(100 * dMean).toFixed(2)} pts, t=${tTeam.toFixed(2)} over ${deltas.length} rosters; improved ${deltas.filter((d) => d > 0).length}, worse ${deltas.filter((d) => d < 0).length}, same ${deltas.filter((d) => d === 0).length}; worst roster ${(100 * Math.min(...deltas)).toFixed(1)} pts`)
const changed = Object.fromEntries(KEYS.filter((k) => best[k] !== original[k]).map((k) => [k, [original[k], best[k]]]))
log('changed weights', JSON.stringify(changed))
writeFileSync(join(OUT, 'result.json'), JSON.stringify({ verdict, train: { base: startTrain, tuned: bestTrain }, heldOut: { base: sb, tuned: st, onlyTuned, onlyBase, z, rosterMeanGain: dMean, rosterT: tTeam, rosterDeltas: deltas }, weights: best }, null, 1))
