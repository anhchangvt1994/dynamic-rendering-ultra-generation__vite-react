import test from 'node:test'
import assert from 'node:assert/strict'
import { presentationFor } from './movePresentation.mjs'
test('canonical stats override catalogue values, unknown prose is explicitly missing',()=>{
 const p=presentationFor('tackle',{power:40,pp:35,damageClass:'physical'},{tackle:{power:50,descriptionVi:'Gây sát thương vật lý.',class:'physical',effects:['damage'],implemented:false}})
 assert.equal(p.power,40);assert.equal(p.pp,35);assert.ok(p.disclaimer)
 const missing=presentationFor('missing',{},{});assert.match(missing.descriptionVi,/Chưa có/);assert.deepEqual(missing.effects,[])
})
