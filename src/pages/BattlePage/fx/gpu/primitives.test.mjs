import test from 'node:test'
import assert from 'node:assert/strict'
import { createParticles } from './particles.mjs'
import { createRibbon, ribbonPoints } from './ribbon.mjs'
import { createBeam } from './beam.mjs'
import { boltSegments, createBolt } from './bolt.mjs'
import { createShards } from './shards.mjs'
import { createFlipbook } from './flipbook.mjs'
import { createGlyph } from './glyph.mjs'
import { createDecal } from './decal.mjs'
import { createPost } from './post.mjs'

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

function stubThree() {
  const calls = { render: 0, dispose: 0 }
  class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.needsUpdate = false } }
  class InstancedBufferAttribute extends BufferAttribute {}
  class BufferGeometry {
    constructor() { this.attributes = {}; this.drawRange = { start: 0, count: 0 }; this.index = null }
    setAttribute(k, v) { this.attributes[k] = v }
    setIndex(v) { this.index = v }
    setDrawRange(s, c) { this.drawRange = { start: s, count: c } }
    dispose() { calls.dispose++ }
  }
  class PlaneGeometry extends BufferGeometry { constructor(w = 1, h = 1) { super(); this.w = w; this.h = h } }
  class InstancedBufferGeometry extends BufferGeometry { constructor() { super(); this.instanceCount = 0 } }
  class ShaderMaterial { constructor(o) { this.uniforms = o.uniforms ?? {}; this.opts = o } dispose() { calls.dispose++ } }
  class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.visible = true; this.frustumCulled = false } }
  class InstancedMesh extends Mesh { constructor(g, m, count) { super(g, m); this.count = 0; this.max = count; this.instanceMatrix = { needsUpdate: false }; this.instanceColor = null } setMatrixAt() {} setColorAt() {} }
  class Points extends Mesh {}
  class Scene { constructor() { this.children = [] } add(x) { this.children.push(x) } remove(x) { this.children = this.children.filter((c) => c !== x) } }
  class OrthographicCamera { constructor() { this.position = { z: 1 } } updateProjectionMatrix() {} }
  class WebGLRenderTarget {
    constructor(w, h) { this.width = w; this.height = h; this.texture = { id: Math.random() } }
    setSize(w, h) { this.width = w; this.height = h }
    dispose() { calls.dispose++ }
  }
  class Color { constructor(c) { this.set(c) } set(c) { const s = String(c ?? '#ffffff').replace('#', ''); this.r = parseInt(s.slice(0, 2) || 'ff', 16) / 255; this.g = parseInt(s.slice(2, 4) || 'ff', 16) / 255; this.b = parseInt(s.slice(4, 6) || 'ff', 16) / 255; return this } }
  class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y } set(x, y) { this.x = x; this.y = y; return this } }
  class Matrix4 { makeTranslation() { return this } makeRotationZ() { return this } makeScale() { return this } multiply() { return this } compose() { return this } }
  class Quaternion { setFromAxisAngle() { return this } }
  class Vector3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this } }
  const renderer = {
    targets: [],
    setRenderTarget(t) { this.current = t },
    clear() {},
    render() { calls.render++ },
  }
  const THREE = {
    BufferAttribute, InstancedBufferAttribute, BufferGeometry, PlaneGeometry, InstancedBufferGeometry,
    ShaderMaterial, Mesh, InstancedMesh, Points, Scene, OrthographicCamera, WebGLRenderTarget, Color, Vector2, Vector3, Matrix4, Quaternion,
    AdditiveBlending: 2, NormalBlending: 1, DoubleSide: 2, LinearFilter: 1, RGBAFormat: 2, UnsignedByteType: 3, HalfFloatType: 4,
  }
  const atlas = { texture: { id: 'atlas' }, uv: () => ({ u0: 0, v0: 0, u1: 0.0625, v1: 0.14 }) }
  const ctx = { renderer, scenes: { under: new Scene(), over: new Scene() }, size: { width: 640, height: 360, cssW: 640, cssH: 360 }, atlas }
  return { THREE, calls, ctx }
}

test('boltSegments: connected from start to end, branches stay within 30% of main length, same seed same bolt', () => {
  const from = { x: 100, y: 200 }, to = { x: 500, y: 200 }
  const a = boltSegments(from, to, 42, 3)
  const b = boltSegments(from, to, 42, 3)
  assert.deepEqual(a, b)
  const main = a.filter((s) => s.branch === 0)
  assert.ok(main.length >= 4)
  assert.deepEqual(main[0].a, from)
  assert.deepEqual(main[main.length - 1].b, to)
  for (let i = 1; i < main.length; i++) assert.deepEqual(main[i].a, main[i - 1].b)
  const mainLen = dist(from, to)
  const branches = a.filter((s) => s.branch > 0)
  assert.ok(branches.length > 0)
  for (const seg of branches) assert.ok(dist(seg.a, seg.b) <= mainLen * 0.3 + 1e-6)
})

