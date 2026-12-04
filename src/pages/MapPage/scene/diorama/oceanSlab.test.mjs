import test from 'node:test'
import assert from 'node:assert/strict'
import { Color } from 'three'
import { OCEAN_D, waterTone } from './reef.mjs'

const coast = (a) => 120 + Math.sin(a * 3) * 8
const height = (x, z) => (Math.hypot(x, z) < coast(Math.atan2(z, x)) ? 4 : -3 - (Math.hypot(x, z) / coast(Math.atan2(z, x)) - 1) * 30)

test('Kanto sea block: closed clear wall, seabed shelving from the island to the floor', async () => {
  const { oceanSlabGeometry } = await import('./oceanSlab.mjs')
  const { surface, wall, floor, trayAt } = oceanSlabGeometry(coast, height)
  for (const g of [surface, wall, floor]) { assert.ok([...g.attributes.position.array, ...g.attributes.color.array].every(Number.isFinite)); g.computeBoundingBox() }
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; assert.ok(trayAt(a) > coast(a) + 10) }
  assert.ok(Math.abs(wall.boundingBox.min.y + OCEAN_D) < 1e-4)
  assert.ok(floor.boundingBox.min.y < -OCEAN_D + 1 && floor.boundingBox.max.y > -4, 'seabed rises to meet the island')
  for (const g of [surface, wall, floor]) g.dispose()
})

test('sea colour is Kanto\'s clear turquoise: pale at the shore, Kanto blue offshore', async () => {
  const { oceanSlabGeometry } = await import('./oceanSlab.mjs')
  const { surface } = oceanSlabGeometry(coast, height)
  const p = surface.attributes.position, c = surface.attributes.color
  const shore = [], off = []
  for (let i = 0; i < p.count; i++) {
    const e = Math.hypot(p.getX(i), p.getZ(i)) / coast(Math.atan2(p.getZ(i), p.getX(i)))
    if (e > 1.0 && e < 1.05) shore.push(c.getX(i) + c.getY(i) + c.getZ(i))
    if (e > 1.3) off.push(new Color(c.getX(i), c.getY(i), c.getZ(i)))
  }
  const avg = (xs) => xs.reduce((s, v) => s + v, 0) / xs.length
  const kanto = new Color(waterTone(0.5)), o = off.reduce((s, k) => s.add(k), new Color(0, 0, 0)).multiplyScalar(1 / off.length)
  assert.ok(avg(shore) > o.r + o.g + o.b + 0.1, 'shore lighter than offshore')
  assert.ok(Math.abs(o.r - kanto.r) + Math.abs(o.g - kanto.g) + Math.abs(o.b - kanto.b) < 0.2, `offshore ${o.getHexString()} ≈ kanto ${kanto.getHexString()}`)
  assert.ok(o.b > o.r + 0.15, 'clear blue, not murky')
  surface.dispose()
})

test('reef sites circle any island, not just Kanto\'s bay', async () => {
  const { reefSites } = await import('./reef.mjs')
  const a = reefSites(), b = reefSites(2)
  assert.equal(a.length, b.length)
  assert.ok(Math.abs(b[0].a - a[0].a - (2 - Math.atan2(168, 108))) < 1e-9)
  for (const k of ['coral', 'seaweed', 'starfish', 'crab', 'shrimp', 'jelly', 'turtle', 'fish']) assert.ok(b.some((s) => s.kind === k), k)
})
