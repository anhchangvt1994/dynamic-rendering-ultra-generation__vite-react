import test from 'node:test'
import assert from 'node:assert/strict'
import { challengeStates } from '../data/unlock.mjs'
import { challengeCueGeometry, challengeMarker, challengeVisual, markerGlyph } from './challengeMarker.mjs'

test('gym-rank billboards read open/locked state from the shared unlock map', () => {
  const states = challengeStates(['gym:kanto-brock'])
  assert.equal(challengeMarker('gym', 'kanto-brock', states), 'open')
  assert.equal(challengeMarker('gym', 'kanto-misty', states), 'open')
  assert.equal(challengeMarker('gym', 'kanto-lorelei', states), 'locked')
  assert.equal(challengeMarker('gym', 'kanto-bruno', states), 'open', 'free Elite Four challenge')
  assert.equal(challengeMarker('gym', 'galar-leon-champion', states), 'locked')
  assert.equal(challengeMarker('npc', 'n-1', states), null)
  assert.equal(challengeMarker('pokemon', '25', states), null)
})

test('the open halo pulses gently; reduced motion keeps it static and locked markers stay subdued', () => {
  const still = challengeVisual('open', true, 1)
  assert.equal(still.ringScale, 1)
  assert.equal(still.ringOpacity, 0.5)
  const a = challengeVisual('open', false, 0)
  const b = challengeVisual('open', false, Math.PI / 2)
  assert.ok(a.ringScale !== b.ringScale)
  assert.ok(a.ringOpacity !== b.ringOpacity)
  const locked = challengeVisual('locked', false, 1)
  assert.equal(locked.ringScale, 0.86)
  assert.equal(locked.ringOpacity, 0.18)
})


test('open and locked challenges use distinct, accessible symbolic markers', () => {
  assert.equal(markerGlyph('open'), 'sword')
  assert.equal(markerGlyph('locked'), 'lock')
  assert.equal(markerGlyph(null), null)
})

test('cue keeps a small overhead icon and distinct ground-ring size without changing the billboard hit target', () => {
  assert.deepEqual(challengeCueGeometry(40, 60, 'open'), { ringScale: 41.6, iconScale: 21.6, iconY: 58.8 })
  assert.deepEqual(challengeCueGeometry(40, 60, 'locked'), { ringScale: 34.4, iconScale: 16.8, iconY: 58.8 })
})
