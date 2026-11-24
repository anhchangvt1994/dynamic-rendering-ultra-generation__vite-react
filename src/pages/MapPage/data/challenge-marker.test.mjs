import test from 'node:test'
import assert from 'node:assert/strict'
import { challengeStates } from './unlock.mjs'
import { challengeMarker } from '../scene/challengeMarker.mjs'

test('gym-rank billboards read open/locked state from the shared unlock map', () => {
  const states = challengeStates(['gym:kanto-brock'])
  assert.equal(challengeMarker('gym', 'kanto-brock', states), 'open')
  assert.equal(challengeMarker('gym', 'kanto-misty', states), 'open')
  assert.equal(challengeMarker('gym', 'kanto-lorelei', states), 'locked')
  assert.equal(challengeMarker('gym', 'kanto-bruno', states), 'open', 'free Elite Four challenge')
  assert.equal(challengeMarker('npc', 'n-1', states), null)
  assert.equal(challengeMarker('pokemon', '25', states), null)
})
