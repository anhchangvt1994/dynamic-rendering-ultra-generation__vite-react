import test from 'node:test'
import assert from 'node:assert/strict'
import { battleSeed, selectGyms, pairRow } from './advisor-v2-dataset.mjs'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'

test('battle seeds are the fixed documented list', () => {
  assert.deepEqual([1, 2, 3].map(battleSeed), [7930, 15849, 23768])
})

test('opponent subsets: even = the 52 even positions, odd = the other 52, all = every encounter, no overlap between even and odd', () => {
  const even = selectGyms('even'), odd = selectGyms('odd'), all = selectGyms('all')
  assert.equal(all.length, GYMS.length)
  assert.equal(even.length + odd.length, all.length)
  assert.equal(even.length, 52)
  assert.equal(new Set([...even, ...odd].map((g) => g.id)).size, all.length)
  assert.throws(() => selectGyms('half'), /unknown subset/)
})

test('one pair: a fresh team vs one encounter gives readable features and one win flag per seed, identical when repeated', () => {
  const gym = GYMS.find((g) => g.id === 'kanto-brock')
  const a = pairRow({ teamSeed: 920000, gym, seeds: 2 })
  const b = pairRow({ teamSeed: 920000, gym, seeds: 2 })
  assert.deepEqual(a, b)
  assert.equal(a.features.length, 8)
  assert.ok(a.features.every(Number.isFinite))
  assert.equal(a.wins.length, 2)
  assert.ok(a.wins.every((w) => w === 0 || w === 1))
  assert.equal(a.teamSeed, 920000)
  assert.equal(a.gymId, 'kanto-brock')
  assert.equal(typeof a.held, 'boolean')
})

test('the seeds of a pair are a prefix: asking for 3 gives the same first 2 outcomes', () => {
  const gym = GYMS.find((g) => g.id === 'kanto-brock')
  const two = pairRow({ teamSeed: 920001, gym, seeds: 2 })
  const three = pairRow({ teamSeed: 920001, gym, seeds: 3 })
  assert.deepEqual(three.wins.slice(0, 2), two.wins)
})
