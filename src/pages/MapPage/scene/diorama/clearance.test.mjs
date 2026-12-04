import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutKanto } from './kantoLayout.mjs'
import { storyLayout } from './storyLayout.mjs'
import { calmProps } from './calmProps.mjs'
import { characterZones } from './clearance.mjs'

const L = layoutKanto(layoutRegion(REGIONS[0]))
const calm = calmProps(L, storyLayout(L))
test('every land habitat and town gets a clear stage for the characters standing there', () => {
  const zones = characterZones(L)
  assert.ok(zones.length >= L.towns.length * 2 + 5)
  for (const t of L.towns) assert.ok(zones.some((z) => Math.hypot(z.x - t.x, z.z - t.z) < 1), `town ${t.id}`)
})
test('no tall prop (tree, rock, spire) stands on a character stage', () => {
  const tall = [...['palm', 'acacia', 'pine', 'round'].flatMap((k) => calm.trees[k]), ...calm.rocks, ...calm.spires]
  assert.ok(tall.length > 20)
  for (const p of tall) for (const z of characterZones(L)) assert.ok(Math.hypot(p.x - z.x, p.z - z.z) > z.r, `prop at ${p.x},${p.z} hides a stage at ${z.x},${z.z}`)
})
test('houses never sit on a stage either', () => {
  for (const h of L.houses) for (const z of characterZones(L)) if (z.kind !== 'town') assert.ok(Math.hypot(h.x - z.x, h.z - z.z) > z.r * 0.6, 'house on stage')
})
