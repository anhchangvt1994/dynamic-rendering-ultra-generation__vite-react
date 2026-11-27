#!/usr/bin/env node
/**
 * Coordinate-search tuner for AUTO_WEIGHTS against the real gym gauntlet (realistic trained team).
 * Trains on even-indexed leaders, validates on odd-indexed ones, and only reports weights that improve BOTH.
 * Usage: node tune-gauntlet.mjs [--keys a,b,c] [--rounds 1] [--workers 5]
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AUTO_WEIGHTS } from '../../src/pages/BattlePage/engine/autoWeights.mjs'

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
const WORKERS = Number(arg('workers', 5))
const KEYS = (arg('keys', 'moveDmgScale,moveKoMin,moveSetupBase,moveHealUrgent,moveProtectThreat,posCover,posMeleeProgress,riskScale,riskLethalPenalty,evalHp,evalAlive,evalSwitchPenalty,minimaxWorst,evalType,posTankCol0')).split(',')
const dir = mkdtempSync(join(tmpdir(), 'tune-gauntlet-'))
let n = 0

function evaluate(weights, subset) {
  const id = n++
  const wf = join(dir, `w${id}.json`)
  writeFileSync(wf, JSON.stringify(weights))
  return Promise.all(Array.from({ length: WORKERS }, (_, k) => new Promise((res, rej) => {
    const out = join(dir, `o${id}-${k}.json`)
    const p = spawn('node', ['scripts/pokemon-battle/gym-gauntlet.mjs', '--profile', 'real', '--level', '60', '--policy', 'auto', '--subset', subset, '--shard', `${k}/${WORKERS}`, '--weights', wf, '--out', out, '--quiet'], { stdio: 'ignore' })
    p.on('exit', (c) => (c === 0 ? res(JSON.parse(readFileSync(out, 'utf8')).results) : rej(new Error(`shard ${k} exit ${c}`))))
  }))).then((parts) => {
    const all = parts.flat()
    const wins = all.filter((r) => r.winner === 0).length
    const edge = all.reduce((s, r) => s + (r.edge ?? -1), 0)
    return { n: all.length, wins, edge: +edge.toFixed(2), obj: wins + 0.5 * edge }
  })
}

const best = { ...AUTO_WEIGHTS }
let trainBest = await evaluate(best, 'even')
const valBase = await evaluate(best, 'odd')
console.log('BASE train', trainBest, 'val', valBase)
for (const k of KEYS) {
  const orig = best[k]
  for (const mult of [0.7, 1.4]) {
    const cand = { ...best, [k]: +(orig * mult).toFixed(3) }
    const r = await evaluate(cand, 'even')
    console.log(`  ${k} x${mult} -> train wins ${r.wins}/${r.n} obj ${r.obj.toFixed(1)} (best ${trainBest.obj.toFixed(1)})`)
    if (r.obj > trainBest.obj + 0.5) { trainBest = r; best[k] = cand[k]; console.log(`IMPROVED ${k}: ${orig} -> ${cand[k]}`) }
  }
}
const valTuned = await evaluate(best, 'odd')
console.log('TUNED train', trainBest, 'val', valTuned)
console.log('VAL', valTuned.obj > valBase.obj ? 'IMPROVED' : 'NOT improved', 'WEIGHTS', JSON.stringify(best))
