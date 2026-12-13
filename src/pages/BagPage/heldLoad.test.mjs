import test from 'node:test'
import assert from 'node:assert/strict'
import { createHeldLoad } from './heldLoad.mjs'

function deferred() {
  let resolve, reject
  const promise = new Promise((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

test('an older bag response cannot overwrite a newer refresh', async () => {
  const first = deferred(), second = deferred()
  const requests = [first, second]
  const seen = []
  const loader = createHeldLoad(() => requests.shift().promise, (bag) => seen.push(bag))
  const a = loader.load(), b = loader.load()
  second.resolve({ lifeorb: 2 })
  await b
  first.resolve({ leftovers: 1 })
  await a
  assert.deepEqual(seen, [{ lifeorb: 2 }])
})

test('account cleanup discards outstanding bag responses', async () => {
  const pending = deferred()
  const seen = []
  const loader = createHeldLoad(() => pending.promise, (bag) => seen.push(bag))
  const result = loader.load()
  loader.dispose()
  pending.resolve({ leftovers: 3 })
  await result
  assert.deepEqual(seen, [])
})

test('an old request error cannot clear a newer successful bag', async () => {
  const first = deferred(), second = deferred()
  const requests = [first, second]
  const seen = []
  const loader = createHeldLoad(() => requests.shift().promise, (bag) => seen.push(bag))
  const a = loader.load(), b = loader.load()
  second.resolve({ charcoal: 1 })
  await b
  first.reject(new Error('offline'))
  await a
  assert.deepEqual(seen, [{ charcoal: 1 }])
})

test('a disposed account loader cannot start another read', async () => {
  let calls = 0
  const loader = createHeldLoad(async () => { calls++; return {} }, () => {})
  loader.dispose()
  await loader.load()
  assert.equal(calls, 0)
})
