import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { REQUIRED_FRAMES, loadAtlas, uv } from './atlas.mjs'
import { generateAtlas } from '../../../../../scripts/pokemon-battle/build-fx-atlas.mjs'

const temp = () => fs.mkdtemp(path.join(os.tmpdir(), 'battle-fx-atlas-'))
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

test('atlas.json lists every required frame inside bounds with zero overlap and ≤ 1.5 MB', async () => {
  const dir = await temp()
  const result = await generateAtlas(dir)
  const json = JSON.parse(await fs.readFile(path.join(dir, 'atlas.json'), 'utf8'))
  const metadata = await result.image.metadata()
  assert.equal(metadata.width, json.size.width)
  assert.equal(metadata.height, json.size.height)
  const list = REQUIRED_FRAMES.map((name) => [name, json.frames[name]])
  for (const [name, f] of list) {
    assert.ok(f, `missing ${name}`)
    assert.ok(f.x >= 0 && f.y >= 0 && f.w > 0 && f.h > 0, name)
    assert.ok(f.x + f.w <= metadata.width && f.y + f.h <= metadata.height, name)
    if (name.endsWith('-loop') || name === 'smoke-puff' || name === 'explode' || name === 'water-burst') {
      assert.deepEqual([f.cols, f.rows, f.count], [4, 4, 16], name)
      assert.deepEqual([f.w, f.h], [4 * 128, 4 * 128], name)
    }
  }
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      assert.ok(!overlaps(list[i][1], list[j][1]), `${list[i][0]} overlaps ${list[j][0]}`)
    }
  }
  assert.ok((await fs.stat(path.join(dir, 'atlas.webp'))).size <= 1_500_000)
})

test('two builds with the same seed produce byte-identical atlas image and metadata', async () => {
  const a = await temp(), b = await temp()
  await generateAtlas(a, { seed: 17 })
  await generateAtlas(b, { seed: 17 })
  for (const file of ['atlas.webp', 'atlas.json']) assert.deepEqual(await fs.readFile(path.join(a, file)), await fs.readFile(path.join(b, file)), file)
})

test('uv and loadAtlas return normalized coordinates and browser-safe loader', async () => {
  const dir = await temp()
  await generateAtlas(dir)
  const json = JSON.parse(await fs.readFile(path.join(dir, 'atlas.json'), 'utf8'))
  const r0 = uv(json, 'fire-loop', 0)
  const r15 = uv(json, 'fire-loop', 15)
  assert.ok(r0.u0 >= 0 && r0.u1 <= 1 && r0.u0 < r0.u1 && r0.v0 < r0.v1)
  assert.ok(r15.u0 > r0.u0 && r15.v0 > r0.v0 && r15.u1 <= 1 && r15.v1 <= 1)
  const tex = { flipY: true, colorSpace: '' }
  const THREE = { SRGBColorSpace: 'srgb', TextureLoader: class { load(_u, ok) { ok(tex) } } }
  const loaded = await loadAtlas(THREE, '/fx/atlas.webp', { fetchMeta: async () => json })
  assert.equal(loaded.texture, tex)
  assert.equal(loaded.texture.flipY, false)
  assert.deepEqual(loaded.uv('smoke'), uv(json, 'smoke', 0))
})
