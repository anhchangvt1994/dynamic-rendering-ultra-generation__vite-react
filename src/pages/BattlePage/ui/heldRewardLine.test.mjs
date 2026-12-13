import test from 'node:test'
import assert from 'node:assert/strict'
import { heldRewardLines } from './heldRewardLine.mjs'

test('each dropped item gets a Vietnamese line with its name and count, best tier first', () => {
  assert.deepEqual(heldRewardLines({ charcoal: 2, lifeorb: 1 }), ['Nhận Life Orb ×1', 'Nhận Charcoal ×2'])
})

test('nothing dropped, or no held key in an old reward, gives no lines', () => {
  assert.deepEqual(heldRewardLines(undefined), [])
  assert.deepEqual(heldRewardLines(null), [])
  assert.deepEqual(heldRewardLines({}), [])
})

test('an id that is not in the catalogue, or a bad count, is skipped', () => {
  assert.deepEqual(heldRewardLines({ 'removed-item': 1, leftovers: 0, focussash: 1 }), ['Nhận Focus Sash ×1'])
})
