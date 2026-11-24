import test from 'node:test'
import assert from 'node:assert/strict'
import { PHONE_LANDSCAPE_QUERY, lockPortrait, unlockOrientation } from './orientation.mjs'

test('phone landscape query excludes tablet and desktop viewports', () => {
  assert.match(PHONE_LANDSCAPE_QUERY, /orientation:\s*landscape/)
  assert.match(PHONE_LANDSCAPE_QUERY, /max-height:\s*767px/)
  assert.match(PHONE_LANDSCAPE_QUERY, /max-width:\s*950px/)
})

test('returns false when orientation lock is unavailable', async () => {
  assert.equal(await lockPortrait({ screen: {} }), false)
})

test('requests portrait lock and reports success', async () => {
  let requested
  const win = { screen: { orientation: { lock: async (value) => { requested = value } } } }
  assert.equal(await lockPortrait(win), true)
  assert.equal(requested, 'portrait')
})

test('returns false when orientation lock rejects', async () => {
  const win = { screen: { orientation: { lock: async () => { throw new Error('denied') } } } }
  assert.equal(await lockPortrait(win), false)
})

test('returns false when orientation lock throws synchronously', async () => {
  const win = { screen: { orientation: { lock: () => { throw new Error('denied') } } } }
  assert.equal(await lockPortrait(win), false)
})

test('unlock is safe when unavailable and invokes native unlock when available', () => {
  unlockOrientation({ screen: {} })
  let unlocked = false
  unlockOrientation({ screen: { orientation: { unlock: () => { unlocked = true } } } })
  assert.equal(unlocked, true)
})
