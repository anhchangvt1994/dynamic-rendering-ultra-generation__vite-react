import test from 'node:test'
import assert from 'node:assert/strict'
import { createGovernor, QUALITY_KEY } from './quality.mjs'

const feed = (g, ms, seconds, t) => { for (let i = 0; i < seconds * 10; i++) { t.now += 100; g.sample(ms) } }

test('governor drops a level after 2 s averaging > 20 ms and climbs after 10 s under 12 ms', () => {
  const t = { now: 0 }
  const seen = []
  const g = createGovernor({ now: () => t.now, onChange: (l) => seen.push(l), storage: null })
  assert.equal(g.level(), 'high')
  feed(g, 30, 1, t)
  assert.equal(g.level(), 'high', 'not yet 2 s')
  feed(g, 30, 1.5, t)
  assert.equal(g.level(), 'medium')
  feed(g, 30, 2.5, t)
  assert.equal(g.level(), 'low')
  feed(g, 30, 1, t)
  assert.equal(g.level(), 'low', 'never below low')
  feed(g, 8, 7, t)
  assert.equal(g.level(), 'low', 'not yet 10 s')
  feed(g, 8, 4, t)
  assert.equal(g.level(), 'medium')
  assert.deepEqual(seen, ['medium', 'low', 'medium'])
})

test('a forced level sticks; a broken localStorage falls back to auto', () => {
  const t = { now: 0 }
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  const g = createGovernor({ now: () => t.now, storage })
  g.force('low')
  feed(g, 5, 20, t)
  assert.equal(g.level(), 'low')
  assert.equal(store.get(QUALITY_KEY), 'low')
  assert.equal(createGovernor({ now: () => 0, storage }).level(), 'low', 'restored from storage')
  g.force(null)
  assert.equal(store.has(QUALITY_KEY) && store.get(QUALITY_KEY) !== 'auto' && store.get(QUALITY_KEY) !== '', false)
  const broken = { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
  const b = createGovernor({ now: () => 0, storage: broken })
  assert.equal(b.level(), 'high')
  assert.doesNotThrow(() => b.force('medium'))
  assert.equal(b.level(), 'medium')
})
