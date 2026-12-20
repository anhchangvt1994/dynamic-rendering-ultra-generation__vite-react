import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { PROTOCOL, teamFor, evaluateCase, summarize } from './item-pilot.mjs'
import { loadPlayerSeed } from './player-fixture.mjs'
import { BATTLE_POLICY_VERSION } from '../../src/pages/BattlePage/session/livePolicy.mjs'

if (!isMainThread) {
  const learnsets = loadPlayerSeed()
  parentPort.on('message', job => {
    try { parentPort.postMessage({ row: evaluateCase({ ...job, team: teamFor(job.teamId, learnsets) }) }) }
    catch (e) { parentPort.postMessage({ error: e.stack ?? String(e) }) }
  })
} else {
  const out = process.argv[2]
  if (!out) throw Error('A new output directory is required')
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const hash = x => createHash('sha256').update(x).digest('hex')
  const sources = () => {
    const all = []
    const walk = dir => { for (const d of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, d.name); if (d.isDirectory()) walk(p); else if (/\.(mjs|json)$/.test(d.name) && !d.name.endsWith('.test.mjs')) all.push(p) } }
    walk(join(root, 'src/pages/BattlePage'))
    all.push(...['item-pilot.mjs', 'item-pilot-run.mjs', 'random-team.mjs', 'player-fixture.mjs'].map(p => join(root, 'scripts/pokemon-battle', p)), join(root, 'src/pages/MyPokemonPage/build/learnset.mjs'), join(root, 'src/pages/MapPage/data/gyms.mjs'))
    return hash(Buffer.concat(all.sort().flatMap(p => [Buffer.from(p.slice(root.length)), readFileSync(p)])))
  }
  const sourceHash = sources()
  const seedPath = join(root, 'supabase/seed/pokemon_build_v1.sql')
  const seedHash = hash(readFileSync(seedPath))
  const learnsets = loadPlayerSeed()
  for (const id of PROTOCOL.teams) teamFor(id, learnsets)
  const jobs = PROTOCOL.teams.flatMap(teamId => PROTOCOL.gyms.map(gymId => ({ teamId, gymId })))
  mkdirSync(resolve(out)) // fail if directory exists: no implicit resume/overwrite
  const manifest = { status: 'running', protocol: PROTOCOL, protocolHash: hash(JSON.stringify(PROTOCOL)), sourceHash, seedHash, head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', cwd: root }).trim(), policyVersion: BATTLE_POLICY_VERSION, node: process.version, workers: 12, startedAt: new Date().toISOString() }
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
  const workers = [], rows = []
  const start = Date.now()
  let cursor = 0, stopped = false
  const stop = async (error = null) => {
    if (stopped) return
    stopped = true
    clearTimeout(timer)
    await Promise.all(workers.map(w => w.terminate()))
    if (!error && (sourceHash !== sources() || seedHash !== hash(readFileSync(seedPath)))) error = 'Source changed during experiment'
    try {
      if (error) throw Error(error)
      const report = summarize(rows)
      if (report.battles > PROTOCOL.maxBattles) throw Error('Battle budget exceeded')
      writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2))
      manifest.status = 'complete'
      console.log(JSON.stringify({ status: 'complete', cases: rows.length, battles: report.battles, pass: report.gates.pass, elapsedMs: Date.now() - start }))
    } catch (e) { manifest.status = 'incomplete'; manifest.error = e.message; process.exitCode = 1; console.error(e.message) }
    manifest.finishedAt = new Date().toISOString()
    writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2))
  }
  const timer = setTimeout(() => void stop('45 minute wall budget exceeded'), PROTOCOL.maxMs)
  for (let i = 0; i < 12; i++) {
    const w = new Worker(new URL(import.meta.url), { workerData: {}, env: { ...process.env, OMP_NUM_THREADS: '1', MKL_NUM_THREADS: '1', OPENBLAS_NUM_THREADS: '1', NUMEXPR_NUM_THREADS: '1' } })
    workers.push(w)
    w.on('message', message => {
      if (stopped) return
      if (message.error) { void stop(message.error); return }
      rows.push(message.row)
      appendFileSync(join(out, 'cases.jsonl'), JSON.stringify(message.row) + '\n')
      if (rows.length % 12 === 0) console.log(`completed ${rows.length}/${jobs.length}`)
      if (rows.length === jobs.length) { void stop(); return }
      if (cursor < jobs.length) w.postMessage(jobs[cursor++])
    })
    w.on('error', e => void stop(e.stack ?? String(e)))
    w.on('exit', code => { if (!stopped && code !== 0) void stop(`Worker exited ${code}`) })
    if (cursor < jobs.length) w.postMessage(jobs[cursor++])
  }
}
