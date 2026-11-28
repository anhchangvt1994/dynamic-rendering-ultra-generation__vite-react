import test from 'node:test'
import assert from 'node:assert/strict'
import { challengeStates } from '../data/unlock.mjs'
import { challengeCueGeometry, challengeMarker, challengeVisual, markerGlyph } from './challengeMarker.mjs'

test('gym and NPC billboards read open/locked/won states with earned enamel emblems', () => {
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
  const won = challengeVisual('won', false, 1)
  assert.equal(won.iconOpacity, 1)
})

test('open, locked, and won states use themed enamel emblems instead of lock/sword glyphs', () => {
  assert.equal(markerGlyph('open', 'gym', 'gym'), 'type')
  assert.equal(markerGlyph('open', 'npc'), 'crest')
  assert.equal(markerGlyph('locked', 'gym', 'gym'), 'subdued')
  assert.equal(markerGlyph('won', 'gym', 'gym'), 'badge')
  assert.equal(markerGlyph('won', 'gym', 'elite4'), 'stamp')
  assert.equal(markerGlyph('won', 'gym', 'champion'), 'stamp')
  assert.equal(markerGlyph('won', 'npc'), 'medal')
  assert.equal(markerGlyph(null), null)
})

test('cue offsets the emblem cleanly above-right of the head without obscuring the character face', () => {
  const open = challengeCueGeometry(40, 60, 'open')
  assert.ok(open.iconX > 0 && open.iconY > 50 && open.iconScale > 12)
  const locked = challengeCueGeometry(40, 60, 'locked')
  assert.ok(locked.ringScale < open.ringScale)
})
