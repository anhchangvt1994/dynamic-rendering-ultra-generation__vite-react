import test from 'node:test'
import assert from 'node:assert/strict'
import { classifySpatial } from './classify.mjs'

test('area: spread targets', () => {
  assert.equal(classifySpatial({ cls: 'special', target: 'allAdjacentFoes', acc: 100, flags: [] }), 'area')
  assert.equal(classifySpatial({ cls: 'physical', target: 'allAdjacent', acc: 100, flags: [] }), 'area')
})
test('homing: never misses', () => {
  assert.equal(classifySpatial({ cls: 'physical', target: 'normal', acc: true, flags: [] }), 'homing')
})
test('melee: contact moves', () => {
  assert.equal(classifySpatial({ cls: 'physical', target: 'normal', acc: 100, flags: ['contact'] }), 'melee')
})
test('long: any-target moves', () => {
  assert.equal(classifySpatial({ cls: 'physical', target: 'any', acc: 100, flags: [] }), 'long')
})
test('line: everything else that hits one target', () => {
  assert.equal(classifySpatial({ cls: 'special', target: 'normal', acc: 100, flags: [] }), 'line')
})
test('status moves are not spatial', () => {
  assert.equal(classifySpatial({ cls: 'status', target: 'normal', acc: 100, flags: [] }), 'none')
})
