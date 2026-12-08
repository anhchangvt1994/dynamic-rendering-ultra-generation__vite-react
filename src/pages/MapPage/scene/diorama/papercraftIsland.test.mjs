import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('every non-Kanto region routes through the shared papercraft island', () => {
  const src = read('../Island.ts')
  assert.match(src, /import \{ createPapercraftIsland[^}]*\} from '\.\/diorama\/PapercraftIsland'/)
  assert.match(src, /createPapercraftIsland\(base, region, layout, opts\)/)
  assert.ok(!/createHoennIsland\(/.test(src), 'Hoenn now uses the shared rebuild')
})

test('papercraft island uses Kanto builders for land, ocean, plants, houses, birds and clouds', () => {
  const src = read('./PapercraftIsland.ts')
  for (const name of ['paperTerrain(', 'createOceanSlab(', 'pine(', 'round(', 'house(', 'makeBird(', 'paperCloudStack(', 'paperStrata(', 'paperTerraces(', 'paperMaterial(', 'generated.layout', 'meadowTufts']) assert.ok(src.includes(name), name)
  assert.match(src, /\.\.\.base/)
  assert.match(src, /hit: \[ocean\.hitSurface/)
  assert.match(src, /base\.update\(dt,\s*reduced \? 0 : t,\s*focus\)/)
  assert.match(src, /for \(const d of owned\) d\.dispose\(\)/)
})
