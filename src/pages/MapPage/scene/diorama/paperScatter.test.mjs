import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { papercraftRegion, paperLayout, PAPER_REGIONS } from './papercraftRegion.mjs'
import { paperScatter, BIOME_FLORA } from './paperScatter.mjs'

test('scatter: houses around towns, biome trees, flowers and tufts — all on dry flat ground, off stages and each other', () => {
  for (const id of PAPER_REGIONS.filter((r) => r !== 'kanto')) {
    const r = REGIONS.find((q) => q.id === id), c = papercraftRegion(id), L = paperLayout(r, layoutRegion(r)), S = paperScatter(c, L)
    assert.deepEqual(S, paperScatter(c, L), 'deterministic')
    assert.ok(S.houses.length >= L.towns.length * 2, `${id} houses`)
    assert.ok(S.trees.length >= 40 && S.trees.length <= 220, `${id} trees ${S.trees.length}`)
    assert.ok(S.flowers.length >= 20 && S.tufts.length >= 150, `${id} flora`)
    const kinds = new Set(S.trees.map((t) => t.kind))
    for (const k of kinds) assert.ok(BIOME_FLORA[c.biome].includes(k), `${id} biome tree ${k}`)
    const stages = [...L.towns.map((t) => ({ ...t, r: 10 })), ...L.zones.filter((z) => z.kind !== 'sea'), { ...L.landmark, r: 16 }]
    for (const p of [...S.houses, ...S.trees, ...S.flowers]) {
      assert.ok(c.walkable(p.x, p.z), `${id} on land`)
      assert.ok(stages.every((s) => Math.hypot(p.x - s.x, p.z - s.z) > s.r * 0.55), `${id} clear of a stage`)
    }
    for (let i = 0; i < S.houses.length; i++) for (let j = i + 1; j < S.houses.length; j++) assert.ok(Math.hypot(S.houses[i].x - S.houses[j].x, S.houses[i].z - S.houses[j].z) > 9)
  }
})
