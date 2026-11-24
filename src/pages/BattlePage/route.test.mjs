import test from 'node:test'
import assert from 'node:assert/strict'
import { battleUrl, mapReturnUrl, ticketFromUrl } from './route.mjs'

const T = '0123e4a5-6789-4abc-8def-0123456789ab'
test('battle links carry a one-use ticket and the map region, never the opponent', () => {
  assert.equal(battleUrl({ ticket: T }), `/doi-khang?ticket=${T}`)
  assert.equal(battleUrl({ ticket: T, region: 'sinnoh' }), `/doi-khang?ticket=${T}&region=sinnoh`)
  assert.equal(ticketFromUrl(battleUrl({ ticket: T, region: 'sinnoh' })), T)
})

test('battle return rejects an untrusted external origin and preserves the region', () => {
  assert.equal(mapReturnUrl('https://evil.invalid/path?region=sinnoh'), '/ban-do?region=sinnoh')
})

test('returning from battle opens the same map island', () => {
  assert.equal(mapReturnUrl(`?ticket=${T}&region=sinnoh`), '/ban-do?region=sinnoh')
  assert.equal(mapReturnUrl(`?ticket=${T}`), '/ban-do')
})
