import { Worker,isMainThread,parentPort } from 'node:worker_threads'
import { mkdirSync,writeFileSync,appendFileSync,readFileSync,readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { FINAL,finalJobs,finalArgs,evaluateFinal } from './probability-final.mjs'
import { teamFor } from './item-pilot.mjs'
import { loadPlayerSeed } from './player-fixture.mjs'
import { playSessionEncounter } from '../../src/pages/BattlePage/advisor/sessionSimulate.mjs'
import { BATTLE_POLICY_VERSION } from '../../src/pages/BattlePage/session/livePolicy.mjs'
if(!isMainThread){
  const learnsets=loadPlayerSeed()
  parentPort.on('message',job=>{
    try{
      const team=teamFor(job.teamId,learnsets),start=performance.now()
      let timeouts=0
      const run=(part,n)=>Array.from({length:n},(_,i)=>{
        const r=playSessionEncounter({...finalArgs(job,team,part,i),maxTurns:FINAL.maxTurns})
        if(r.blocked||r.policyVersion!==BATTLE_POLICY_VERSION||![0,1,'draw','timeout'].includes(r.winner))throw Error(`Invalid result: ${JSON.stringify({job,part,index:i,result:r.blocked??r.winner})}`)
        // Target = win within the turn cap: draw and timeout are non-wins; timeouts are counted and gated in evaluateFinal.
        timeouts+=Number(r.winner==='timeout')
        return Number(r.winner===0)
      })
      // Prediction simulations finish before the independent outcome simulations.
      const result=job.split==='baseline'?{wins:run('baseline',2)}:{prediction:run('prediction',32),outcomes:run('outcome',16)}
      parentPort.postMessage({row:{...job,...result,timeouts,ms:performance.now()-start,policyVersion:BATTLE_POLICY_VERSION}})
    }catch(e){parentPort.postMessage({error:e.stack??String(e)})}
  })
}else{
  const out=process.argv[2];if(!out)throw Error('New output directory required')
  const root=fileURLToPath(new URL('../../',import.meta.url)), hash=x=>createHash('sha256').update(x).digest('hex')
  const sources=()=>{
    const paths=[];const walk=dir=>{for(const d of readdirSync(dir,{withFileTypes:true})){const p=join(dir,d.name);if(d.isDirectory())walk(p);else if(/\.(mjs|json)$/.test(d.name)&&!d.name.endsWith('.test.mjs'))paths.push(p)}}
    walk(join(root,'src/pages'));walk(join(root,'scripts/pokemon-battle'))
    paths.push(join(root,'docs/superpowers/specs/2026-12-21-win-probability-final-protocol.md'))
    return hash(Buffer.concat(paths.sort().flatMap(p=>[Buffer.from(p.slice(root.length)),readFileSync(p)])))
  }
  const seedPath=join(root,'supabase/seed/pokemon_build_v1.sql'),sourceHash=sources(),seedHash=hash(readFileSync(seedPath))
  const jobs=finalJobs(),learnsets=loadPlayerSeed();for(const id of [...FINAL.baselineTeams,...FINAL.testTeams])teamFor(id,learnsets)
  mkdirSync(out)
  const manifest={status:'running',protocol:FINAL,protocolHash:hash(JSON.stringify(FINAL)),sourceHash,seedHash,policyVersion:BATTLE_POLICY_VERSION,node:process.version,startedAt:new Date().toISOString(),workers:12}
  writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2))
  const rows=[],workers=[],start=performance.now();let cursor=0,stopped=false,peakWorkingSetApprox=process.memoryUsage().rss
  const finish=async error=>{
    if(stopped)return;stopped=true;clearTimeout(timer);clearInterval(memoryTimer)
    await Promise.all(workers.map(w=>w.terminate()))
    try{
      if(error)throw Error(error)
      if(sourceHash!==sources()||seedHash!==hash(readFileSync(seedPath)))throw Error('Source changed during experiment')
      const report=evaluateFinal(rows);writeFileSync(join(out,'report.json'),JSON.stringify({...report,elapsedMs:performance.now()-start,peakRssSampleBytes:peakWorkingSetApprox},null,2))
      manifest.status='complete';console.log(JSON.stringify({status:'complete',pass:report.pass,auc:report.auc,gap:report.calibrationGap,gain:report.brierGain}))
    }catch(e){manifest.status='incomplete';manifest.error=e.message;process.exitCode=1;console.error(e.message)}
    manifest.finishedAt=new Date().toISOString();writeFileSync(join(out,'manifest.json'),JSON.stringify(manifest,null,2))
  }
  const timer=setTimeout(()=>void finish('8 hour compute ceiling exceeded'),FINAL.maxMs)
  let lastTick=Date.now()
  const memoryTimer=setInterval(()=>{
    const now=Date.now()
    // A gap far above the 1s tick means the OS suspended or stalled the process: the run is no longer a continuous measurement.
    if(now-lastTick>30000){void finish(`System suspend or stall detected (${Math.round((now-lastTick)/1000)}s gap)`);return}
    lastTick=now;peakWorkingSetApprox=Math.max(peakWorkingSetApprox,process.memoryUsage().rss)
  },1000)
  for(let i=0;i<12;i++){
    const w=new Worker(new URL(import.meta.url),{execArgv:[],resourceLimits:{maxOldGenerationSizeMb:512},env:{...process.env,OMP_NUM_THREADS:'1',MKL_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1',NUMEXPR_NUM_THREADS:'1'}});workers.push(w)
    w.on('message',m=>{if(stopped)return;if(m.error){void finish(m.error);return}rows.push(m.row);appendFileSync(join(out,'cases.jsonl'),JSON.stringify(m.row)+'\n');if(rows.length%104===0)console.log(`completed ${rows.length}/${jobs.length}`);if(rows.length===jobs.length){void finish();return}if(cursor<jobs.length)w.postMessage(jobs[cursor++])})
    w.on('error',e=>void finish(e.stack??String(e)));w.on('exit',code=>{if(!stopped)void finish(`Unexpected worker exit ${code}`)})
    if(cursor<jobs.length)w.postMessage(jobs[cursor++])
  }
}
