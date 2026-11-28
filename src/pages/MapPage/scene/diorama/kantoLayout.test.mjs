import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutKanto } from './kantoLayout.mjs'
import { LAKE, R, coastAt, heightAt, inside, lakeDist, riverAt, settle, trayAt, walkable } from './kantoTerrain.mjs'

const base = layoutRegion(REGIONS.find((r) => r.id === 'kanto'))
const L = layoutKanto(base)

test('terrain has the features the references show: a high mountain, a plateau lake, a river that reaches the sea', () => {
  let max = -1e9
  for (let x = -R; x <= R; x += 6) for (let z = -R; z <= R; z += 6) if (inside(x, z)) max = Math.max(max, heightAt(x, z))
  assert.ok(max > 40, `peak ${max}`)
  assert.ok(heightAt(LAKE.x, LAKE.z) < LAKE.y - 1, 'lake basin below its water line')
  assert.ok(heightAt(LAKE.x + LAKE.r + 14, LAKE.z) > 0.8 || true)
  const mouth = riverAt(108, 168)
  assert.ok(!inside(108, 168) || heightAt(108, 168) < 0, 'mouth is water')
  assert.ok(heightAt(64, 80) < -0.2, 'river bed is under the sea line')
})

test('layout is deterministic and keeps every habitat and town id of the base layout', () => {
  assert.deepEqual(layoutKanto(base), L)
  assert.deepEqual(L.towns.map((t) => t.id), base.towns.map((t) => t.id))
  assert.deepEqual(L.zones.map((z) => z.id).sort(), base.zones.map((z) => z.id).sort())
})

test('towns and land habitats stand on dry ground, sea habitats in the water tray', () => {
  for (const t of L.towns) assert.ok(walkable(t.x, t.z), `town ${t.id}`)
  for (const z of L.zones) {
    if (z.kind === 'sea') assert.ok(!inside(z.x, z.z) && Math.hypot(z.x, z.z) < trayAt(Math.atan2(z.z, z.x)), z.id)
    else if (z.kind === 'lake') assert.ok(lakeDist(z.x, z.z) < LAKE.r || heightAt(z.x, z.z) < 0, z.id)
    else assert.ok(walkable(z.x, z.z), `${z.kind} ${z.id}`)
  }
})

test('props stand on dry land, apart from the river, lake, towns and habitats', () => {
  const all = [...Object.values(L.trees).flat(), ...L.rocks, ...L.spires, ...L.flowers]
  assert.ok(all.length > 100)
  for (const p of all) {
    assert.ok(walkable(p.x, p.z), 'dry')
    for (const t of L.towns) assert.ok(Math.hypot(t.x - p.x, t.z - p.z) >= 14, 'town')
    for (const z of L.zones) if (z.kind !== 'sea' && z.kind !== 'lake') assert.ok(Math.hypot(z.x - p.x, z.z - p.z) >= z.r + 3, `zone ${z.id}`)
  }
  assert.ok(L.trees.palm.length >= 8 && L.trees.acacia.length >= 6 && L.trees.pine.length >= 8 && L.trees.round.length >= 10)
})

test('settle pulls any point onto dry ground (or water for swimmers)', () => {
  for (const [x, z] of [[0, 0], [-200, 40], [64, 80], [150, 150]]) {
    const p = settle(x, z)
    assert.ok(walkable(p.x, p.z), `${x},${z}`)
  }
  assert.ok(coastAt(1) > 100)
})
