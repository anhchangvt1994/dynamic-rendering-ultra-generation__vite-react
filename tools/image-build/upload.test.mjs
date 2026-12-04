import assert from 'node:assert/strict'
import test from 'node:test'
import { uploadPokemonArt } from './uploadRunner.mjs'

const options = (overrides = {}) => ({
  local: '/local/art', target: 'root@host', remote: '/root/inbox', port: '22', dry: false,
  ssh: async () => ({ status: 0 }), rsync: async () => ({ status: 0 }), log: () => {}, ...overrides,
})

test('holds a sibling upload lock through rsync, releases it, then wakes the watcher', async () => {
  const calls = []
  const result = await uploadPokemonArt(options({
    ssh: async (command) => { calls.push(['ssh', command]); return { status: 0 } },
    rsync: async (args) => { calls.push(['rsync', args]); return { status: 0 } },
  }))
  assert.equal(result.status, 0)
  assert.match(calls[0][1], /mkdir -- '\/root\/inbox\/.upload-lock'/)
  assert.equal(calls[1][0], 'rsync')
  assert.match(calls[1][1].join(' '), /--exclude \.stage/)
  assert.match(calls[2][1], /rmdir -- '\/root\/inbox\/.upload-lock'/)
  assert.match(calls[2][1], /pm2 restart pokemon-art-watch/)
})

test('a failed rsync leaves its lock and inbox untouched and never restarts the watcher', async () => {
  const calls = []
  const result = await uploadPokemonArt(options({
    ssh: async (command) => { calls.push(['ssh', command]); return { status: 0 } },
    rsync: async () => { calls.push(['rsync']); return { status: 23 } },
  }))
  assert.equal(result.status, 23)
  assert.equal(calls.length, 2)
  assert.match(result.error, /inbox left intact/)
})

test('an existing upload lock prevents a concurrent uploader', async () => {
  const calls = []
  const result = await uploadPokemonArt(options({
    ssh: async (command) => { calls.push(command); return { status: 1 } },
    rsync: async () => { throw new Error('must not run') },
  }))
  assert.equal(result.status, 1)
  assert.equal(calls.length, 1)
})

test('dry run does not acquire or release locks', async () => {
  const calls = []
  const result = await uploadPokemonArt(options({
    dry: true,
    ssh: async (command) => { calls.push(['ssh', command]); return { status: 0 } },
    rsync: async (args) => { calls.push(['rsync', args]); return { status: 0 } },
  }))
  assert.equal(result.status, 0)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], 'rsync')
  assert.ok(calls[0][1].includes('-n'))
})
