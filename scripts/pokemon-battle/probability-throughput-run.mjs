import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { PILOT, pilotJobs, measureBattle } from './probability-throughput.mjs'
import { teamFor } from './item-pilot.mjs'
import { loadPlayerSeed } from './player-fixture.mjs'
import { BATTLE_POLICY_VERSION } from '../../src/pages/BattlePage/session/livePolicy.mjs'

if (!isMainThread) {
  const learnsets = loadPlayerSeed()
  parentPort.on('message', job => {
    try { parentPort.postMessage({ row: measureBattle(job, teamFor(job.teamId, learnsets)) }) }
    catch (e) { parentPort.postMessage({ error: e.stack ?? String(e) }) }
  })
} else {
  const out = process.argv[2]
  if (!out) throw Error('New output directory required')
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const hash = x => createHash('sha256').update(x).digest('hex')
  const sources = () => {
    const all = []
    const walk = dir => { for (const d of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, d.name); if (d.isDirectory()) walk(p); else if (/\.(mjs|json)$/.test(d.name) && !d.name.endsWith('.test.mjs')) all.push(p) } }
    walk(join(root, 'src/pages'))
    walk(join(root, 'scripts/pokemon-battle'))
    return hash(Buffer.concat(all.sort().flatMap(p => [Buffer.from(p.slice(root.length)), readFileSync(p)])))
  }
  const sourceHash = sources(), seedPath = join(root, 'supabase/seed/pokemon_build_v1.sql'), seedHash = hash(readFileSync(seedPath))
  const learnsets = loadPlayerSeed()
  for (const id of PILOT.teams) teamFor(id, learnsets)
  const jobs = pilotJobs()
  mkdirSync(resolve(out))
  const manifest = { status: 'running', purpose: 'throughput-only; not quality evaluation', protocol: PILOT, protocolHash: hash(JSON.stringify(PILOT)), sourceHash, seedHash, head: execFileSync('git', ['rev-parse','HEAD'], { cwd: root, encoding: 'utf8' }).trim(), policyVersion: BATTLE_POLICY_VERSION, node: process.version, startedAt: new Date().toISOString(), workers: PILOT.workers }
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest,null,2))
  const workers = [], rows = [], start = performance.now()
  let cursor = 0, stopped = false
  const stop = async error => {
    if (stopped) return
    stopped = true; clearTimeout(timer)
    await Promise.all(workers.map(w => w.terminate()))
    try {
      if (error) throw Error(error)
      if (sourceHash !== sources() || seedHash !== hash(readFileSync(seedPath))) throw Error('Source changed during pilot')
      if (rows.length !== jobs.length || new Set(rows.map(r => `${r.teamId}:${r.gymId}:${r.index}`)).size !== jobs.length) throw Error('Incomplete or duplicate pilot')
      if (rows.some(r => r.policyVersion !== BATTLE_POLICY_VERSION)) throw Error('Policy mismatch')
      const sorted = rows.map(r => r.ms).sort((a,b) => a-b), elapsedMs = performance.now() - start
      const report = { purpose: manifest.purpose, battles: rows.length, elapsedMs, meanBattleMs: sorted.reduce((a,b) => a+b,0)/sorted.length, p95BattleMs: sorted[Math.ceil(.95*sorted.length)-1], maxBattleMs: sorted.at(-1), observedBattlesPerSecond: rows.length/(elapsedMs/1000), outcomeCounts: Object.fromEntries([0,1,'draw','timeout'].map(w => [w,rows.filter(r => r.winner === w).length])) }
      writeFileSync(join(out, 'report.json'),JSON.stringify(report,null,2)); manifest.status='complete'; console.log(JSON.stringify(report))
    } catch(e) { manifest.status='incomplete'; manifest.error=e.message; process.exitCode=1; console.error(e.message) }
    manifest.finishedAt=new Date().toISOString(); writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2))
  }
  const timer=setTimeout(() => void stop('20 minute wall budget exceeded'),PILOT.maxMs)
  for(let i=0;i<PILOT.workers;i++) {
    const w=new Worker(new URL(import.meta.url), { execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 512 }, env: { ...process.env, OMP_NUM_THREADS:'1', MKL_NUM_THREADS:'1', OPENBLAS_NUM_THREADS:'1', NUMEXPR_NUM_THREADS:'1' } })
    workers.push(w)
    w.on('message', m => {
      if(stopped) return
      if(m.error) { void stop(m.error); return }
      rows.push(m.row); appendFileSync(join(out,'battles.jsonl'),JSON.stringify(m.row)+'\n')
      if(rows.length===jobs.length) { void stop(); return }
      if(cursor<jobs.length) w.postMessage(jobs[cursor++])
    })
    w.on('error',e => void stop(e.stack ?? String(e)))
    w.on('exit',code => { if(!stopped) void stop(`Unexpected worker exit ${code}`) })
    if(cursor<jobs.length) w.postMessage(jobs[cursor++])
  }
}
