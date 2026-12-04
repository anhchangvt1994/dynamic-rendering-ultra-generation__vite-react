import test from 'node:test'
import assert from 'node:assert/strict'
import { papercraftRegion, PAPER_REGIONS } from './papercraftRegion.mjs'
import { paperTerrain, terrace } from './paperTerrain.mjs'

test('Kanto soft terraces: flat treads every 6.5 above 9, untouched below', () => {
  assert.equal(terrace(5), 5)
  assert.equal(terrace(14), 13)
  assert.equal(terrace(18), 19.5)
  assert.ok(terrace(16.25) > 13 && terrace(16.25) < 19.5, 'smooth riser between treads')
})

test('faceted paper hills like Kanto: continuous heightfield, cream/kraft cliff faces, island-shaped', () => {
  const c = papercraftRegion('sinnoh')
  const { surface, groundAt } = paperTerrain(c)
  const p = surface.attributes.position, col = surface.attributes.color, n = surface.attributes.normal
  assert.ok([...p.array, ...col.array].every(Number.isFinite))
  const heights = new Set()
  let steep = 0, warm = 0
  for (let i = 0; i < p.count; i++) {
    heights.add(p.getY(i).toFixed(2))
    assert.ok(Math.hypot(p.getX(i), p.getZ(i)) <= c.coastAt(Math.atan2(p.getZ(i), p.getX(i))) * 1.08 + 4)
    if (n.getY(i) < 0.8) { steep++; if (col.getX(i) > col.getZ(i) + 0.05) warm++ }
  }
  assert.ok(heights.size > 400, `continuous slopes, not voxel steps (${heights.size})`)
  assert.ok(steep > 30 && warm / steep > 0.8, 'steep faces are cream/kraft paper')
  assert.equal(groundAt(0, 0), Math.max(0.2, terrace(c.heightAt(0, 0))))
  surface.dispose()
})

test('terrain stays within a mobile vertex budget', () => {
  for (const id of PAPER_REGIONS) {
    const { surface } = paperTerrain(papercraftRegion(id))
    assert.ok(surface.attributes.position.count < 60000, `${id} ${surface.attributes.position.count} vertices`)
    surface.dispose()
  }
})
