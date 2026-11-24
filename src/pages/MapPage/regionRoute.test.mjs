import test from 'node:test'
import assert from 'node:assert/strict'
import { regionFromMapUrl } from './regionRoute.mjs'

test('map URL restores only a known region, otherwise the overview default', () => {
  assert.equal(regionFromMapUrl('?region=sinnoh'), 'sinnoh')
  assert.equal(regionFromMapUrl('?region=unknown'), null)
  assert.equal(regionFromMapUrl(''), null)
})
