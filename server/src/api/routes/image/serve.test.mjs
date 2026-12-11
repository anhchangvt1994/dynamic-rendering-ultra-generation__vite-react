import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { transform } = require('sucrase')
function fixture() {
  const exports = {}
  const reads = []
  vm.runInNewContext(transform(fs.readFileSync(new URL('./serve.ts', import.meta.url), 'utf8'), { transforms: ['typescript', 'imports'] }).code, {
    exports, Buffer, console: { log() {} }, require(id) {
      if (id === 'fs') return { promises: { readFile: async (file) => { reads.push(file); if (file.includes('missing')) throw Error('missing'); return Buffer.from(path.basename(file)) } } }
      if (id === 'path') return path
      if (id.includes('PathHandler')) return { getPokemonArtPath: () => path.resolve('art-fixture') }
      if (id === './rigFiles') return { rigFileType: () => null }
      throw Error(id)
    },
  })
  return { ...exports, reads }
}
test('mobile endpoint reads mobile animation, desktop remains unchanged', async () => {
  const f = fixture()
  const mobile = await f.serveImage('/api/image/mobile/25.webp')
  assert.equal(mobile.status, 200)
  assert.equal(mobile.body.toString(), 'anim-mobile.webp')
  assert.equal((await f.serveImage('/api/image/25.webp')).body.toString(), 'anim.webp')
})
test('Express and Fastify register the mobile URL and return the selected file', async () => {
  for (const filename of ['index.ts', 'index.fastify.ts']) {
    const routes = new Map()
    const exports = {}
    vm.runInNewContext(transform(fs.readFileSync(new URL('./' + filename, import.meta.url), 'utf8'), { transforms: ['typescript', 'imports'] }).code, {
      exports, require: () => ({ serveImage: async () => ({ status: 200, type: 'image/webp', cache: 'public', body: Buffer.from('mobile') }), serveRig() {} }),
    })
    exports.default.init({ get: (url, handler) => routes.set(url, handler) })
    const reply = { status() { return this }, code() { return this }, type() { return this }, header() { return this }, setHeader() {}, end(body) { this.body = body }, send(body) { this.body = body } }
    await routes.get('/api/image/mobile/:file')({ path: '/api/image/mobile/25.webp', url: '/api/image/mobile/25.webp' }, reply)
    assert.equal(reply.body.toString(), 'mobile')
  }
})

test('missing mobile and malformed paths return uncached 404', async () => {
  const f = fixture()
  for (const url of ['/api/image/mobile/missing.webp', '/api/image/mobile/../25.webp', '/api/image/mobile/a/b.webp']) {
    const r = await f.serveImage(url)
    assert.equal(r.status, 404)
    assert.equal(r.cache, 'no-cache')
  }
  assert.equal(f.reads.length, 1)
})
