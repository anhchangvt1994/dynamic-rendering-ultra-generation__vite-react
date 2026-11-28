import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {CLASSES} from './npc.mjs'
import {GYMS} from './data/gyms.mjs'
import {characterSticker} from './characterStickers.mjs'
test('every class and leader maps to a real unique sticker with verified sheet order',()=>{
 const paths=[...CLASSES.map(c=>characterSticker('npc',c.id)),...GYMS.map(g=>characterSticker('gym',g.id))]
 assert.equal(paths.length,138);assert.equal(new Set(paths).size,138)
 for(const path of paths)assert.ok(existsSync(new URL('../../assets/static'+path,import.meta.url)),path)
 const manifest=JSON.parse(readFileSync(new URL('../../assets/static/assets/map-characters/manifest.json',import.meta.url)))
 assert.equal(manifest[64].id,'leader-hoenn-tate-liza')
 assert.equal(manifest[137].id,'leader-paldea-geeta-champion')
 assert.equal(characterSticker('gym','missing'),null)
})
