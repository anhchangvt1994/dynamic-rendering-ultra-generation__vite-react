import test from 'node:test'
import assert from 'node:assert/strict'
import { Color } from 'three'

test('lake is one upward-facing surface with continuous painted depth colours, not stacked discs', async () => {
  const { lakeSurface } = await import('./lakeWater.mjs')
  const g = lakeSurface(24, '#85bdb9', '#527f8c')
  const p = g.attributes.position, c = g.attributes.color, n = g.attributes.normal
  assert.ok(g.index)
  assert.ok([...p.array, ...c.array].every(Number.isFinite))
  assert.ok(p.count < 1500)
  const shades = new Set()
  const center = new Color('#527f8c'), edge = new Color('#85bdb9')
  for (let i = 0; i < p.count; i++) {
    assert.ok(Math.hypot(p.getX(i), p.getZ(i)) <= 24 + 1e-5)
    assert.equal(p.getY(i), 0)
    assert.ok(n.getY(i) > 0.99)
    shades.add(c.getX(i).toFixed(4))
    if (Math.hypot(p.getX(i), p.getZ(i)) < 0.01) assert.ok(Math.abs(c.getX(i) - center.r) < 1e-6)
    if (Math.hypot(p.getX(i), p.getZ(i)) > 23.99) assert.ok(Math.abs(c.getX(i) - edge.r) < 1e-6)
  }
  assert.ok(shades.size > 8, 'many depth tones, no abrupt concentric colour boundary')
  g.dispose()
})
