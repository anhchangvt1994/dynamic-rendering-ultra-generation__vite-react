import test from 'node:test'
import assert from 'node:assert/strict'
import { avatarChain, cellChain, preload, showdownId, spriteChain, staticChain, warmArt } from './sprites.mjs'

test('Showdown ids drop punctuation', () => {
  assert.equal(showdownId(25), 'pikachu')
  assert.equal(showdownId(122), 'mrmime')
  assert.equal(showdownId(250), 'hooh')
  assert.equal(showdownId(0), null)
  assert.equal(showdownId(2000), null)
})
test('pixel sprite chain: animated gif first, a static sprite last, front and back differ', () => {
  const front = spriteChain(25, 'front')
  const back = spriteChain(25, 'back')
  assert.match(front[0], /\/sprites\/ani\/pikachu\.gif$/)
  assert.match(back[0], /\/sprites\/ani-back\/pikachu\.gif$/)
  assert.match(front.at(-1), /sprites\/pokemon\/25\.png$/)
  assert.ok(front.length >= 2)
  assert.equal(new Set(front).size, front.length)
  assert.match(spriteChain(0, 'front')[0], /pokemon\/0\.png$/, 'an unknown species still gets a chain')
})
test('avatar chain: our animated webp, then the artwork, then the small sprite', () => {
  const chain = avatarChain(25)
  assert.equal(chain[0], '/api/image/25.webp')
  assert.ok(chain.length >= 3)
  assert.match(chain.at(-1), /sprites\/pokemon\/25\.png$/)
  assert.equal(new Set(chain).size, chain.length)
})
test('preload returns the first url that loads, in order', async () => {
  const tried = []
  const loader = async (url) => { tried.push(url); return url.endsWith('b') }
  assert.equal(await preload(['a', 'b', 'c'], { loader }), 'b')
  assert.deepEqual(tried, ['a', 'b'])
})
test('preload gives up with null when everything fails', async () => {
  assert.equal(await preload(['a', 'b'], { loader: async () => false }), null)
  assert.equal(await preload([], { loader: async () => true }), null)
})
test('a hanging url cannot stall the chain: the deadline moves on, and the whole call is bounded', async () => {
  const loader = (url) => (url === 'slow' ? new Promise(() => {}) : Promise.resolve(url === 'ok'))
  const t0 = performance.now()
  assert.equal(await preload(['slow', 'ok'], { loader, timeoutMs: 60 }), 'ok')
  assert.ok(performance.now() - t0 < 400)
  const t1 = performance.now()
  assert.equal(await preload(['slow', 'slow', 'slow'], { loader, timeoutMs: 40 }), null)
  assert.ok(performance.now() - t1 < 400)
})
test('a loader that throws counts as a failure', async () => {
  const loader = async (url) => { if (url === 'boom') throw new Error('x'); return true }
  assert.equal(await preload(['boom', 'fine'], { loader }), 'fine')
})

test('portrait cards use still pictures only: artwork first, then the small sprite, never the animated webp', () => {
  const chain = staticChain(6)
  assert.match(chain[0], /official-artwork\/6\.png$/)
  assert.match(chain.at(-1), /sprites\/pokemon\/6\.png$/)
  assert.ok(chain.every((u) => !/\.webp$|\.gif$/.test(u)))
})
test('field cells use our /api/image picture first, then the still ones', () => {
  const chain = cellChain(6)
  assert.equal(chain[0], '/api/image/6.webp')
  assert.deepEqual(chain.slice(1), staticChain(6))
})

test('our own /api/image picture gets 12 s before the chain moves on, other hosts 4 s, unless a limit is given', async () => {
  const waits = []
  const realSet = globalThis.setTimeout
  globalThis.setTimeout = (fn, ms, ...rest) => { waits.push(ms); return realSet(fn, 0, ...rest) }
  try {
    const never = () => new Promise(() => {})
    await preload(['/api/image/25.webp', 'https://x/25.png'], { loader: never })
    await preload(['/api/image/25.webp'], { loader: never, timeoutMs: 50 })
  } finally { globalThis.setTimeout = realSet }
  assert.deepEqual(waits, [12000, 4000, 50])
})

test('warmArt asks for each species once, waits for them all, and never rejects', async () => {
  const asked = []
  const loader = async (url) => { asked.push(url); if (url.includes('/9.')) throw new Error('nope'); return true }
  await warmArt([25, 25, 9, 0, null], { loader })
  assert.deepEqual(asked.sort(), ['/api/image/25.webp', '/api/image/9.webp'])
})

test('warmArt gives up waiting after waitMs: a stuck picture cannot hold the battle back', async () => {
  const t0 = Date.now()
  await warmArt([1], { loader: () => new Promise(() => {}), waitMs: 50 })
  assert.ok(Date.now() - t0 < 500)
})
