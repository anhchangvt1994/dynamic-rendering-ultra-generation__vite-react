import test from 'node:test'
import assert from 'node:assert/strict'
import { matchRoster } from './copy.mjs'

const owned = [
  { uid: 'p-low', species: 25, level: 10, eligible: true },
  { uid: 'p-close', species: 25, level: 29, eligible: true },
  { uid: 'char', species: 6, level: 40, eligible: true },
  { uid: 'locked', species: 150, level: 70, eligible: false },
]

test('duplicate species consume distinct owned eligible individuals, closest level first', () => {
  const result = matchRoster([{ species: 25, level: 30 }, { species: 25, level: 30 }], owned, 6)
  assert.deepEqual(result.ids, ['p-close', 'p-low'])
  assert.deepEqual(result.missing, [])
  assert.deepEqual(result.overflow, [])
})

test('ineligible and absent Pokémon stay explicit gaps, never fabricated roster IDs', () => {
  const result = matchRoster([{ species: 150, level: 70 }, { species: 9999 }], owned, 6)
  assert.deepEqual(result.ids, [])
  assert.deepEqual(result.missing, [{ index: 0, species: 150 }, { index: 1, species: 9999 }])
})

test('unlocked slots bound the copied roster and preserve order, overflow is reported separately', () => {
  const result = matchRoster([{ species: 25, level: 10 }, { species: 6 }], owned, 1)
  assert.equal(result.ids.length, 1)
  assert.equal(result.ids[0], 'p-low')
  assert.deepEqual(result.overflow, [{ index: 1, species: 6 }])
})

test('matching never mutates owned builds or source snapshot', () => {
  const source = [{ species: 25, level: 30, item: 'lifeorb', moves: ['thunderbolt'] }]
  const before = structuredClone({ source, owned })
  matchRoster(source, owned, 6)
  assert.deepEqual({ source, owned }, before)
})

test('empty/malformed inputs and invalid slot counts produce no unsafe roster', () => {
  assert.deepEqual(matchRoster(null, null, 6).ids, [])
  assert.deepEqual(matchRoster([{ species: 25 }], owned, 0).ids, [])
  assert.deepEqual(matchRoster([{ species: 25 }], owned, NaN).ids, [])
  assert.deepEqual(matchRoster([{ species: -1 }, null], owned, 6).ids, [])
})

test('duplicate owned records cannot reuse a single UUID and equal levels tie by ID', () => {
  const pool = [{ uid: 'b', species: 25, eligible: true }, { uid: 'a', species: 25, eligible: true }, { uid: 'a', species: 25, eligible: true }]
  const result = matchRoster([{ species: 25 }, { species: 25 }, { species: 25 }], pool, 6)
  assert.deepEqual(result.ids, ['a', 'b'])
  assert.deepEqual(result.missing, [{ index: 2, species: 25 }])
})
