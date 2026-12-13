import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeAutoPrefs, rememberAutoPrefs } from './remember.mjs'
import { AUTO_STORAGE_KEY } from './store.mjs'

const roles = { a: { primary: 'tank', secondary: null }, b: { primary: 'ranged', secondary: 'support' } }
const memoryStorage = () => {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }
}

test('remembering Auto/speed keeps every saved Pokémon role', () => {
  const merged = mergeAutoPrefs({ v: 1, enabled: false, speed: 1, rolesByPokemon: roles }, { enabled: true, speed: 4 })
  assert.equal(merged.enabled, true)
  assert.equal(merged.speed, 4)
  assert.deepEqual(merged.rolesByPokemon, roles)
})

test('a partial change touches only that preference, and invalid speeds are ignored', () => {
  const base = { v: 1, enabled: true, speed: 2, rolesByPokemon: roles }
  assert.deepEqual(mergeAutoPrefs(base, { enabled: false }), { ...base, enabled: false })
  assert.equal(mergeAutoPrefs(base, { speed: 3 }).speed, 2)
})

test('the choice is saved on the account and in the local cache', async () => {
  const calls = []
  const supabase = { rpc: async (name, args) => { calls.push([name, args]); return { error: null } } }
  const storage = memoryStorage()
  const res = await rememberAutoPrefs({ supabase, storage }, { v: 1, enabled: false, speed: 1, rolesByPokemon: roles }, { enabled: true, speed: 4 })
  assert.equal(res.savedRemote, true)
  assert.equal(calls[0][0], 'battle_auto_set')
  assert.equal(calls[0][1].p_config.enabled, true)
  assert.equal(calls[0][1].p_config.speed, 4)
  assert.deepEqual(calls[0][1].p_config.rolesByPokemon, roles)
  assert.equal(JSON.parse(storage.getItem(AUTO_STORAGE_KEY)).speed, 4)
})

test('when the server refuses, the choice still sticks locally and the caller is told', async () => {
  const supabase = { rpc: async () => ({ error: { message: 'down' } }) }
  const storage = memoryStorage()
  const res = await rememberAutoPrefs({ supabase, storage }, { v: 1, enabled: false, speed: 1, rolesByPokemon: {} }, { enabled: true })
  assert.equal(res.savedRemote, false)
  assert.equal(JSON.parse(storage.getItem(AUTO_STORAGE_KEY)).enabled, true)
})

test('quick taps are saved in order and the last write carries every choice', async () => {
  const { createAutoRemember } = await import('./remember.mjs')
  const sent = []
  const gates = []
  const supabase = { rpc: (name, args) => new Promise((resolve) => { sent.push(args.p_config); gates.push(() => resolve({ error: null })) }) }
  const remember = createAutoRemember({ getClient: async () => supabase, storage: memoryStorage() }, { v: 1, enabled: false, speed: 1, rolesByPokemon: roles })
  const first = remember.set({ enabled: true })
  const second = remember.set({ speed: 4 })
  await new Promise((r) => setTimeout(r, 5))
  assert.equal(sent.length, 1, 'the second save waits for the first')
  gates[0]()
  await first
  await new Promise((r) => setTimeout(r, 5))
  gates[1]()
  const res = await second
  assert.equal(sent.length, 2)
  assert.deepEqual([sent[1].enabled, sent[1].speed], [true, 4])
  assert.deepEqual(sent[1].rolesByPokemon, roles)
  assert.equal(res.savedRemote, true)
  assert.equal(remember.config().speed, 4)
})

test('an account config that arrives later replaces the base without losing a tap made meanwhile', async () => {
  const { createAutoRemember } = await import('./remember.mjs')
  const remember = createAutoRemember({ getClient: async () => null, storage: memoryStorage() }, { v: 1, enabled: false, speed: 1, rolesByPokemon: {} })
  await remember.set({ speed: 2 })
  remember.adopt({ v: 1, enabled: true, speed: 1, rolesByPokemon: roles })
  assert.equal(remember.config().speed, 2)
  assert.equal(remember.config().enabled, true)
  assert.deepEqual(remember.config().rolesByPokemon, roles)
})

test('quick saves wait for hydration and preserve account roles', async () => {
  const { createAutoRemember } = await import('./remember.mjs')
  let resolveLoad
  const loaded = new Promise((resolve) => { resolveLoad = resolve })
  const sent = []
  const remember = createAutoRemember({ getClient: async () => ({ rpc: async (_, args) => { sent.push(args.p_config); return { error: null } } }), storage: memoryStorage() }, {})
  remember.hydrate(loaded)
  const pending = remember.set({ speed: 4 })
  await new Promise((r) => setImmediate(r))
  assert.equal(sent.length, 0)
  resolveLoad({ v: 1, enabled: true, speed: 1, rolesByPokemon: roles })
  await pending
  assert.deepEqual(sent[0], { v: 1, enabled: true, speed: 4, rolesByPokemon: roles })
})

