import test from 'node:test'
import assert from 'node:assert/strict'
import { expandFeatures, expandedNames } from './basis.mjs'

test('quadratic basis preserves raw features then squares and two named interactions', () => {
  const raw = [2, 3, 4, 5, 6, 7, 8, 9]
  assert.deepEqual(expandFeatures(raw, 'quadratic'), [...raw, 4, 9, 16, 25, 36, 49, 64, 81, 6, 12])
  assert.deepEqual(expandFeatures(raw, 'linear'), raw)
  const names = expandedNames(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], 'quadratic')
  assert.equal(names.length, 18)
  assert.deepEqual(names.slice(-2), ['a*b', 'a*e'])
})
