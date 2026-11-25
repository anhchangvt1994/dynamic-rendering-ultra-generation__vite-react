import test from 'node:test'
import assert from 'node:assert/strict'
import { VFX_KINDS, createVfx } from './vfx.mjs'

function stub() {
  const stats = { dispose: 0 }
  class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.needsUpdate = false } }
  class InstancedBufferAttribute extends BufferAttribute {}
  class BufferGeometry {
    constructor() { this.attributes = {}; this.index = null }
    setAttribute(k, v) { this.attributes[k] = v }
    setIndex(v) { this.index = v }
    dispose() { stats.dispose++ }
  }
  class InstancedBufferGeometry extends BufferGeometry { constructor() { super(); this.instanceCount = 0 } }
  class ShaderMaterial { constructor(o) { this.uniforms = o.uniforms ?? {}; this.opts = o } dispose() { stats.dispose++ } }
  class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.visible = true; this.frustumCulled = false } }
  class Scene { constructor() { this.children = [] } add(x) { this.children.push(x) } remove(x) { this.children = this.children.filter((c) => c !== x) } }
  const THREE = { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, ShaderMaterial, Mesh, NormalBlending: 1, AdditiveBlending: 2, DoubleSide: 2 }
  const stage = { scenes: { under: new Scene(), over: new Scene() }, size: { width: 640, height: 360, cssW: 640, cssH: 360 } }
  return { THREE, stage, stats }
}

test('VFX_KINDS covers every bespoke set-piece shader (hero moves, terrain, trick room, stats, status)', () => {
  for (const k of ['tidal', 'fissure', 'psychic', 'shadow', 'barrage', 'flame', 'bolt', 'frost', 'grassy', 'trickroom', 'stat', 'rain', 'status']) {
    assert.equal(typeof VFX_KINDS[k], 'number', k)
  }
})

test('createVfx draws any number of set-piece jobs in a single instanced mesh per layer and disposes cleanly', () => {
  const { THREE, stage, stats } = stub()
  const vfx = createVfx(THREE, stage)
  assert.equal(stage.scenes.under.children.length, 1)
  assert.equal(stage.scenes.over.children.length, 1)
  const jobs = Object.keys(VFX_KINDS).map((kind, i) => ({
    layer: 'over', primitive: 'vfx', t0: 0, t1: 1, clock: 'beat',
    params: { kind, at: { x: 200 + i * 10, y: 180 }, from: { x: 140, y: 180 }, to: { x: 460, y: 180 }, w: 240, h: 180, color: '#ff6a24', accent: '#ffe766', power: 1, seed: i + 1 },
  }))
  vfx.draw(jobs, { beat: 0.45, wall: 2 }, { layer: 'over', size: stage.size })
  assert.equal(stage.scenes.over.children[0].visible, true)
  assert.equal(stage.scenes.over.children[0].geometry.instanceCount, jobs.length)
  vfx.draw([], { beat: 0.45, wall: 2 }, { layer: 'over', size: stage.size })
  assert.equal(stage.scenes.over.children[0].visible, false)
  vfx.dispose()
  assert.ok(stats.dispose >= 4)
})

test('VFX_KINDS includes inferno for omnidirectional fire eruptions (cast/impact)', () => {
  assert.equal(typeof VFX_KINDS.inferno, 'number')
})
