import test from 'node:test'
import assert from 'node:assert/strict'
import { AI_DODGE_RATE, COLS, LANES, START_COL } from './constants.mjs'

test('AI dodges at the reduced approved rate', () => {
  assert.equal(AI_DODGE_RATE, 0.15)
})

test('the battle grid has three columns per side and starts at the opening slot', () => {
  assert.equal(LANES, 3)
  assert.equal(COLS, 3)
  assert.equal(START_COL, 1)
})
