import test from 'node:test'
import assert from 'node:assert/strict'
import { acceptanceResult } from './acceptance-result.mjs'

const checks = () => ({ held: { pass: true }, insights: { pass: true }, rankings: { pass: true, loadError: null, entries: 1, preview: 'Ghép được 1/1' } })

test('acceptance cannot pass with an empty ranking or missing preview', () => {
  const input = checks()
  input.rankings.entries = 0
  input.rankings.preview = null
  const result = acceptanceResult(input)
  assert.equal(result.pass, false)
  assert.ok(result.pending.includes('rankings:populated-preview'))
})

test('acceptance rejects load errors and missing or failed feature checks', () => {
  const input = checks()
  input.rankings.loadError = 'unavailable'
  input.held = { error: 'picker failed' }
  delete input.insights
  const result = acceptanceResult(input)
  assert.equal(result.pass, false)
  assert.deepEqual(result.pending, ['held:failed', 'insights:failed', 'rankings:load-error'])
})

test('only all successful feature checks and a populated preview pass', () => {
  const input = checks()
  const before = structuredClone(input)
  assert.deepEqual(acceptanceResult(input), { pass: true, checks: input, pending: [] })
  assert.deepEqual(input, before)
  assert.equal(acceptanceResult(null).pass, false)
})
