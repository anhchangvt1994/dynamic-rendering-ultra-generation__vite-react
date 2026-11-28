import test from 'node:test'
import assert from 'node:assert/strict'
import { challengeStates } from './unlock.mjs'
import { challengeMarker } from '../scene/challengeMarker.mjs'

test('gym-rank billboards read open/locked/won state from the shared unlock map and defeated set', () => {
  const defeated = new Set(['gym:kanto-brock', 'npc:n-2'])
  const states = challengeStates(['gym:kanto-brock'])
  assert.equal(challengeMarker('gym', 'kanto-brock', states, defeated), 'won')
  assert.equal(challengeMarker('gym', 'kanto-misty', states, defeated), 'open')
  assert.equal(challengeMarker('gym', 'kanto-lorelei', states, defeated), 'locked')
  assert.equal(challengeMarker('gym', 'kanto-bruno', states, defeated), 'open', 'free Elite Four challenge')
  assert.equal(challengeMarker('gym', 'galar-leon-champion', states, defeated), 'locked')
  assert.equal(challengeMarker('npc', 'n-1', states, defeated), 'open')
  assert.equal(challengeMarker('npc', 'n-2', states, defeated), 'won')
  assert.equal(challengeMarker('pokemon', '25', states, defeated), null)
})
