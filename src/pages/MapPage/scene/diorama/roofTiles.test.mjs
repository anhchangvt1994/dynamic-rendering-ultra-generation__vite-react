import test from 'node:test'
import assert from 'node:assert/strict'

test('roof courses overlap on both slopes, stagger joints, and stay within the eaves', async () => {
  const { roofTiles } = await import('./roofTiles.mjs')
  const tiles = roofTiles(12.6, 9.8, 6.8)
  assert.ok(tiles.length > 100 && tiles.length < 400)
  assert.deepEqual(tiles, roofTiles(12.6, 9.8, 6.8), 'deterministic')
  for (const t of tiles) {
    assert.ok(t.size.every(v => v > 0 && Number.isFinite(v)))
    assert.ok(Math.abs(t.z) + t.size[2] / 2 <= 4.9 + 1e-6)
    assert.ok(Math.abs(t.y - (6.8 - Math.abs(t.x) * 6.8 / 6.3 + 0.12)) < 1e-6)
    assert.ok(t.size[0] > t.spacing, 'overlap the next course')
  }
  const positive = tiles.filter(t => t.x > 0)
  assert.ok(tiles.some(t => t.x < 0))
  const row0 = positive.filter(t => t.row === 0), row1 = positive.filter(t => t.row === 1)
  assert.notEqual(row0[1].z, row1[1].z, 'stagger joints')
})
