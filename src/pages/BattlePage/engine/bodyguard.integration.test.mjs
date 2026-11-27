import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './bodyguard.test.mjs'
import {useMove} from './move.mjs'
import {findCombatant} from './state.mjs'
import {previewMove,incoming} from './preview.mjs'
import {decideAutoCommands} from './auto.mjs'
import {sanitizeAutoConfig} from '../auto/schema.mjs'
import {logEntries} from '../ui/logModel.mjs'
import {beatsFromEvents} from '../fx/choreo.mjs'
import {readFileSync} from 'node:fs'
const run=(s,id,target='b')=>{const ev=[];useMove(s,findCombatant(s,'a'),id,target,ev,{free:true});return ev}
test('homing damage and direct debuff hit guard instead of rear ally',()=>{
 const s=fixture();const ev=run(s,'aura-sphere')
 assert.ok(ev.some(e=>e.t==='damage'&&e.uid==='g'));assert.equal(findCombatant(s,'b').hp,1000)
 const e2=run(s,'growl');assert.ok(findCombatant(s,'g').boosts.atk<0);assert.equal(findCombatant(s,'b').boosts.atk,0)
})
test('spread has own and intercepted share with no extra legacy pierce',()=>{
 const s=fixture(),ev=run(s,'surf')
 assert.equal(ev.filter(e=>e.t==='damage'&&e.uid==='g').length,2)
 assert.equal(ev.filter(e=>e.t==='damage'&&e.uid==='b').length,0)
})
test('guard fainting from first spread share leaves next share on original ally',()=>{
 const s=fixture();findCombatant(s,'g').hp=1
 const ev=run(s,'surf');assert.ok(ev.some(e=>e.t==='damage'&&e.uid==='b'))
})
test('multi-hit re-evaluates guard mid-move and pierced ally uses own types and defenses',()=>{
 const close=(s)=>{findCombatant(s,'a').pos={lane:1,col:0};findCombatant(s,'a').boosts.acc=6}
 const s=fixture();close(s);findCombatant(s,'g').hp=1;findCombatant(s,'g').stats.def=50;findCombatant(s,'a').stats.atk=300;findCombatant(s,'b').types=['ghost']
 const ev=run(s,'double-slap')
 assert.ok(ev.some(e=>e.t==='damage'&&e.uid==='g'))
 assert.equal(findCombatant(s,'b').hp,1000)
 const s2=fixture();close(s2);findCombatant(s2,'g').hp=1000;findCombatant(s2,'g').stats.def=40;findCombatant(s2,'a').stats.atk=300;findCombatant(s2,'b').types=['ghost']
 const e2=run(s2,'tackle')
 assert.ok(e2.some(e=>e.t==='damage'&&e.uid==='g'))
 assert.equal(findCombatant(s2,'b').hp,1000)
 const s3=fixture();close(s3);findCombatant(s3,'g').hp=1;findCombatant(s3,'g').stats.def=50;findCombatant(s3,'a').stats.atk=300;findCombatant(s3,'b').types=['rock']
 const e3=run(s3,'double-slap')
 assert.ok(e3.some(e=>e.t==='damage'&&e.uid==='g') && e3.some(e=>e.t==='damage'&&e.uid==='b'))
})
test('outgoing/incoming preview reflects interception, repeated spread shares and tank stays within reach',()=>{
 const s=fixture()
 const p=previewMove(s,'a',{move:'surf',target:'b'},'stay')
 assert.ok(p.others.some(o=>o.uid==='g') && !p.others.some(o=>o.uid==='b'))
 const incB=incoming(s,'b','stay')
 assert.equal(incB.worst.max,0)
 const log=logEntries(run(s,'psychic'),{nameOf:u=>u,sideOf:u=>u==='a'?0:1,turn:1})
 assert.ok(log.some(x=>x.lines.some(l=>l.text.includes('chắn đòn'))))
})
test('auto keeps tank/support ahead and within reach of carry even when far apart',()=>{
 const s=fixture()
 s.sides[0].team[0].pos={lane:0,col:2};s.sides[0].team[1].pos={lane:2,col:1}
 s.tacticalRoles={a:{primary:'tank'},a2:{primary:'brawler'}}
 const cfg=sanitizeAutoConfig({v:1,rolesByPokemon:{a:{primary:'tank'},a2:{primary:'brawler'}}})
 const out=decideAutoCommands(s,cfg)
 const c=out.commands.find(x=>x.uid==='a')
 assert.ok(c && c.move!=='stay')
 // Melee-only tank still gets cover bonus
 s.sides[0].team[0].moves=[{id:'close-combat',energyCost:10}]
 const outMelee=decideAutoCommands(s,cfg)
 assert.ok(outMelee.commands.find(x=>x.uid==='a')?.move !== 'stay')
})
test('preview parity: immune guard zeroes pierce, guarded line skips lane-behind, outOfReach melee skips guard, incoming prefers guard over graze',()=>{
 const s=fixture()
 findCombatant(s,'g').types=['ghost']
 findCombatant(s,'a').pos={lane:1,col:0}
 const pImm=previewMove(s,'a',{move:'tackle',target:'b'},'stay')
 assert.deepEqual(pImm.expected,{min:0,max:0})
 const incImm=incoming(s,'b','stay')
 assert.equal(incImm.worst.max,0)

 // Guarded line move should not list original behindInLane ally in others
 const sLine=fixture()
 sLine.sides[1].team[0].pos={lane:1,col:0};sLine.sides[1].team[1].pos={lane:1,col:2}
 const b3={...findCombatant(sLine,'b'),uid:'b3',pos:{lane:1,col:2}};sLine.sides[1].team[1].pos={lane:1,col:1}
 sLine.sides[1].team.push(b3);sLine.sides[1].active.push('b3')
 sLine.tacticalRoles.b3={primary:'ranged'}
 const pLine=previewMove(sLine,'a',{move:'psybeam',target:'b'},'stay')
 assert.ok(!pLine.others.some(o=>o.uid==='b3'),'guarded line move does not pierce behind target')

 // Guarded melee outOfReach from startCol=2 predicts 0 to guard too
 const sMel=fixture()
 findCombatant(sMel,'a').pos={lane:0,col:2};findCombatant(sMel,'b').pos={lane:2,col:2}
 const pMel=previewMove(sMel,'a',{move:'tackle',target:'b'},'stay')
 assert.equal(pMel.outOfReach,true)
 assert.equal(pMel.others.length,0)

 // incoming with sidestep + guard: guard intercepts instead of 25% graze
 const sGr=fixture()
 findCombatant(sGr,'a').moves=[{id:'psybeam',energyCost:10}]
 findCombatant(sGr,'a').stats.spe=50;findCombatant(sGr,'b').stats.spe=150
 findCombatant(sGr,'b').pos={lane:1,col:1};findCombatant(sGr,'g').pos={lane:0,col:0}
 const incGr=incoming(sGr,'b','right')
 assert.equal(incGr.worst.max,0)
})
test('guard beats emit in choreo playback, and multi-hit guard faint checks protect/ability and koed/secondaries',()=>{
 const s=fixture()
 const ev=run(s,'psychic')
 const beats=beatsFromEvents(ev,{positions:{a:{side:0,lane:1,col:1},g:{side:1,lane:0,col:0},b:{side:1,lane:1,col:1}},nameOf:u=>u})
 assert.ok(beats.some(x=>x.kind==='text' && x.text?.includes('chắn đòn')))

 // Guard faints on hit 1; hit 2 falls back to original ally who is Protecting -> must be blocked
 const sProt=fixture();findCombatant(sProt,'a').pos={lane:1,col:0};findCombatant(sProt,'a').boosts.acc=6
 findCombatant(sProt,'g').hp=1;findCombatant(sProt,'b').volatile.protect=1
 const evProt=run(sProt,'double-slap')
 assert.ok(evProt.some(e=>e.t==='faint'&&e.uid==='g'))
 assert.ok(evProt.some(e=>e.t==='miss'&&e.reason==='protect'&&e.target==='b'))
 assert.equal(findCombatant(sProt,'b').hp,1000)

 // Guard faints, so attacker with Moxie gets +1 Atk (koed tracks actual receivers)
 const sSec=fixture();findCombatant(sSec,'a').pos={lane:1,col:0};findCombatant(sSec,'g').hp=1;findCombatant(sSec,'a').stats.atk=300
 findCombatant(sSec,'a').ability='moxie'
 const evSec=run(sSec,'crunch')
 assert.ok(evSec.some(e=>e.t==='faint'&&e.uid==='g'))
 assert.equal(findCombatant(sSec,'b').boosts.def,0)
 assert.equal(findCombatant(sSec,'a').boosts.atk,1)
})
test('GameSheet initializes autoConfig from encounter and useBattle exposes setRoles',()=>{
 const gs=readFileSync(new URL('../ui/GameSheet.tsx',import.meta.url),'utf8')
 const ub=readFileSync(new URL('../session/useBattle.ts',import.meta.url),'utf8')
 assert.match(gs,/encounter\?\.autoConfig\s*\?\?\s*readCachedAutoConfig\(\)/)
 assert.match(ub,/setRoles/)
})