test('ribbonPoints: width tapers to 0 at the tail; arc stays within from-to bounding box plus 40%', () => {
  const from = { x: 100, y: 180 }, to = { x: 420, y: 180 }
  for (const path of ['line', 'arc', 'spiral', 'wave']) {
    const pts = ribbonPoints(path, 0.7, 24, from, to)
    assert.ok(pts.length >= 8, path)
    assert.ok(pts[0].w <= 0.5, `${path} tail width ${pts[0].w}`)
    assert.ok(pts[pts.length - 1].w > pts[0].w, path)
  }
  const arc = ribbonPoints('arc', 1, 20, from, to)
  const span = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))
  const pad = span * 0.4
  const minX = Math.min(from.x, to.x) - pad, maxX = Math.max(from.x, to.x) + pad
  const minY = Math.min(from.y, to.y) - pad, maxY = Math.max(from.y, to.y) + pad
  for (const p of arc) assert.ok(p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY, JSON.stringify(p))
})

test('each primitive adds one mesh per layer (1 draw call however many jobs it holds) and disposes cleanly', () => {
  const factories = [
    ['particles', createParticles, { count: 40, frame: 'flame', color: '#ff6a24', accent: '#ffe766', from: { x: 100, y: 100 }, to: { x: 400, y: 100 }, spread: 20, speed: 60, gravity: 0, drag: 0.9, size: [12, 24], life: [0.2, 0.5], stretch: 1, additive: true, seed: 3 }],
    ['ribbon', createRibbon, { path: 'arc', from: { x: 100, y: 100 }, to: { x: 400, y: 100 }, width: 22, frame: 'flame', color: '#ff6a24', scroll: 2 }],
    ['beam', createBeam, { from: { x: 100, y: 100 }, to: { x: 400, y: 100 }, core: '#ffffff', shell: '#88e7ff', color: '#35b8ff', noise: 1, width: 28 }],
    ['bolt', createBolt, { from: { x: 100, y: 100 }, to: { x: 400, y: 100 }, branches: 3, color: '#ffe34d', flicker: 1, seed: 7 }],
    ['shards', createShards, { kind: 'ice', count: 16, at: { x: 300, y: 150 }, burst: 90, gravity: 180, seed: 5 }],
    ['flipbook', createFlipbook, { frame: 'fire-loop', at: { x: 300, y: 150 }, size: 96, fps: 24, color: '#ff6a24' }],
    ['glyph', createGlyph, { frame: 'rune-floor', at: { x: 300, y: 150 }, radius: 48, spin: 2, color: '#ed72bc', rings: 2 }],
    ['decal', createDecal, { frame: 'scorch', cell: { x: 300, y: 150, w: 72, h: 72 }, color: '#ff6a24', age: 0.3 }],
  ]
  for (const [name, factory, params] of factories) {
    const { THREE, ctx, calls } = stubThree()
    const inst = factory(THREE, ctx)
    assert.ok(ctx.scenes.over.children.length <= 1 && ctx.scenes.under.children.length <= 1, `${name} must use ≤ 1 object per scene`)
    const jobs = Array.from({ length: 6 }, (_, i) => ({ layer: 'over', primitive: name, t0: 0, t1: 1, clock: 'beat', params: { ...params, seed: i + 1 } }))
    inst.draw(jobs, { beat: 0.4, wall: 1 }, { quality: 'high', layer: 'over', size: ctx.size })
    assert.ok(ctx.scenes.over.children.length <= 1, `${name} still 1 object after 6 jobs`)
    inst.draw([], { beat: 0.4, wall: 1 }, { quality: 'high', layer: 'over', size: ctx.size })
    if (ctx.scenes.over.children[0]) assert.equal(ctx.scenes.over.children[0].visible, false, `${name} hides when empty`)
    const before = calls.dispose
    inst.dispose()
    assert.ok(calls.dispose > before, `${name} disposes GPU resources`)
  }
})

test('the post chain uses ≤ 8 passes at high, 0 bloom passes at medium, no passes at low', () => {
  const { THREE, calls, ctx } = stubThree()
  const post = createPost(THREE, ctx)
  post.resize(640, 360)
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera()
  const fx = { bloom: { threshold: 0.65, strength: 0.7 }, shock: [{ at: { x: 300, y: 150 }, r: 80, t: 0.4 }], heat: [] }

  calls.render = 0
  const high = post.render(scene, camera, fx, 'high')
  assert.ok(high.postPasses <= 8 && high.bloomPasses > 0, JSON.stringify(high))

  calls.render = 0
  const med = post.render(scene, camera, fx, 'medium')
  assert.equal(med.bloomPasses, 0)
  assert.ok(med.postPasses <= 1, JSON.stringify(med))

  calls.render = 0
  const low = post.render(scene, camera, fx, 'low')
  assert.equal(low.postPasses, 0)
  assert.equal(low.bloomPasses, 0)
  post.dispose()
})
