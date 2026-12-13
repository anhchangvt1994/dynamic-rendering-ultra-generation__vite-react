import test from 'node:test'
import assert from 'node:assert/strict'
import { ITEMS } from './engine/items.mjs'
import { HELD_ITEMS, HELD_REWARDS, HELD_TEXT, heldItemOf, typeItemFor } from './heldItems.mjs'

test('every held item exists in the engine and has Vietnamese text', () => {
  for (const it of HELD_ITEMS) {
    assert.ok(ITEMS[it.id], it.id)
    assert.ok(HELD_TEXT[it.id]?.name && HELD_TEXT[it.id]?.hint, it.id)
  }
})

test('catalogue: 11 general items and 18 type items, each tier 1-4 has an item, ids unique', () => {
  assert.equal(HELD_ITEMS.filter((i) => !i.type).length, 11)
  assert.equal(HELD_ITEMS.filter((i) => i.type).length, 18)
  for (const t of [1, 2, 3, 4]) assert.ok(HELD_ITEMS.some((i) => i.tier === t), `tier ${t}`)
  assert.equal(new Set(HELD_ITEMS.map((i) => i.id)).size, HELD_ITEMS.length)
})

test('typeItemFor maps a leader type to its boosting item', () => {
  assert.equal(typeItemFor('fire'), 'charcoal')
  assert.equal(typeItemFor('water'), 'mysticwater')
  assert.equal(typeItemFor('nope'), null)
})

test('heldItemOf finds an item or returns null', () => {
  assert.equal(heldItemOf('lifeorb').tier, 3)
  assert.equal(heldItemOf('nothing'), null)
})

test('stronger leaders drop more often and at better tiers', () => {
  assert.ok(HELD_REWARDS.gym.chance < HELD_REWARDS.elite4.chance && HELD_REWARDS.elite4.chance < HELD_REWARDS.champion.chance)
  const top = (w) => (w[2] + w[3]) / w.reduce((a, b) => a + b, 0)
  assert.ok(top(HELD_REWARDS.gym.tiers) < top(HELD_REWARDS.elite4.tiers) && top(HELD_REWARDS.elite4.tiers) < top(HELD_REWARDS.champion.tiers))
})
