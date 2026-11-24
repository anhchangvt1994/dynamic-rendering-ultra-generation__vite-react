import test from 'node:test'
import assert from 'node:assert/strict'
import { battleUrl, ticketFromUrl } from '../../BattlePage/route.mjs'

const T = '0123e4a5-6789-4abc-8def-0123456789ab'
test('a battle link carries only its ticket and the region to return to', () => {
  const link = battleUrl({ ticket: T, region: 'hoenn' })
  assert.equal(link, `/doi-khang?ticket=${T}&region=hoenn`)
  assert.equal(ticketFromUrl(`https://local.test${link}`), T)
})
test('links without a well-formed ticket are rejected', () => {
  assert.equal(ticketFromUrl('https://local.test/doi-khang'), null)
  assert.equal(ticketFromUrl('https://local.test/doi-khang?kind=gym&id=brock'), null)
  assert.equal(ticketFromUrl('https://local.test/doi-khang?ticket=xyz'), null)
})
