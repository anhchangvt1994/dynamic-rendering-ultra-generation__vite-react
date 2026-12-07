import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveBrowserEngine } from './BrowserEngine.mjs'

test('Windows uses Chromium while supported hosts retain Lightpanda', () => {
  assert.equal(resolveBrowserEngine('lightpanda', 'win32'), 'chromium')
  assert.equal(resolveBrowserEngine('lightpanda', 'linux'), 'lightpanda')
  assert.equal(resolveBrowserEngine('lightpanda', 'darwin'), 'lightpanda')
  assert.equal(resolveBrowserEngine('chromium', 'linux'), 'chromium')
  assert.equal(resolveBrowserEngine(undefined, 'win32'), 'chromium')
})
