import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const source = name => readFileSync(new URL(name, import.meta.url), 'utf8')
test('carousel announcement never constructs islands during a fling', () => {
  const world = source('./World.ts')
  const announce = world.slice(world.indexOf('const announce ='), world.indexOf('const frame ='))
  assert.doesNotMatch(announce, /ensureIsland|createIsland\(/)
})
test('modern islands do not build the hidden legacy scene', () => {
  const island = source('./Island.ts')
  assert.match(island, /const base = createIslandShell\(region, layout\)/)
})
test('loading Pokémon textures does not eagerly PNG-encode every portrait', () => {
  const boards = source('./Billboards.ts')
  const load = boards.slice(boards.indexOf('const load ='), boards.indexOf('const portrait ='))
  assert.doesNotMatch(load, /toBlob\(/)
})
