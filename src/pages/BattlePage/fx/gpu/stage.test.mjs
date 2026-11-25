import test from 'node:test'
import assert from 'node:assert/strict'
import { createStage } from './stage.mjs'

function harness() {
  const stats = { renderer: 0, render: 0, copy: 0, disposed: 0, hidden: 0, jobs: [] }
  let created = 0
  const canvas = () => ({ width: 0, height: 0, style: {}, clientWidth: 10, clientHeight: 10, getContext: () => ({ drawImage() { stats.copy++ }, setTransform() {}, createImageData(w,h) { return { data: new Uint8ClampedArray(w*h*4) } }, putImageData() {}, clearRect() {} }) })
  class Renderer {
    constructor({ canvas: gl }) { stats.renderer++; this.domElement = gl; this.info = { render: { calls: 0 }, memory: { geometries: 0, textures: 0 } }; this.context = { getExtension: () => ({ loseContext() {} }) } }
    setPixelRatio(x) { this.dpr = x }
    setSize(w, h) { this.domElement.width = w; this.domElement.height = h }
    setRenderTarget(t) { this.target = t }
    clear() {}
    render(scene) { stats.render++; stats.jobs.push([scene.name, this.target, scene.userData.jobs]) }
    dispose() { stats.disposed++ }
    getContext() { return this.context }
  }
  const THREE = {
    WebGLRenderer: Renderer,
    Scene: class { constructor() { this.children = []; this.userData = {}; } add(x) { this.children.push(x) } },
    OrthographicCamera: class { constructor() { this.position = {} } updateProjectionMatrix() {} },
    WebGLRenderTarget: class { constructor(w, h) { this.width = w; this.height = h } setSize(w,h) { this.width=w; this.height=h } dispose() {} },
    LinearFilter: 1, RGBAFormat: 2, UnsignedByteType: 3,
  }
  const createCanvas = () => { const c = canvas(); c.id = ++created; return c }
  return { THREE, stats, canvas, createCanvas }
}

test('one renderer serves under and over passes; each pass copies to its 2D output', () => {
  const { THREE, stats, canvas, createCanvas } = harness()
  const under = canvas(), over = canvas()
  const stage = createStage({ THREE, under, over, dpr: 1, quality: 'high', createCanvas })
  stage.registerPrimitive('probe', () => ({ draw(jobs, t) { this.last = [jobs, t] }, dispose() {} }))
  stage.frame([
    { layer: 'under', primitive: 'probe', t0: 0, t1: 1, clock: 'beat' },
    { layer: 'over', primitive: 'probe', t0: 0, t1: 1, clock: 'wall' },
  ], 0.5, 100)
  assert.equal(stats.renderer, 1)
  assert.equal(stats.render, 2)
  assert.equal(stats.copy, 2)
  assert.deepEqual(stats.jobs.map((x) => x[0]), ['under', 'over'])
})
test('low quality draws one over pass and does not use the under output', () => {
  const { THREE, stats, canvas, createCanvas } = harness()
  const under = canvas(), over = canvas()
  const stage = createStage({ THREE, under, over, dpr: 1, quality: 'low', createCanvas })
  stage.frame([{ layer: 'under', primitive: 'missing', t0: 0, t1: 1, clock: 'beat' }, { layer: 'over', primitive: 'missing', t0: 0, t1: 1, clock: 'wall' }], 0.5, 100)
  assert.equal(stats.render, 1)
  assert.equal(stats.copy, 1)
  assert.equal(stats.jobs[0][0], 'over')
})
test('dispose releases the renderer and primitives and stops future frames', () => {
  const { THREE, stats, canvas, createCanvas } = harness()
  const stage = createStage({ THREE, under: canvas(), over: canvas(), dpr: 1, quality: 'high', createCanvas })
  stage.registerPrimitive('probe', () => ({ draw() {}, dispose() { stats.disposed++ } }))
  stage.frame([{ layer: 'under', primitive: 'probe', t0: 0, t1: 1, clock: 'beat' }], 0.5, 100)
  stage.dispose()
  const n = stats.render
  stage.frame([{ layer: 'under', primitive: 'probe', t0: 0, t1: 1, clock: 'beat' }], 0.5, 100)
  assert.equal(stats.render, n)
  assert.equal(stats.disposed, 2)
})
test('each job uses its own beat or wall clock', () => {
  const { THREE, stats, canvas, createCanvas } = harness()
  const stage = createStage({ THREE, under: canvas(), over: canvas(), dpr: 1, quality: 'high', createCanvas })
  stage.registerPrimitive('probe', () => ({ draw(jobs, t) { stats.jobs.push(...jobs.map((j) => ({ clock: j.clock, now: t[j.clock] }))) }, dispose() {} }))
  stage.frame([{ layer: 'under', primitive: 'probe', t0: 0, t1: 1, clock: 'beat' }], 0.25, 900)
  stage.frame([{ layer: 'under', primitive: 'probe', t0: 0, t1: 1000, clock: 'wall' }], 0.25, 900)
  assert.ok(stats.jobs.some((x) => x.clock === 'beat' && x.now === 0.25))
  assert.ok(stats.jobs.some((x) => x.clock === 'wall' && x.now === 900))
})
