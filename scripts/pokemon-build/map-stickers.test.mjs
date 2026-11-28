import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stickerEntries, removeGreen } from './map-stickers.mjs'

test('prompt sheet order maps every NPC and leader once to 6 sheets of 23 cells',()=>{
 const rows=stickerEntries(readFileSync(new URL('../../docs/map-character-prompts.md',import.meta.url),'utf8'))
 assert.equal(rows.length,138)
 assert.equal(new Set(rows.map(x=>x.id)).size,138)
 assert.equal(rows[0].id,'npc-bug-catcher')
 assert.equal(rows[23].id,'npc-dragon-tamer')
 assert.equal(rows[46].id,'leader-kanto-blue-champion')
 assert.equal(rows[137].id,'leader-paldea-geeta-champion')
 assert.deepEqual(rows[22],{id:'npc-birdkeeper',sheet:0,row:3,col:4})
})
test('green key removes background, preserves warm skin and dark green outfits and neutralises green edges',()=>{
 const out=removeGreen(Uint8Array.from([0,255,0,255, 255,180,130,255, 30,120,65,255, 70,240,65,255]))
 assert.equal(out[3],0)
 assert.equal(out[7],255)
 assert.equal(out[11],255)
 assert.ok(out[15]<255)
 assert.ok(out[13]<=Math.max(out[12],out[14])+40)
})
