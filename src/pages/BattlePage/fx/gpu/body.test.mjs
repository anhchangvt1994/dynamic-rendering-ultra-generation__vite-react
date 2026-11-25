import test from 'node:test'
import assert from 'node:assert/strict'
import { BODY_KINDS, createBody } from './body.mjs'

function stub() {
  const stats = { dispose: 0, textures: 0 }
  class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize } }
  class BufferGeometry { constructor() { this.attributes = {} } setAttribute(k, v) { this.attributes[k] = v } setIndex() {} dispose() { stats.dispose++ } }
  class ShaderMaterial { constructor(o) { this.uniforms = o.uniforms ?? {}; this.opts = o } dispose() { stats.dispose++ } }
  class Texture { constructor(img) { this.image = img; stats.textures++ } dispose() { stats.dispose++ } }
  class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.visible = true } }
  class Scene { constructor() { this.children = [] } add(x) { this.children.push(x) } }
  const THREE = { BufferAttribute, BufferGeometry, ShaderMaterial, Texture, Mesh, NormalBlending: 1, DoubleSide: 2, LinearFilter: 1 }
  const sprites = { a: { img: { naturalWidth: 100, naturalHeight: 50 }, x: 200, y: 160, w: 120, h: 120, flip: false } }
  const stage = { scenes: { under: new Scene(), over: new Scene() }, size: { width: 640, height: 360, cssW: 640, cssH: 360 }, spriteOf: (uid) => sprites[uid] ?? null }
  return { THREE, stage, stats }
}

test('BODY_KINDS has a silhouette-masked shader for burn, freeze, paralysis and poison', () => {
  for (const k of ['burn', 'freeze', 'paralysis', 'poison', 'toxic']) assert.equal(typeof BODY_KINDS[k], 'number', k)
})

test('createBody draws one silhouette-masked mesh per body job with the sprite texture, hides unused meshes and ignores unknown sprites', () => {
  const { THREE, stage, stats } = stub()
  const body = createBody(THREE, stage)
  const jobs = [
    { layer: 'over', primitive: 'body', t0: 0, t1: Infinity, clock: 'wall', params: { kind: 'burn', uid: 'a', color: '#ff6a24' } },
    { layer: 'over', primitive: 'body', t0: 0, t1: Infinity, clock: 'wall', params: { kind: 'freeze', uid: 'a', color: '#88e7ff' } },
    { layer: 'over', primitive: 'body', t0: 0, t1: Infinity, clock: 'wall', params: { kind: 'poison', uid: 'ghost', color: '#a855f7' } },
  ]
  body.draw(jobs, { beat: 0, wall: 3 }, { layer: 'over', size: stage.size })
  const visible = stage.scenes.over.children.filter((m) => m.visible)
  assert.equal(visible.length, 2)
  assert.equal(visible[0].material.uniforms.uKind.value, BODY_KINDS.burn)
  assert.equal(visible[1].material.uniforms.uKind.value, BODY_KINDS.freeze)
  assert.equal(stats.textures, 1, 'one texture is shared by every effect on the same sprite')
  body.draw([], { beat: 0, wall: 3 }, { layer: 'over', size: stage.size })
  assert.equal(stage.scenes.over.children.filter((m) => m.visible).length, 0)
  body.dispose()
  assert.ok(stats.dispose >= 2)
})
