import test from 'node:test'
import assert from 'node:assert/strict'
import { loadOwnedRoster, applySuggestedTeam } from './ownedRoster.mjs'
const state=()=>({account:'account-a',teams:[{slot:1,name:'Main',members:['a']},{slot:2,name:'Other',members:['b']}],active:1,trainerLevel:30,cares:{a:{affection:0},b:{affection:10000}},individuals:[{id:'a',speciesId:25},{id:'b',speciesId:6}]})
const fixture=()=>{
 let value=state(),saved=null,active=0,max=0
 const deps={readState:async()=>structuredClone(value),fetchBuild:async id=>{active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,1));active--;return {level:id==='a'?70:40,stats:[100,90,90,90,90,90],iv:[31,31,31,31,31,31],ev:[0,0,0,0,0,0],moves:['tackle']}},convert:(i,b)=>({uid:i.id,species:i.speciesId,level:b.level,item:i.heldItem??null,build:b}),save:async(...args)=>{saved=args;return true}}
 return {deps,get value(){return value},get saved(){return saved},get max(){return max}}
}
test('retains grandfathered active member, loads actual owned builds and preserves other teams on explicit apply',async()=>{
 const f=fixture();const r=await loadOwnedRoster(f.deps,{})
 assert.equal(r.current[0].level,70);assert.ok(r.pool.some(c=>c.uid==='b'));assert.equal(f.saved,null)
 await applySuggestedTeam(f.deps,r.snapshot,['b'],{})
 assert.deepEqual(f.saved,[[{slot:1,name:'Main',members:['b']},{slot:2,name:'Other',members:['b']}],1])
})
test('new ineligible candidates excluded, active build failure visible, saved-team or build changes refuse apply',async()=>{
 const f=fixture();f.value.cares.b.affection=0
 let r=await loadOwnedRoster(f.deps,{})
 assert.deepEqual(r.pool.map(c=>c.uid),['a'])
 f.value.teams[0].members=['b']
 await assert.rejects(applySuggestedTeam(f.deps,r.snapshot,['a'],{}),/đổi|stale/i);assert.equal(f.saved,null)
 const g=fixture();r=await loadOwnedRoster(g.deps,{})
 g.deps.fetchBuild=async()=>{throw Error('offline')}
 await assert.rejects(loadOwnedRoster(g.deps,{}),/offline/)
 await assert.rejects(applySuggestedTeam(g.deps,r.snapshot,['b'],{}));assert.equal(g.saved,null)
})
test('empty saved teams create the active row only on explicit apply',async()=>{
 const f=fixture();f.value.teams=[]
 const r=await loadOwnedRoster(f.deps,{})
 await applySuggestedTeam(f.deps,r.snapshot,['b'],{})
 assert.deepEqual(f.saved,[[{slot:1,name:'Đội 1',members:['b']}],1])
})
test('team edit during build verification refuses apply instead of overwriting',async()=>{
 const f=fixture();const r=await loadOwnedRoster(f.deps,{})
 const before=f.deps.fetchBuild
 f.deps.fetchBuild=async id=>{const b=await before(id);f.value.teams[1].name='new';return b}
 await assert.rejects(applySuggestedTeam(f.deps,r.snapshot,['b'],{}),/đổi/)
 assert.equal(f.saved,null)
})
test('a changed real build refuses apply even when teams are unchanged',async()=>{
 const f=fixture();const r=await loadOwnedRoster(f.deps,{})
 const before=f.deps.fetchBuild
 f.deps.fetchBuild=async id=>({...await before(id),level:99})
 await assert.rejects(applySuggestedTeam(f.deps,r.snapshot,['b'],{}),/Build Pokémon đã đổi/)
 assert.equal(f.saved,null)
})

test('large rosters cap builds24, concurrency4, disclose truncation; abort prevents further loads',async()=>{
 const f=fixture();f.value.individuals=Array.from({length:50},(_,i)=>({id:i?'id'+i:'a',speciesId:25+i}))
 const r=await loadOwnedRoster(f.deps,{})
 assert.equal(r.loadedCount,24);assert.equal(r.ownedCount,50);assert.ok(f.max<=4)
 assert.equal(r.current[0].uid,'a');assert.equal(r.truncated,true)
 const ctl=new AbortController();ctl.abort();await assert.rejects(loadOwnedRoster(f.deps,{signal:ctl.signal}),/cancel/i)
})
