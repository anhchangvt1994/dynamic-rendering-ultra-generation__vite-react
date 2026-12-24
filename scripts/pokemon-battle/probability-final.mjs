import { createHash } from 'node:crypto'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'
import { sampleArgs } from './probability-throughput.mjs'
import { auc, calibrationGap, brierGain } from './advisor-fit.mjs'
import { seededRandom } from './advisor-stats.mjs'
const ids=GYMS.map(g=>g.id).sort()
if(ids.length!==104) throw Error('Registered gym catalogue changed')
export const FINAL=Object.freeze({version:3,gyms:ids.filter((_,i)=>i%2===0),baselineTeams:Array.from({length:40},(_,i)=>2362001+i),testTeams:Array.from({length:24},(_,i)=>2363001+i),prediction:32,outcomes:16,baseline:2,maxTurns:150,maxTimeoutRate:0.005,maxMs:8*60*60*1000,workers:12})
export const finalJobs=()=>['baseline','test'].flatMap(split=>(split==='baseline'?FINAL.baselineTeams:FINAL.testTeams).flatMap(teamId=>FINAL.gyms.map(gymId=>({split,teamId,gymId}))))
const seed=(job,part,index,domain)=>createHash('sha256').update(JSON.stringify(['probability-final-v3',job.split,job.teamId,job.gymId,part,index,domain])).digest().readUInt32LE()
export function finalArgs(job,team,part,index){
  const args=sampleArgs({...job,index},team)
  args.pick.rosterSeed=seed(job,part,index,'roster');args.seed=seed(job,part,index,'battle')
  return args
}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
const metrics=(rows,base)=>{
  const p=rows.flatMap(r=>r.outcomes.map(()=>r.p)),y=rows.flatMap(r=>r.outcomes)
  return {auc:auc(p,y),calibrationGap:calibrationGap(p,y),brierGain:brierGain(p,y,base),brier:mean(p.map((v,i)=>(v-y[i])**2))}
}
export function evaluateFinal(rows,{bootstrapReps=1000}={}){
  if(rows.length!==3328)throw Error('Incomplete final experiment')
  const expected=new Set(finalJobs().map(j=>`${j.split}:${j.teamId}:${j.gymId}`))
  for(const r of rows){
    if(!expected.delete(`${r.split}:${r.teamId}:${r.gymId}`))throw Error('Duplicate or unexpected case')
    const arrays=r.split==='baseline'?[[r.wins,2]]:[[r.prediction,32],[r.outcomes,16]]
    for(const [xs,n]of arrays)if(!Array.isArray(xs)||xs.length!==n||xs.some(x=>x!==0&&x!==1))throw Error('Expected complete binary outcomes')
    if(!Number.isInteger(r.timeouts)||r.timeouts<0)throw Error('Every case must report its integer timeouts count')
  }
  // Target: the player wins within the turn cap. Battles unresolved at the cap are non-wins here; too many make the run inconclusive.
  const totalBattles=rows.reduce((s,r)=>s+(r.split==='baseline'?r.wins.length:r.prediction.length+r.outcomes.length),0)
  const timeouts=rows.reduce((s,r)=>s+r.timeouts,0),timeoutRate=timeouts/totalBattles
  const baseRate=mean(rows.filter(r=>r.split==='baseline').flatMap(r=>r.wins))
  if(baseRate<=0||baseRate>=1)throw Error('Degenerate baseline')
  const pairs=rows.filter(r=>r.split==='test').map(r=>({...r,p:mean(r.prediction)}))
  const outcomes=pairs.flatMap(r=>r.outcomes)
  if(!outcomes.includes(0)||!outcomes.includes(1))throw Error('Degenerate evaluation')
  const m=metrics(pairs,baseRate)
  const bins=Array.from({length:10},(_,i)=>{
    const group=pairs.filter(r=>Math.min(9,Math.floor(r.p*10))===i)
    return {index:i,pairs:group.length,outcomes:group.length*16,meanPrediction:group.length?mean(group.map(r=>r.p)):null,winRate:group.length?mean(group.flatMap(r=>r.outcomes)):null}
  })
  if(!bins.some(b=>b.outcomes>=30))throw Error('No qualifying calibration bins')
  const rand=seededRandom(2162026), samples=Object.fromEntries(Object.keys(m).map(k=>[k,[]]))
  const clusters=FINAL.testTeams.map(id=>pairs.filter(r=>r.teamId===id))
  for(let b=0;b<bootstrapReps;b++){
    const draw=Array.from({length:24},()=>clusters[Math.floor(rand()*24)]).flat()
    const x=metrics(draw,baseRate);for(const key of Object.keys(m))samples[key].push(x[key])
  }
  const ci=Object.fromEntries(Object.entries(samples).map(([k,a])=>{a.sort((x,y)=>x-y);return[k,[a[Math.floor(.025*a.length)],a[Math.min(a.length-1,Math.floor(.975*a.length))]]]}))
  const inconclusive=timeoutRate>FINAL.maxTimeoutRate
  return {...m,baseRate,pairs:pairs.length,teams:24,outcomes:outcomes.length,bins,ci,timeouts,timeoutRate,inconclusive,pass:!inconclusive&&m.auc>=.75&&m.calibrationGap<=.08&&m.brierGain>=.15}
}
