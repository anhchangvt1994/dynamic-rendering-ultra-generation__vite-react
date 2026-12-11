import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const require = createRequire(import.meta.url)
require('sucrase/register')
const sharp = require('sharp')
const { mobileAnimation, ensureMobileAnimation } = require('./mobile.ts')
const scratch = process.env.IMAGE_BUILD_TEST_TMP || os.tmpdir()

async function fixture(width = 320, height = 160, delays = Array(10).fill(20)) {
  const raw = Buffer.alloc(width * height * 4 * delays.length)
  for (let f = 0; f < delays.length; f++) {
    for (let y = height / 4; y < height * 3 / 4; y++)
      for (let x = width / 4; x < width * 3 / 4; x++) {
        const i = ((f * height + y) * width + x) * 4
        raw[i] = f * 20; raw[i + 1] = 180; raw[i + 3] = 255
      }
  }
  return sharp(raw, { raw: { width, height: height * delays.length, channels: 4, pageHeight: height } })
    .webp({ lossless: true, delay: delays, loop: 3 }).toBuffer()
}

test('high-frame local animation converts without exceeding stacked input pixel limit', async (t) => {
  const file = path.resolve('pokemon-art/92/anim.webp')
  let source
  try { source = await fs.readFile(file) } catch { return t.skip('local high-frame corpus not installed') }
  const original = await sharp(source).metadata()
  assert.ok(original.width * original.height * original.pages > 268402689)
  const output = await mobileAnimation(source)
  const meta = await sharp(output).metadata()
  assert.equal(meta.width, 256)
  assert.equal(meta.delay.reduce((a, b) => a + b, 0), original.delay.reduce((a, b) => a + b, 0))
  assert.equal(meta.loop, original.loop)
})

test('mobile caps dimensions and fps, preserves duration, alpha and loop', async () => {
  const source = await fixture()
  const out = await mobileAnimation(source)
  const meta = await sharp(out, { animated: true }).metadata()
  assert.equal(meta.width, 256)
  assert.equal(meta.pageHeight, 128)
  assert.equal(meta.loop, 3)
  assert.ok(meta.hasAlpha)
  assert.equal(meta.delay.reduce((a, b) => a + b, 0), 200)
  assert.ok(meta.delay.every(d => d >= 1000 / 24))
  assert.ok(meta.pages < 10)
  const pixels = await sharp(out).ensureAlpha().raw().toBuffer()
  assert.equal(pixels[3], 0)
  assert.equal(pixels[(64 * 256 + 128) * 4 + 3], 255)
})

test('short trailing frames are merged without losing duration; portrait stays bounded', async () => {
  const meta = await sharp(await mobileAnimation(await fixture(160, 320, [20, 20, 20, 20, 20, 20, 20])), { animated: true }).metadata()
  assert.equal(meta.width, 128)
  assert.equal(meta.pageHeight, 256)
  // A sub-42ms tail must not introduce a fast final frame.
  assert.deepEqual(meta.delay, [60, 80])
})

test('small inputs are not enlarged and already slow variable timing survives', async () => {
  const meta = await sharp(await mobileAnimation(await fixture(80, 40, [70, 130, 90])), { animated: true }).metadata()
  assert.equal(meta.width, 80)
  assert.equal(meta.pageHeight, 40)
  assert.deepEqual(meta.delay, [70, 130, 90])
})

test('CLI skipped builds backfill mobile without touching base art, including --failed', async () => {
  const root = await fs.mkdtemp(path.join(scratch, 'mobile-cli-'))
  const dir = path.join(root, '25')
  try {
    await fs.mkdir(dir)
    const { RIG_VERSION } = require('./rig/build.ts')
    const { PIPELINE_VERSION } = require('./pipeline.ts')
    const stamp = JSON.stringify({ rig: RIG_VERSION, pipeline: PIPELINE_VERSION, source: 3,
      size: 512, quality: 95, sheetQuality: 98, kind: 'animated' })
    await fs.writeFile(path.join(dir, 'build.json'), stamp)
    const source = await fixture()
    await fs.writeFile(path.join(dir, 'anim.webp'), source)
    for (const file of ['rig.json', 'sheet-0.webp', 'flow.webp', 'flow-lo.webp', 'eye.png', 'region.png'])
      await fs.writeFile(path.join(dir, file), 'untouched')
    const run = (extra = []) => promisify(execFile)(process.execPath,
      [path.resolve('tools/image-build/cli.cjs'), '--ids', '25', '--out', root, '--jobs', '1', '--gpu-jobs', '1', ...extra],
      { timeout: 15000, env: { ...process.env, ANIMATED_SIZE: '512', ANIMATED_QUALITY: '95' } })
    await run()
    assert.ok((await fs.stat(path.join(dir, 'anim-mobile.webp'))).size)
    await fs.rm(path.join(dir, 'anim-mobile.webp'))
    await run(['--failed'])
    assert.ok((await fs.stat(path.join(dir, 'anim-mobile.webp'))).size)
    assert.equal(await fs.readFile(path.join(dir, 'build.json'), 'utf8'), stamp)
    assert.deepEqual(await fs.readFile(path.join(dir, 'anim.webp')), source)
    assert.equal(await fs.readFile(path.join(dir, 'rig.json'), 'utf8'), 'untouched')
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})

test('backfill is incremental and repairs changed source, corrupt output or metadata', async () => {
  const dir = await fs.mkdtemp(path.join(scratch, 'mobile-test-'))
  try {
    await fs.writeFile(path.join(dir, 'anim.webp'), await fixture())
    await fs.writeFile(path.join(dir, 'build.json'), '{"sentinel":true}')
    assert.equal(await ensureMobileAnimation(dir), true)
    const before = await fs.stat(path.join(dir, 'anim-mobile.webp'))
    assert.equal(await ensureMobileAnimation(dir), false)
    assert.equal((await fs.stat(path.join(dir, 'anim-mobile.webp'))).mtimeMs, before.mtimeMs)
    await fs.writeFile(path.join(dir, 'anim-mobile.webp'), 'broken')
    assert.equal(await ensureMobileAnimation(dir), true)
    await fs.writeFile(path.join(dir, 'anim-mobile.json'), '{}')
    assert.equal(await ensureMobileAnimation(dir), true)
    await fs.writeFile(path.join(dir, 'anim.webp'), await fixture(80, 40, [70, 130, 90]))
    assert.equal(await ensureMobileAnimation(dir), true)
    assert.equal((await sharp(await fs.readFile(path.join(dir, 'anim-mobile.webp'))).metadata()).width, 80)
    const valid = await fs.readFile(path.join(dir, 'anim-mobile.webp'))
    await fs.writeFile(path.join(dir, 'anim.webp'), 'bad source')
    await assert.rejects(ensureMobileAnimation(dir))
    assert.deepEqual(await fs.readFile(path.join(dir, 'anim-mobile.webp')), valid)
    assert.equal(await fs.readFile(path.join(dir, 'build.json'), 'utf8'), '{"sentinel":true}')
    assert.ok(!(await fs.readdir(dir)).some(n => n.endsWith('.tmp')))
  } finally { await fs.rm(dir, { recursive: true, force: true }) }
})
