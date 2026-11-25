import test from 'node:test'
import assert from 'node:assert/strict'
import { autoOverridesFromUrl, battleUrl } from './route.mjs'

test('battleUrl encodes optional auto and speed flags and autoOverridesFromUrl validates them strictly', () => {
  assert.equal(battleUrl({ ticket: 't1', region: 'kanto', auto: true, speed: 4 }), '/doi-khang?ticket=t1&region=kanto&auto=1&speed=4')
  assert.equal(battleUrl({ ticket: 't1', auto: false, speed: 2 }), '/doi-khang?ticket=t1&auto=0&speed=2')
  assert.equal(battleUrl({ ticket: 't1' }), '/doi-khang?ticket=t1')

  assert.deepEqual(autoOverridesFromUrl('?ticket=t1&auto=1&speed=4'), { enabled: true, speed: 4 })
  assert.deepEqual(autoOverridesFromUrl('?auto=0&speed=2'), { enabled: false, speed: 2 })
  assert.deepEqual(autoOverridesFromUrl('?auto=yes&speed=99'), {})
  assert.deepEqual(autoOverridesFromUrl(''), {})
})
