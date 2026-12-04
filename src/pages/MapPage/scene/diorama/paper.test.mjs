import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MeshLambertMaterial, MeshBasicMaterial, ShaderLib } from 'three'

test('paper preserves existing hooks, patches once, and leaves unlit surfaces alone', async () => {
  const { paperMaterial } = await import('./paper.mjs')
  const m = new MeshLambertMaterial()
  let calls = 0
  m.onBeforeCompile = () => { calls++ }
  paperMaterial(m)
  const hook = m.onBeforeCompile
  paperMaterial(m)
  assert.equal(m.onBeforeCompile, hook)
  const shader = { vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader, uniforms: {} }
  m.onBeforeCompile(shader, null)
  assert.equal(calls, 1)
  assert.match(shader.vertexShader, /vPaperPosition = transformed/)
  assert.match(shader.fragmentShader, /paperFiber/)
  assert.doesNotMatch(shader.fragmentShader, /normalize\(cross/)
  assert.match(shader.fragmentShader, /max\(length\(paperNormal\), 0\.00001\)/)
  assert.match(shader.fragmentShader, /reflectedLight.indirectDiffuse/)
  assert.match(m.customProgramCacheKey(), /paper-v1/)
  const basic = new MeshBasicMaterial(), original = basic.onBeforeCompile
  paperMaterial(basic)
  assert.equal(basic.onBeforeCompile, original)
})

test('cardstock perimeter has five closed alternating plies below the terrain', async () => {
  const { paperStrata } = await import('./paper.mjs')
  const g = paperStrata(() => 10, () => 3), p = g.attributes.position
  assert.equal(p.count, 96 * 5 * 12)
  assert.ok([...p.array].every(Number.isFinite))
  g.computeBoundingBox()
  assert.ok(g.boundingBox.max.y <= 3.1)
  assert.ok(g.boundingBox.min.y < 0)
  assert.notEqual(g.attributes.color.getX(0), g.attributes.color.getX(12 * 96))
  g.dispose()
})

test('origami pine: pleated cone (ridge 1.06r, valley 0.72r) and a cream hem ring, ported from dao-giay', async () => {
  const { paperPleatedCone, paperPleatedRim, paperScallopDisc } = await import('./paper.mjs')
  const c = paperPleatedCone(0.66, 0.98, 7), p = c.attributes.position
  assert.equal(p.count, 7 * 2 * 2 * 3)
  c.computeBoundingBox()
  assert.ok(Math.abs(c.boundingBox.max.y - 0.49) < 1e-6)
  assert.ok(Math.abs(c.boundingBox.max.x - 0.66 * 1.06) < 0.02)
  const r = paperPleatedRim(0.66, 0.98, 7, 0.048)
  assert.equal(r.attributes.position.count, 7 * 2 * 3 * 3)
  const d = paperScallopDisc(0.5, 7, 0.14)
  d.computeBoundingBox()
  assert.ok(Math.abs(d.boundingBox.max.z - d.boundingBox.min.z - 0.14) < 1e-6)
  assert.ok(d.boundingBox.max.x <= 0.5 + 1e-6 && d.boundingBox.max.x >= 0.42)
  for (const g of [c, r, d]) { assert.ok([...g.attributes.position.array].every(Number.isFinite)); g.dispose() }
})

test('paper cloud is one flat die-cut sheet: scalloped top, flat base, 0.16 thick (dao-giay)', async () => {
  const { paperCloud } = await import('./paper.mjs')
  const g = paperCloud()
  g.computeBoundingBox()
  const b = g.boundingBox
  assert.ok(b.max.x - b.min.x > 4.2 && b.max.x - b.min.x < 5.2)
  assert.ok(b.max.z - b.min.z > 0.16 && b.max.z - b.min.z < 0.26, 'thin card with a small bevel')
  assert.ok(b.max.y - b.min.y > 1.2)
  assert.ok([...g.attributes.position.array].every(Number.isFinite))
  g.dispose()
})

test('cliff faces alternate cream and kraft per terrace tread, like layered cardboard', async () => {
  const { cliffBand } = await import('./paper.mjs')
  assert.equal(cliffBand(1), cliffBand(6))
  assert.notEqual(cliffBand(6), cliffBand(7))
  assert.equal(cliffBand(1), cliffBand(14))
  assert.match(cliffBand(3), /^#[0-9a-f]{6}$/i)
})

test('terrace rings are dao-giay cardstock: 4 rings (.995/.87/.72/.55), cream outer riser, green lip inside, skip predicate honoured', async () => {
  const { paperTerraces, PLIES } = await import('./paper.mjs')
  assert.deepEqual(PLIES, ['#f4ebd6', '#cab289', '#f2e6cc', '#b89a70', '#e8d9bc'])
  const all = paperTerraces(() => 100, () => 5, () => false, 8)
  const none = paperTerraces(() => 100, () => 5, () => true, 8)
  assert.equal(none.attributes.position.count, 0)
  all.computeBoundingBox()
  assert.ok(all.boundingBox.max.y <= 5 + 0.035 * 8 + 1e-6 && all.boundingBox.min.y >= 5 - 0.18 * 8 - 0.1)
  const rs = new Set()
  for (let i = 0; i < all.attributes.position.count; i++) rs.add(Math.round(Math.hypot(all.attributes.position.getX(i), all.attributes.position.getZ(i)) / 10))
  assert.ok(rs.size >= 4, 'four concentric rings')
  const g = all.attributes.color, col = new Set()
  for (let i = 0; i < g.count; i++) col.add([g.getX(i), g.getY(i), g.getZ(i)].map(v => v.toFixed(2)).join())
  assert.ok(col.size >= 3, 'cream, kraft and green lip')
  all.dispose(); none.dispose()
})

test('arched door is a flat slab with a semicircular head, as in dao-giay archGeometry', async () => {
  const { paperArch } = await import('./paper.mjs')
  const g = paperArch(1, 2, 0.2)
  g.computeBoundingBox()
  const b = g.boundingBox
  assert.ok(Math.abs(b.max.x - b.min.x - 1) < 1e-6 && Math.abs(b.max.y - 2) < 1e-6 && Math.abs(b.min.y) < 1e-6 && Math.abs(b.max.z - b.min.z - 0.2) < 1e-6)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.5 + 1e-6) assert.ok(Math.hypot(p.getX(i), p.getY(i) - 1.5) <= 0.5 + 1e-6, 'head stays inside the semicircle')
  g.dispose()
})

test('paper canopy retains a rounded closed volume with cream layered seams', async () => {
  const { paperCanopy } = await import('./paper.mjs')
  const g = paperCanopy(), p = g.attributes.position
  assert.equal(p.count % 3, 0)
  g.computeBoundingBox()
  const b = g.boundingBox
  assert.ok(b.max.x - b.min.x > 1.8)
  assert.ok(b.max.y - b.min.y > 1.6, 'retain volume rather than flattened discs')
  const colors = g.attributes.color
  assert.ok([...Array(colors.count).keys()].some(i => colors.getX(i) > 0.95 && colors.getZ(i) < 0.9), 'cream seams')
  const edges = new Map()
  const key = i => [p.getX(i), p.getY(i), p.getZ(i)].join(',')
  for (let i = 0; i < p.count; i += 3) for (let j = 0; j < 3; j++) {
    const edge = [key(i + j), key(i + (j + 1) % 3)].sort().join('|')
    edges.set(edge, (edges.get(edge) ?? 0) + 1)
  }
  assert.ok([...edges.values()].every(n => n === 2), 'each sheet edge must be closed')
  assert.ok([...p.array].every(Number.isFinite))
  g.dispose()
})

test('cloud stack is one geometry: three die-cut sheets, two paper shades', async () => {
  const { paperCloud, paperCloudStack } = await import('./paper.mjs')
  const card = paperCloud(), g = paperCloudStack('#fbf6e4', '#e6dfc0')
  assert.equal(g.attributes.position.count, (card.index ? card.index.count : card.attributes.position.count) * 3)
  const c = g.attributes.color, shades = new Set()
  for (let i = 0; i < c.count; i++) shades.add(c.getX(i).toFixed(3))
  assert.equal(shades.size, 2)
  card.dispose(); g.dispose()
})
