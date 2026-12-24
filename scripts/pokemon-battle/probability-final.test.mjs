import test from 'node:test'
import assert from 'node:assert/strict'
import { FINAL, finalJobs, finalArgs, evaluateFinal } from './probability-final.mjs'

test('registered final jobs have disjoint populations and exactly 64064 battles', () => {
  const jobs=finalJobs()
  assert.equal(FINAL.gyms.length,52)
  assert.equal(jobs.length,3328)
  assert.equal(jobs.reduce((s,j)=>s+(j.split==='baseline'?2:48),0),64064)
  assert.equal(new Set(jobs.map(j=>`${j.teamId}:${j.gymId}`)).size,3328)
  const job=jobs.find(j=>j.split==='test')
  const a=finalArgs(job,[], 'prediction',0), b=finalArgs(job,[], 'outcome',0)
  assert.notEqual(a.seed,b.seed); assert.notEqual(a.pick.rosterSeed,b.pick.rosterSeed)
  assert.notEqual(a.seed,a.pick.rosterSeed)
})
test('final evaluator rejects incomplete and duplicated outcomes before metrics',()=>{
  assert.throws(()=>evaluateFinal([]),/Incomplete/)
  const row={split:'baseline',teamId:2362001,gymId:FINAL.gyms[0],wins:[0,1],timeouts:0}
  assert.throws(()=>evaluateFinal(Array(3328).fill(row)),/Duplicate/)
})
test('target is a win within the turn cap: timeouts count as non-wins, are reported, and too many make the run inconclusive',()=>{
  const rows=()=>finalJobs().map((j,i)=> j.split==='baseline'?{...j,wins:[0,1],timeouts:0}:{...j,prediction:Array(32).fill(i%2),outcomes:Array(16).fill(i%2),timeouts:0})
  const clean=evaluateFinal(rows(),{bootstrapReps:10})
  assert.equal(clean.timeouts,0);assert.equal(clean.timeoutRate,0);assert.equal(clean.pass,true)
  const total=4160+59904
  const few=rows();few[3000]={...few[3000],timeouts:3}
  const ok=evaluateFinal(few,{bootstrapReps:10})
  assert.equal(ok.timeouts,3);assert.equal(ok.timeoutRate,3/total);assert.equal(ok.pass,true)
  const many=rows();many[3000]={...many[3000],timeouts:Math.ceil(total*.005)+1}
  const bad=evaluateFinal(many,{bootstrapReps:10})
  assert.equal(bad.timeoutRate>FINAL.maxTimeoutRate,true)
  assert.equal(bad.pass,false,'too many unresolved battles cannot pass')
  assert.equal(bad.inconclusive,true)
  const missing=rows();delete missing[10].timeouts
  assert.throws(()=>evaluateFinal(missing),/timeouts/)
})
test('complete synthetic perfect predictions pass while inverted predictions fail',()=>{
  const rows=finalJobs().map((j,i)=> j.split==='baseline'?{...j,wins:[0,1],timeouts:0}:{...j,prediction:Array(32).fill(i%2),outcomes:Array(16).fill(i%2),timeouts:0})
  const report=evaluateFinal(rows,{bootstrapReps:10})
  assert.equal(report.pass,true);assert.equal(report.auc,1);assert.equal(report.calibrationGap,0);assert.equal(report.brierGain,1)
  assert.equal(report.pairs,1248)
  const bad=rows.map(r=>r.split==='test'?{...r,prediction:r.prediction.map(v=>1-v)}:r)
  assert.equal(evaluateFinal(bad,{bootstrapReps:10}).pass,false)
  assert.throws(()=>evaluateFinal(rows.map(r=>r.split==='test'?{...r,outcomes:[...r.outcomes.slice(1),'timeout']}:r)),/binary/)
})
