import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { readLocalStackCache, writeLocalStackCache } from './LocalSupabaseCache.mjs'

test('reuses local stack credentials only for unchanged inputs and the same live container', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-stack-cache-'))
  const file = path.join(dir, 'stack.json')
  try {
    assert.equal(readLocalStackCache(file, 'inputs-a', 'container-a'), null)
    const stack = { url: 'http://127.0.0.1:54321', publishableKey: 'sb_publishable_test', serviceRoleKey: 'test-only' }
    writeLocalStackCache(file, 'inputs-a', 'container-a', stack)
    assert.deepEqual(readLocalStackCache(file, 'inputs-a', 'container-a'), stack)
    assert.equal(readLocalStackCache(file, 'inputs-b', 'container-a'), null)
    assert.equal(readLocalStackCache(file, 'inputs-a', 'container-b'), null)
    assert.equal(readLocalStackCache(file, 'inputs-a', ''), null)
    fs.writeFileSync(file, '{broken')
    assert.equal(readLocalStackCache(file, 'inputs-a', 'container-a'), null)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
