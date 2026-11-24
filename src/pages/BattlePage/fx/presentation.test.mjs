import test from 'node:test'
import assert from 'node:assert/strict'
import { interpolateStep, effectDescriptor, faintPresentation, attackStyleFor } from './presentation.mjs'

test('step interpolation keeps exact cell endpoints and reaches target halfway through', () => {
  const from = { x: 10, y: 20 }
  const to = { x: 30, y: 60 }
  assert.deepEqual(interpolateStep(from, to, 0), from)
  assert.deepEqual(interpolateStep(from, to, 0.5), { x: 20, y: 40 })
  assert.deepEqual(interpolateStep(from, to, 1), to)
})

test('KO fades to grayscale without applying rotation or translation', () => {
  assert.deepEqual(faintPresentation(0.5), { grayscale: 1, opacity: 0.5, hidden: false })
  assert.deepEqual(faintPresentation(1), { grayscale: 1, opacity: 0, hidden: true })
})

test('reduced motion immediately uses the destination cell', () => {
  assert.deepEqual(interpolateStep({ x: 10, y: 20 }, { x: 30, y: 60 }, 0.2, true), { x: 30, y: 60 })
})

test('attack style selects a distinct visual per type and spatial pattern with a fallback', () => {
  assert.deepEqual(attackStyleFor({ type: 'fire', mode: 'lane' }), { color: '#f06b32', shape: 'bolt', travel: 'line', renderer: 'webgl' })
  assert.deepEqual(attackStyleFor({ type: 'water', mode: 'area' }), { color: '#3f9de0', shape: 'ring', travel: 'area', renderer: 'webgl' })
  assert.equal(attackStyleFor({ type: 'unknown', mode: 'unknown' }).travel, 'burst')
})

test('CSS fallback remains selected when WebGL is unavailable', () => {
  assert.equal(attackStyleFor({ type: 'fire', mode: 'lane' }, false).renderer, 'css')
  assert.equal(attackStyleFor({ type: 'fire', mode: 'lane' }, true).renderer, 'webgl')
})

test('effect descriptor preserves beat timing, participants, type and palette', () => {
  const beat = { at: 1.2, dur: 0.4, kind: 'travel', uid: 'a', target: 'b', type: 'fire', palette: ['#f00', '#ff0'], fx: { id: 'fireball' } }
  assert.deepEqual(effectDescriptor(beat), { at: 1.2, dur: 0.4, kind: 'travel', uid: 'a', target: 'b', type: 'fire', palette: ['#f00', '#ff0'], fx: { id: 'fireball' } })
})
