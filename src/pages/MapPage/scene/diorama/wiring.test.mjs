import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('Kanto uses the diorama island; the rest go through the papercraft island', () => {
  const src = read('../Island.ts')
  assert.match(src, /import \{ createDioramaIsland \} from '\.\/diorama\/DioramaIsland'/)
  const uses = src.match(/createDioramaIsland\(/g) ?? []
  assert.equal(uses.length, 1)
  assert.match(src, /region\.id === 'kanto'/)
})

test('diorama builder keeps the Island contract by wrapping the base island and keeps its hit meshes pickable', () => {
  const src = read('./DioramaIsland.ts')
  assert.match(src, /export function\*? createDioramaIsland\(base: Island/)
  assert.match(src, /\.\.\.base/)
  assert.match(src, /hit: base\.hit|\.\.\.base/)
  assert.match(src, /PALETTES\[/)
  assert.match(src, /generatedKanto\.layout/)
  assert.match(src, /keepOnLand/)
})

test('reduced-motion gates Island/Billboards ambient motion and Billboards removes dead chibi import', () => {
  const dio = read('./DioramaIsland.ts')
  const bb = read('../Billboards.ts')
  assert.match(dio, /base\.update\(dt,\s*reduced \? 0 : t,\s*focus\)/)
  assert.ok(!bb.includes("from './diorama/chibi'"), 'unused chibi import removed from Billboards')
  assert.match(bb, /opts\.reduced\s*\?\s*0\s*:\s*it\.kind === 'npc'/)
})

test('the hidden base island builds no second ocean', () => {
  assert.ok(!read('../Island.ts').includes('createOceanSlab'), 'ocean belongs to the papercraft island only')
})
