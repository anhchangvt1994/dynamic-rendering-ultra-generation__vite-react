import test from 'node:test'
import assert from 'node:assert/strict'
import { placeAt } from './swap.mjs'
import { createBattle, makeCombatant } from './state.mjs'
import { emergencyOptions, replaceEmergencyMove } from './emergencyMove.mjs'
const learn = ['focus-blast','psychic','reflect','tackle'].map(move => ({move}))
function setup(ids=['psychic','future-sight','zen-headbutt','reflect'],types=['dark','ice']) {
  const mon=(uid,side,types,moves)=>makeCombatant({uid,side,species:side?1002:65,types,moves:moves.map(id=>({id,energyCost:10})),build:{moves:[...moves]}})
  return createBattle({seed:1,mode:'1v1',sides:[{team:[mon('p',0,['psychic'],ids)]},{team:[mon('f',1,types,['tackle'])]}]})
}
test('immune moves unlock a learnable effective replacement without spending turn or energy',()=>{
 const s=setup(),p=s.sides[0].team[0],before=structuredClone(s)
 assert.equal(emergencyOptions(s,'p',learn).eligible,true)
 assert.ok(emergencyOptions(s,'p',learn).candidates.includes('focus-blast'))
 assert.deepEqual(s,before)
 assert.deepEqual(replaceEmergencyMove(s,'p',3,'focus-blast',learn),{uid:'p',slot:3,from:'reflect',to:'focus-blast'})
 assert.equal(p.moves[3].id,'focus-blast'); assert.equal(p.energy,before.sides[0].team[0].energy)
 assert.equal(s.turn,before.turn);assert.deepEqual(s.rng,before.rng);assert.deepEqual(p.build,before.sides[0].team[0].build)
 p.volatile={};assert.equal(emergencyOptions(s,'p',learn).eligible,false)
 const reserve = makeCombatant({uid:'p2',side:0,species:25,types:['electric'],moves:[{id:'tackle',energyCost:10}]})
 s.sides[0].team.push(reserve); placeAt(s,0,0,reserve,[],true); placeAt(s,0,0,p,[],true)
 assert.equal(p.moves[3].id,'focus-blast'); assert.equal(emergencyOptions(s,'p',learn).eligible,false)
 assert.throws(()=>replaceEmergencyMove(s,'p',0,'tackle',learn),{code:'bad_emergency_move'})
})
test('invalid choices are atomic',()=>{
 for(const [slot,id] of [[-1,'focus-blast'],[4,'focus-blast'],[0,'surf'],[0,'psychic'],[0,'reflect']]) {
 const s=setup(),before=structuredClone(s)
 assert.throws(()=>replaceEmergencyMove(s,'p',slot,id,learn),{code:'bad_emergency_move'});assert.deepEqual(s,before)
 }
})
test('manual swap is available with effective attacks or support-only moves, even at zero energy',()=>{
 for(const ids of [['tackle'],['reflect']]){
 const s=setup(ids);s.sides[0].team[0].energy=0;s.sides[1].team[0].volatile.protect=true
 assert.equal(emergencyOptions(s,'p',learn).eligible,true)
 replaceEmergencyMove(s,'p',0,'psychic',learn)
 assert.equal(s.sides[0].team[0].moves[0].id,'psychic')
 assert.equal(emergencyOptions(s,'p',learn).eligible,false)
 }
})
test('manual swap includes status and immune attacks from learnset but excludes unknown and existing moves',()=>{
 const s=setup(['tackle'])
 assert.deepEqual(emergencyOptions(s,'p',[...learn,{move:'not-a-move'}]).candidates,['focus-blast','psychic','reflect'])
 replaceEmergencyMove(s,'p',0,'reflect',learn)
 assert.equal(s.sides[0].team[0].moves[0].id,'reflect')
})
test('susceptible active foes do not prevent manual eligibility',()=>{
 const s=setup(); const f=structuredClone(s.sides[1].team[0]);f.uid='f2';f.types=['normal'];s.sides[1].team.push(f);s.sides[1].active.push(f.uid)
 assert.equal(emergencyOptions(s,'p',learn).eligible,true)
})
test('manual eligibility does not depend on ability immunity and queries stay pure',()=>{
 for(const [move,type,ability] of [['earthquake','normal','levitate'],['water-gun','normal','waterabsorb'],['ember','normal','flashfire']]){
 const s=setup([move],[type]);s.sides[1].team[0].ability=ability;s.sides[1].team[0].hp=1
 const before=structuredClone(s);assert.equal(emergencyOptions(s,'p',learn).eligible,true);assert.deepEqual(s,before)
 s.sides[0].team[0].ability='moldbreaker';assert.equal(emergencyOptions(s,'p',learn).eligible,true)
 }
 // Unknown abilities like Wonder Guard are no-ops in this engine, so options match engine behavior
 const wg=setup(['tackle'],['bug']);wg.sides[1].team[0].ability='wonderguard'
 assert.equal(emergencyOptions(wg,'p',learn).eligible,true)
})
test('action locks and non-player combatants cannot replace',()=>{
 for(const key of ['charging','recharge','locked']) { const s=setup();s.sides[0].team[0].volatile[key]={move:'psychic'};assert.equal(emergencyOptions(s,'p',learn).eligible,false) }
 const sChoice=setup();sChoice.sides[0].team[0].volatile.choiceLock='psychic';assert.equal(emergencyOptions(sChoice,'p',learn).eligible,false)
 const sEncore=setup();sEncore.sides[0].team[0].volatile.encore={move:'psychic',turns:2};assert.equal(emergencyOptions(sEncore,'p',learn).eligible,false)
 const s=setup();assert.equal(emergencyOptions(s,'f',learn).eligible,false)
})
