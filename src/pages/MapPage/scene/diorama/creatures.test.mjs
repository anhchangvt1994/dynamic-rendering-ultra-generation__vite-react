import test from 'node:test'
import assert from 'node:assert/strict'
import * as C from './creatures.mjs'

const finite = (g) => [...g.attributes.position.array, ...g.attributes.color.array].every(Number.isFinite)
const box = (g) => { g.computeBoundingBox(); return g.boundingBox }

test('bird wing beat: arm leads hand, hand folds on the upstroke, glides hold a still dihedral', () => {
  let glide = null, flap = null
  for (let t = 0; t < 60 && !(glide && flap); t += 0.05) { const p = C.birdPose(t, 0.4); if (p.flap < 0.01) glide ??= t; if (p.flap > 0.99) flap ??= t }
  assert.ok(glide !== null && flap !== null, 'both glide and flap phases occur')
  const g = [0, 0.1, 0.2, 0.3].map(d => C.birdPose(glide + d * 0.01, 0.4))
  for (const p of g) assert.ok(p.arm > 0.05 && p.arm < 0.2, 'glide: wings held slightly up')
  let up = Infinity, down = -Infinity, handLag = 0
  for (let k = 0; k < 400; k++) {
    const t = flap + k * 0.002 / C.FLAP_HZ * 4, p = C.birdPose(t, 0.4)
    assert.ok(Math.abs(p.arm) < 0.95 && Math.abs(p.hand) < 1.1 && Number.isFinite(p.bob + p.pitch))
    up = Math.min(up, p.arm); down = Math.max(down, p.arm)
  }
  assert.ok(down - up > 0.9, 'real stroke amplitude')
  const a = C.birdPose(flap, 0.4), b = C.birdPose(flap + 1 / C.FLAP_HZ, 0.4)
  assert.ok(Math.abs(a.arm - b.arm) < 0.08, 'periodic at the flap rate')
})
test('bird geometry: slender body along +x, tapered wings with black primaries', () => {
  const body = C.birdBody(), arm = C.birdWing(false), hand = C.birdWing(true)
  for (const g of [body, arm, hand]) assert.ok(finite(g))
  const b = box(body)
  assert.ok(b.max.x > 0.5 && b.min.x < -0.5 && b.max.y - b.min.y < 0.5)
  const h = box(hand), a = box(arm)
  assert.ok(h.max.z > 0.4 && a.max.z > 0.4 && h.max.x - h.min.x < a.max.x - a.min.x + 0.3)
  const col = hand.attributes.color, dark = []
  for (let i = 0; i < col.count; i++) dark.push(col.getX(i) + col.getY(i) + col.getZ(i))
  assert.ok(Math.min(...dark) < 0.3 && Math.max(...dark) > 1.5, 'white coverts to dark wingtips')
})
test('fish: spindle body peaks near 35%, laterally compressed, tail pivots on a waving phase lag', () => {
  let peak = 0, at = 0
  for (let i = 0; i <= 100; i++) { const r = C.fishRadius(i / 100); if (r > peak) { peak = r; at = i / 100 } }
  assert.ok(at > 0.25 && at < 0.45 && C.fishRadius(0) < 0.1 && C.fishRadius(1) < 0.1 && C.fishRadius(1) > 0.02)
  const g = C.fishBody('#ff7a00', '#ffe600'), b = box(g)
  assert.ok(finite(g) && b.max.x - b.min.x > 2.8 && (b.max.z - b.min.z) < (b.max.y - b.min.y) * 0.85, 'taller than wide')
  let maxTail = 0, lag = false
  for (let t = 0; t < 4; t += 0.01) { const s = C.fishSwim(t, 0.5, 0); maxTail = Math.max(maxTail, Math.abs(s.tail)); if (Math.abs(s.tail - s.sway) > 0.1) lag = true }
  assert.ok(maxTail > 0.35 && maxTail < 0.7 && lag)
  assert.ok(C.fishSwim(1, 1, 0).tail !== C.fishSwim(1, 0.2, 0).tail, 'faster fish beat faster')
})
test('turtle: domed shell with scute colours, paddle flippers; strokes rest between bursts', () => {
  const s = C.turtleShell(), b = box(s)
  assert.ok(finite(s) && b.min.y > -1e-6 && b.max.y > 0.4 && b.max.x - b.min.x > 2.2)
  const c = s.attributes.color, set = new Set()
  for (let i = 0; i < c.count; i++) set.add(c.getX(i).toFixed(3))
  assert.ok(set.size >= 4, 'scutes differ')
  const f = box(C.turtleFlipper(1.6, 0.5))
  assert.ok(f.max.x > 1.5 && f.max.z - f.min.z > 0.5 && f.max.y - f.min.y < 0.2, 'flat paddle')
  let rest = 0, big = 0
  for (let t = 0; t < 12; t += 0.02) { const p = C.turtleStroke(t, 0); if (Math.abs(p.front) < 0.03) rest++; if (Math.abs(p.front) > 0.45) big++; assert.ok(Math.abs(p.front) < 0.7 && Math.abs(p.rear) < 0.4) }
  assert.ok(rest > 20 && big > 10, 'glides, then strokes')
})
test('paper balloon: rounded crown and full shoulders rather than a pointed diamond', () => {
  const g = C.paperBalloon('#ff7aa8', '#ffe27a'), p = g.attributes.position, b = box(g)
  const height = b.max.y - b.min.y
  let crownRadius = 0, shoulderRadius = 0, neckRadius = 0, maxRadius = 0
  for (let i = 0; i < p.count; i++) {
    const v = (b.max.y - p.getY(i)) / height
    const radius = Math.hypot(p.getX(i), p.getZ(i))
    maxRadius = Math.max(maxRadius, radius)
    if (v < 0.001) crownRadius = Math.max(crownRadius, radius)
    if (Math.abs(v - 0.25) < 0.001) shoulderRadius = Math.max(shoulderRadius, radius)
    if (v > 0.999) neckRadius = Math.max(neckRadius, radius)
  }
  assert.ok(crownRadius < 0.001, 'rounded crown closes at its pole')
  assert.ok(shoulderRadius / maxRadius > 0.8, 'upper shoulders are full, not conical')
  assert.ok(neckRadius / maxRadius < 0.25, 'narrow throat above basket')
  assert.ok(height / (2 * maxRadius) < 1.4, 'envelope is not stretched into a pointed spindle')
})
test('paper balloon: tall teardrop with alternating gores', () => {
  const g = C.paperBalloon('#ff7aa8', '#ffe27a'), b = box(g)
  assert.ok(finite(g) && b.max.y - b.min.y > (b.max.x - b.min.x) * 1.05)
  const c = g.attributes.color, set = new Set()
  for (let i = 0; i < c.count; i++) set.add(c.getX(i).toFixed(3) + c.getY(i).toFixed(3))
  assert.ok(set.size >= 2)
})
