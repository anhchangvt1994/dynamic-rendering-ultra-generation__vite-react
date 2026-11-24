import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { moveTraits } from './moveTraits.mjs'

const ids = (m) => moveTraits(m).map((t) => t.id)

test('straight shots, area moves and sure hits are flagged', () => {
  assert.deepEqual(ids({ spatial: 'line', target: 'normal', acc: 100 }), ['line'])
  assert.deepEqual(ids({ spatial: 'long', target: 'any', acc: 90 }), ['line'])
  assert.deepEqual(ids({ spatial: 'area', target: 'allAdjacentFoes', acc: 100 }), ['aoe'])
  assert.deepEqual(ids({ spatial: 'none', target: 'allAdjacent', acc: 100 }), ['aoe'])
  assert.deepEqual(ids({ spatial: 'homing', target: 'any', acc: true }), ['sure'])
  assert.deepEqual(ids({ spatial: 'none', target: 'normal', acc: true }), ['sure'])
  assert.deepEqual(ids({ spatial: 'area', target: 'allAdjacentFoes', acc: true }), ['aoe', 'sure'])
})
test('plain melee and self moves carry no tag; every tag has a label and a hint', () => {
  assert.deepEqual(ids({ spatial: 'melee', target: 'normal', acc: 100 }), [])
  assert.deepEqual(ids({ spatial: 'none', target: 'self', acc: true }), [])
  for (const m of Object.values(MOVES)) for (const t of moveTraits(m)) assert.ok(t.label && t.hint)
})
