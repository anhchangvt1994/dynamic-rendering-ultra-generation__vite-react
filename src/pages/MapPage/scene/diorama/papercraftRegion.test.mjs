import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { papercraftRegion, paperLayout, PAPER_REGIONS } from './papercraftRegion.mjs'

const ids = (xs) => xs.map((x) => x.id).sort()

test('nine distinct compositions: each has its own signature features and terrain field', () => {
  assert.deepEqual([...PAPER_REGIONS].sort(), REGIONS.map((r) => r.id).sort())
  const sigs = new Set()
  for (const id of PAPER_REGIONS) {
    const c = papercraftRegion(id)
    assert.equal(c.id, id)
    assert.ok(c.features.length >= 3, `${id} features`)
    assert.ok(c.biome && c.landmark, id)
    sigs.add(c.features.map((f) => f.kind).sort().join('+') + '|' + c.biome)
    assert.deepEqual(papercraftRegion(id), c, 'deterministic')
    // the land rises: a feature peak is higher than the coast
    const peak = c.features.find((f) => f.h > 0)
    assert.ok(c.heightAt(peak.x, peak.z) > c.heightAt(c.coastAt(0) * 0.95, 0) + 4)
    assert.ok(c.heightAt(c.coastAt(1) * 1.3 * Math.cos(1), c.coastAt(1) * 1.3 * Math.sin(1)) < 0, 'beyond the coast is sea')
  }
  assert.equal(sigs.size, 9, 'no two regions share a composition signature')
})

test('paper layout relocates every town, habitat and landmark but keeps all ids, names, gyms and routes', () => {
  for (const r of REGIONS) {
    const base = layoutRegion(r), c = papercraftRegion(r.id), L = paperLayout(r, base)
    assert.deepEqual(ids(L.towns), ids(base.towns))
    assert.deepEqual(ids(L.zones), ids(base.zones))
    assert.deepEqual(L.routes, base.routes)
    assert.equal(L.landmark.kind, base.landmark.kind)
    for (const t of L.towns) {
      const b = base.towns.find((q) => q.id === t.id)
      assert.equal(t.name, b.name); assert.equal(t.gym, b.gym)
      assert.ok(c.walkable(t.x, t.z), `${r.id} town ${t.id} on dry ground`)
    }
    for (const z of L.zones) {
      const ok = z.kind === 'sea' || z.kind === 'lake' ? c.heightAt(z.x, z.z) < -1 : c.walkable(z.x, z.z)
      assert.ok(ok, `${r.id} ${z.id} on ${z.kind === 'sea' ? 'water' : 'land'}`)
      assert.equal(z.r, base.zones.find((q) => q.id === z.id).r)
    }
    assert.ok(c.walkable(L.landmark.x, L.landmark.z))
    const all = [...L.towns.map((t) => ({ ...t, r: 12 })), ...L.zones.filter((z) => z.kind !== 'sea').map((z) => (z.kind === 'lake' ? { ...z, r: z.r * 0.6 } : z))]
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      assert.ok(Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z) >= (all[i].r + all[j].r) * 0.7, `${r.id} ${all[i].id}/${all[j].id} apart`)
    }
    const moved = L.towns.filter((t) => { const b = base.towns.find((q) => q.id === t.id); return Math.hypot(t.x - b.x, t.z - b.z) > 1 })
    assert.ok(moved.length > 0, `${r.id} actually relocated`)
    assert.deepEqual(paperLayout(r, base), L, 'deterministic')
  }
})

test('lake habitats sit in water inside the ocean tray; settle finds dry land or water as asked', () => {
  for (const r of REGIONS.filter((q) => q.id !== 'kanto')) {
    const c = papercraftRegion(r.id), L = paperLayout(r, layoutRegion(r))
    for (const z of L.zones.filter((q) => q.kind === 'lake')) {
      assert.ok(c.heightAt(z.x, z.z) < -1, `${r.id} ${z.id} in water (h=${c.heightAt(z.x, z.z).toFixed(1)})`)
      assert.ok(Math.hypot(z.x, z.z) < c.coastAt(Math.atan2(z.z, z.x)) * 1.12 + 14, `${r.id} ${z.id} inside the tray`)
    }
    const w = c.settle(0, 0, true), d = c.settle(c.coastAt(0) * 1.2, 0, false)
    assert.ok(c.heightAt(w.x, w.z) < -1, `${r.id} water settle`)
    assert.ok(c.walkable(d.x, d.z), `${r.id} land settle`)
  }
})