test('dialog saves share the quick-save queue and later taps preserve dialog roles', async () => {
  const { createAutoRemember } = await import('./remember.mjs')
  const sent = []
  let release
  const supabase = { rpc: async (_, args) => { sent.push(args.p_config); if (sent.length === 1) await new Promise((r) => { release = r }); return { error: null } } }
  const remember = createAutoRemember({ getClient: async () => supabase, storage: memoryStorage() }, {})
  const first = remember.set({ enabled: true })
  const second = remember.set({ speed: 4 })
  const dialog = remember.save({ v: 1, enabled: false, speed: 2, rolesByPokemon: roles })
  const last = remember.set({ enabled: true })
  await new Promise((r) => setImmediate(r))
  assert.equal(sent.length, 1)
  release()
  await Promise.all([first, second, dialog, last])
  assert.deepEqual(sent.at(-1), { v: 1, enabled: true, speed: 2, rolesByPokemon: roles })
})

test('one explicit preference leaves the other saved default unchanged', async () => {
  const { createAutoRemember } = await import('./remember.mjs')
  const storage = memoryStorage()
  const remember = createAutoRemember({ getClient: async () => null, storage }, { v: 1, enabled: false, speed: 1, rolesByPokemon: roles })
  // The caller may display temporary Auto=true; only the speed tap is persistent.
  const result = await remember.set({ speed: 4 })
  assert.equal(result.config.enabled, false)
  assert.equal(result.savedLocal, true)
  assert.deepEqual(result.config.rolesByPokemon, roles)
})

test('a dialog selected during hydration remains authoritative', async () => {
  const { createAutoRemember } = await import('./remember.mjs')
  let resolveLoad
  const remember = createAutoRemember({ getClient: async () => null, storage: memoryStorage() }, {})
  const hydrated = remember.hydrate(new Promise((r) => { resolveLoad = r }))
  const dialog = { v: 1, enabled: true, speed: 4, rolesByPokemon: roles }
  const saved = remember.save(dialog)
  resolveLoad({ v: 1, enabled: false, speed: 1, rolesByPokemon: {} })
  assert.deepEqual(await hydrated, dialog)
  assert.deepEqual((await saved).config, dialog)
})

test('explicit taps enter local cache before hydration or a pending remote save', async () => {
  const { createAutoRemember } = await import('./remember.mjs')
  let hydrate, release
  const storage = memoryStorage()
  const sent = []
  const remember = createAutoRemember({ storage, getClient: async () => ({ rpc: async (_, args) => {
    sent.push(args.p_config)
    if (sent.length === 1) await new Promise((r) => { release = r })
    return { error: null }
  } }) }, {})
  remember.hydrate(new Promise((r) => { hydrate = r }))
  const first = remember.set({ enabled: true })
  assert.equal(JSON.parse(storage.getItem(AUTO_STORAGE_KEY)).enabled, true)
  hydrate({ v: 1, enabled: false, speed: 1, rolesByPokemon: roles })
  await new Promise((r) => setImmediate(r))
  const second = remember.set({ speed: 4 })
  assert.equal(JSON.parse(storage.getItem(AUTO_STORAGE_KEY)).speed, 4)
  release()
  await first
  assert.equal(JSON.parse(storage.getItem(AUTO_STORAGE_KEY)).speed, 4, 'older queued save must not replace the latest local choice')
  await second
  assert.deepEqual(JSON.parse(storage.getItem(AUTO_STORAGE_KEY)).rolesByPokemon, roles)
})

test('blocked storage is not reported as local persistence', async () => {
  const res = await rememberAutoPrefs({ storage: { setItem() { throw Error('blocked') } } }, {}, { enabled: true })
  assert.equal(res.savedLocal, false)
  assert.equal(res.savedRemote, false)
})

test('a config saved from the scenario dialog wins over earlier quick taps', async () => {
  const { createAutoRemember } = await import('./remember.mjs')
  const remember = createAutoRemember({ getClient: async () => null, storage: memoryStorage() }, { v: 1, enabled: false, speed: 1, rolesByPokemon: {} })
  await remember.set({ enabled: true })
  remember.replace({ v: 1, enabled: false, speed: 2, rolesByPokemon: roles })
  assert.deepEqual([remember.config().enabled, remember.config().speed], [false, 2])
  remember.adopt({ v: 1, enabled: true, speed: 4, rolesByPokemon: roles })
  assert.deepEqual([remember.config().enabled, remember.config().speed], [true, 4], 'replace forgets which taps were made')
})
