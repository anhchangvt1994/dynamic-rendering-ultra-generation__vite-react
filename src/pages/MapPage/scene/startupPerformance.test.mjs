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
test('createWorld builds only the first island before it returns; the rest are staged', () => {
  const world = source('./World.ts')
  const create = world.slice(world.indexOf('export function createWorld'), world.indexOf('const burstCount'))
  assert.doesNotMatch(create, /for \(const r of REGIONS\) \{[^}]*createIsland\(/s)
  assert.match(world, /const ensureIsland =/)
  assert.match(world, /const stageIslands =/)
  // staged builds run one island per idle slice, nearest to the carousel first
  assert.match(world, /requestIdleCallback/)
  assert.match(world, /Math\.abs\(i - index\) < Math\.abs\(next - index\)/)
})
test('populate and picking never touch an island that is not built yet', () => {
  const world = source('./World.ts')
  const populate = world.slice(world.indexOf('const populate ='), world.indexOf('let slotTimer'))
  assert.match(populate, /ensureIsland\(/)
})
