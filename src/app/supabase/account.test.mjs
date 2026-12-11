import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { transform } = require('sucrase')
const source = fs.readFileSync(new URL('./account.ts', import.meta.url), 'utf8')
const settle = () => new Promise((resolve) => setTimeout(resolve, 15))

function fixture(sync) {
  let onAuth
  const client = { auth: { onAuthStateChange(fn) { onAuth = fn } } }
  const exports = {}
  const modules = {
    react: { useSyncExternalStore: (_subscribe, snapshot) => snapshot() },
    'utils/caught.mjs': { replaceCaught() {} },
    './caughtSync': { startCaughtSync: sync },
    './client': { ACCOUNTS_ENABLED: true, getSupabase: () => Promise.resolve(client), hasStoredSession: () => true },
  }
  vm.runInNewContext(transform(source, { transforms: ['typescript', 'imports'] }).code, {
    exports, require: (id) => { assert.ok(modules[id], id); return modules[id] }, setTimeout,
  })
  return {
    api: exports,
    emit: async (event, user = { id: 'trainer' }) => { onAuth(event, user ? { user } : null); await settle() },
  }
}

test('same-user auth recovery retries a failed collection sync', async () => {
  let attempts = 0
  const f = fixture(async () => { if (++attempts === 1) throw new Error('temporary outage'); return () => {} })
  await f.api.connectAccount()
  await f.emit('INITIAL_SESSION')
  assert.equal(attempts, 1)
  await f.emit('TOKEN_REFRESHED')
  assert.equal(attempts, 2)
  await f.emit('TOKEN_REFRESHED')
  assert.equal(attempts, 2, 'a healthy subscription must not be duplicated')
})

test('token recovery exposes a revision for same-user data consumers', async () => {
  const f = fixture(async () => () => {})
  await f.api.connectAccount()
  await f.emit('INITIAL_SESSION')
  const before = f.api.useAccount()
  await f.emit('TOKEN_REFRESHED')
  const after = f.api.useAccount()
  assert.equal(after.user.id, before.user.id)
  assert.equal(after.sessionRevision, before.sessionRevision + 1)
})

test('late sync initialization from a signed-out session is disposed', async () => {
  let finish
  let stopped = 0
  const f = fixture(() => new Promise((resolve) => { finish = resolve }))
  await f.api.connectAccount()
  await f.emit('INITIAL_SESSION')
  await f.emit('SIGNED_OUT', null)
  finish(() => { stopped++ })
  await settle()
  assert.equal(stopped, 1)
  assert.equal(f.api.useAccount().status, 'signed-out')
})

test('overlapping same-user auth events do not start duplicate syncs', async () => {
  let attempts = 0
  let finish
  const f = fixture(() => { attempts++; return new Promise((resolve) => { finish = resolve }) })
  await f.api.connectAccount()
  await f.emit('INITIAL_SESSION')
  await f.emit('TOKEN_REFRESHED')
  assert.equal(attempts, 1)
  finish(() => {})
  await settle()
})
