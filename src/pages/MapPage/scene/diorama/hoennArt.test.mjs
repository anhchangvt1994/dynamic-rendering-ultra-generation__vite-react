import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutHoenn } from './hoennLayout.mjs'
import * as T from './hoennTerrain.mjs'
import { characterZones } from './clearance.mjs'

const L=layoutHoenn(layoutRegion(REGIONS.find(r=>r.id==='hoenn')))
test('Hoenn scenic dressing leaves a clear stage around every NPC and Pokémon anchor',()=>{
 const stages=characterZones(L,'hoenn')
 for(const p of L.props)for(const s of stages)assert.ok(Math.hypot(p.x-s.x,p.z-s.z)>s.r+4,'landscape prop intrudes on character stage')
 for(const h of L.treehouses)for(const s of stages)assert.ok(Math.hypot(h.x-s.x,h.z-s.z)>s.r+4,'treehouse intrudes on character stage')
})
test('Lavaridge spring district remains walkable and bounded by the volcanic flank',()=>{
 assert.ok(L.springs.length>=2)
 for(const s of L.springs){assert.ok(T.walkable(s.x,s.z));assert.ok(T.heightAt(s.x,s.z)>5);assert.ok(Math.hypot(s.x-T.VOLCANO.x,s.z-T.VOLCANO.z)<T.VOLCANO.r*1.5)}
})
test('crater lakes have continuous walkable rim, not a cliff or pinched ring',()=>{
 const c=T.CRATER_LAKE
 for(let i=0;i<24;i++){const a=i/24*Math.PI*2,x=c.x+Math.cos(a)*(c.r+10),z=c.z+Math.sin(a)*(c.r+10);assert.ok(T.walkable(x,z),`rim segment ${i}`)}
})
