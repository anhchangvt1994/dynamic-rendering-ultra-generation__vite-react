import test from 'node:test'
import assert from 'node:assert/strict'
import { safeZone, ticketFromUrl } from '../route.mjs'

test('only known map zone kinds are accepted', () => {
  for (const z of ['sea', 'lake', 'mountain', 'cave', 'grass', 'route']) assert.equal(safeZone(z), z)
  for (const z of [null, 'script', '../admin', 'desert']) assert.equal(safeZone(z), 'grass')
})
test('opponents in the URL are ignored: only a ticket opens a battle', () => {
  assert.equal(ticketFromUrl('https://local.test/doi-khang?kind=pokemon&id=25'), null)
  assert.equal(ticketFromUrl('https://local.test/doi-khang?ticket=../admin'), null)
})
