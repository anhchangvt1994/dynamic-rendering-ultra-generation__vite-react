import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCombatant } from '../engine/state.mjs'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { candidateTeams, searchTeams, lineupChanged } from './teamSearch.mjs'
import { winChanceEvidence, winChanceJobs } from './winChance.mjs'
const gymId = GYMS[0].id
const mon=(uid,level=40)=>makeCombatant({uid,species:25,side:0,level,types:['electric'],stats:{hp:level*4,atk:level*3,def:level*2,spa:level*3,spd:level*2,spe:level*2},moves:[{id:'thunderbolt'}]})
test('lineup order changes are actionable even with identical membership',()=>{
 assert.equal(lineupChanged([mon('a'),mon('b')],[mon('b'),mon('a')]),true)
 assert.equal(lineupChanged([mon('a')],[mon('a')]),false)
})
test('research scope is evidence, not admission',()=>{
 assert.equal(winChanceEvidence([mon('a',1)]),'team-size')
 assert.equal(winChanceEvidence(['a','b','c','d'].map(id=>mon(id,70))),'level')
 const t=['a','b','c','d'].map(id=>mon(id));t[0].item='leftovers';assert.equal(winChanceEvidence(t),'held-item')
})
test('bounded unique candidates retain baseline, include stronger reserves and never mutate inputs',()=>{
 const current=[mon('a',5),mon('b',5)],pool=[...current,mon('c',60),mon('d',55),mon('e',50)]
 const before=structuredClone(pool)
 const teams=candidateTeams({current,pool,slots:2,gymId})
 assert.deepEqual(teams[0],current);assert.ok(teams.length>1&&teams.length<=4)
 for(const t of teams){assert.equal(t.length,2);assert.equal(new Set(t.map(c=>c.uid)).size,2)}
 assert.ok(teams.some(t=>t.some(c=>c.uid==='c')))
 assert.deepEqual(pool,before)
 assert.deepEqual(candidateTeams({current,pool,slots:2,gymId}),teams)
})
test('search shares seeds, keeps actual scaled levels, compares equal eight-draw batches and retains baseline ties',async()=>{
 const teams=[[mon('a',5)],[mon('b',50)]]
 let captured
 const result=await searchTeams({teams,gymId,estimate:async args=>{captured=args.jobs;return args.jobs.map(()=>1)}})
 assert.equal(captured.length,16);assert.equal(captured[0].playerLevel,5);assert.equal(captured[8].playerLevel,50)
 assert.equal(captured[0].seed,captured[8].seed);assert.equal(captured[0].pick.rosterSeed,captured[8].pick.rosterSeed)
 assert.equal(result.bestIndex,0);assert.equal(result.results[1].summary.samples,8)
 assert.notEqual(winChanceJobs({gymId,team:teams[1],domain:'confirm'})[0].seed,captured[8].seed)
 await assert.rejects(searchTeams({teams,gymId,estimate:async()=>[0]}),/incomplete/i)
})
test('an empty active team can search owned Pokémon and failures never yield a partial winner',async()=>{
 const teams=candidateTeams({current:[],pool:[mon('a'),mon('b')],slots:1,gymId})
 assert.ok(teams.length>0);assert.ok(teams.every(t=>t.length===1))
 await assert.rejects(searchTeams({teams,gymId,estimate:async()=>{throw Error('deadline')}}),/deadline/)
})
