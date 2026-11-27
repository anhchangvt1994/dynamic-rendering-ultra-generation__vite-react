import test from 'node:test'
import assert from 'node:assert/strict'
import {createBattle,makeCombatant} from './state.mjs'
import {MOVES} from '../data/battle-data.mjs'
import {guardFor,reachableCells} from './bodyguard.mjs'
import {gate,GATE} from './gate.mjs'
import {createRng} from './rng.mjs'
export function fixture(){
 const mk=(uid,side)=>makeCombatant({uid,side,species:143,types:['normal'],level:50,stats:{hp:1000,atk:100,def:200,spa:100,spd:200,spe:100},moves:[{id:'tackle',energyCost:10}]})
 const s=createBattle({seed:1,mode:'2v2',sides:[{team:[mk('a',0),mk('a2',0)]},{team:[mk('g',1),mk('b',1)]}]})
 s.tacticalRoles={g:{primary:'tank'},b:{primary:'ranged'}}
 s.sides[1].team[0].pos={lane:0,col:0};s.sides[1].team[1].pos={lane:1,col:1}
 return s
}
test('frontline intercepts through reachable-set intersection; no shared lane required',()=>{
 const s=fixture(),[g,b]=s.sides[1].team,a=s.sides[0].team[0]
 assert.equal(guardFor(s,a,b,MOVES.psychic)?.uid,'g')
 assert.equal(guardFor(s,a,b,MOVES.toxic)?.uid,'g')
 g.pos.col=2;assert.equal(guardFor(s,a,b,MOVES.psychic),null)
})
test('reach includes stay and affordable paths, sleeps/freezes prevent guard; field effects excluded',()=>{
 const s=fixture(),[g,b]=s.sides[1].team,a=s.sides[0].team[0]
 assert.ok(reachableCells(s,g).has('0:0'))
 g.energy=0;b.energy=0;assert.equal(guardFor(s,a,b,MOVES.psychic),null)
 g.energy=100;b.energy=100;g.statuses.slp=2;assert.equal(guardFor(s,a,b,MOVES.psychic),null)
 delete g.statuses.slp;g.statuses.frz=2;assert.equal(guardFor(s,a,b,MOVES.psychic),null)
 delete g.statuses.frz;assert.equal(guardFor(s,a,b,MOVES['stealth-rock']),null)
 assert.equal(guardFor(s,b,g,MOVES.recover),null)
})
test('paralysis and trap each block standing attacks at 50% without changing other conditions',()=>{
 assert.equal(GATE.par,50)
 for(const kind of ['par','trap']){
 let blocked=0
 for(let seed=1;seed<=1000;seed++){
 const s=fixture(),c=s.sides[0].team[0];s.rng=createRng(seed)
 if(kind==='par')c.statuses.par=3;else c.volatile.trap=3
 const out=gate(s,c,{path:[],use:{move:'tackle',target:'b'}},[])
 if(!out.move)blocked++
 }
 assert.ok(blocked>400&&blocked<600,`${kind}: ${blocked}`)
 }
})
