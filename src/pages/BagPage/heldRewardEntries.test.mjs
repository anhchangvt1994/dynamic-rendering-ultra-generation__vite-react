import assert from 'node:assert/strict'
import { test } from 'node:test'
import { heldRewardEntries } from './heldRewardEntries.mjs'

test('held rewards keep known positive integer counts and catalogue names, separate from ordinary gifts', () => {
  assert.deepEqual(heldRewardEntries({ leftovers: 2, lifeorb: 1, unknown: 1, sitrusberry: -1, expertbelt: 1.5, charcoal: Infinity }), [
    { id: 'lifeorb', name: 'Life Orb', count: 1 },
    { id: 'leftovers', name: 'Leftovers', count: 2 },
  ])
  assert.deepEqual(heldRewardEntries(), [])
  assert.deepEqual(heldRewardEntries(null), [])
})
