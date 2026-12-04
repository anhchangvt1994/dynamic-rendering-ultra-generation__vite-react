import test from 'node:test'
import assert from 'node:assert/strict'
import { PAPER_PASS, paperPassFragment } from './paperPass.mjs'

test('paper pass defaults match vuon-giay (grain .6, shadow .6, edge .5, wobble .4, wash .5, vig .35)', () => {
  assert.deepEqual(PAPER_PASS, { grain: 0.6, shadow: 0.6, edge: 0.5, wobble: 0.4, sat: 1, warm: 0, bright: 1, wash: 0.5, vig: 0.35 })
})
test('fragment carries each stage: depth shadow between layers, cut-edge rim, wash, fibre grain, vignette, output encode', () => {
  const f = paperPassFragment()
  for (const part of ['sh+=smoothstep(.025,.07', 'float rim=smoothstep(.02,.07', 'blot', 'fib', 'vig', '#include <tonemapping_fragment>', '#include <colorspace_fragment>']) assert.ok(f.includes(part), part)
  assert.ok(f.includes('uniform vec2 fade'), 'distance fade is a uniform so island-scale scenes can set it')
  assert.ok(!f.includes('170.') && !f.includes('300.'), 'no hard-coded dao-giay world scale')
})
