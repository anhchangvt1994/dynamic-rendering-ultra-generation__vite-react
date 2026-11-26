import test from 'node:test'
import assert from 'node:assert/strict'
import { AUTO_STORAGE_KEY, loadAutoConfig, readCachedAutoConfig, saveAutoConfig } from './store.mjs'
import { defaultAutoConfig } from './schema.mjs'

const mem = () => {
  const m = new Map()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), map: m }
}

test('loadAutoConfig reads from battle_auto_get RPC, sanitizes, and caches locally', async () => {
  const storage = mem()
  const supabase = {
    rpc: async (fn) => {
      assert.equal(fn, 'battle_auto_get')
      return { data: { v: 1, enabled: true, speed: 4, replace: 'order', scope: 'slot' }, error: null }
    },
  }
  const cfg = await loadAutoConfig({ supabase, storage })
  assert.equal(cfg.enabled, true)
  assert.equal(cfg.speed, 4)
  assert.deepEqual(cfg.rolesByPokemon, {})
  assert.equal(readCachedAutoConfig(storage).speed, 4)
  assert.ok(storage.map.has(AUTO_STORAGE_KEY))
})

test('loadAutoConfig falls back cleanly when supabase or localStorage fails', async () => {
  const storage = mem()
  storage.setItem(AUTO_STORAGE_KEY, JSON.stringify({ v: 1, enabled: true, speed: 2 }))
  const failing = { rpc: async () => ({ data: null, error: { message: 'offline' } }) }
  const cached = await loadAutoConfig({ supabase: failing, storage })
  assert.equal(cached.speed, 2)
  assert.equal(cached.enabled, true)

  const broken = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.deepEqual(readCachedAutoConfig(broken), defaultAutoConfig())
  const fb = await loadAutoConfig({ supabase: null, storage: broken })
  assert.deepEqual(fb, defaultAutoConfig())
})

test('saveAutoConfig sanitizes, updates local cache immediately, and handles remote error gracefully', async () => {
  const storage = mem()
  let sent = null
  const okClient = {
    rpc: async (fn, args) => {
      assert.equal(fn, 'battle_auto_set')
      sent = args.p_config
      return { data: args.p_config, error: null }
    },
  }
  const r1 = await saveAutoConfig({ supabase: okClient, storage }, { v: 1, enabled: true, speed: 99, rolesByPokemon: { u1: { primary: 'tank', secondary: 'support' } } })
  assert.equal(r1.savedRemote, true)
  assert.equal(r1.config.speed, 1)
  assert.equal(sent.speed, 1)
  assert.deepEqual(readCachedAutoConfig(storage).rolesByPokemon.u1, { primary: 'tank', secondary: 'support' })

  const badClient = { rpc: async () => ({ data: null, error: { message: 'network_down' } }) }
  const r2 = await saveAutoConfig({ supabase: badClient, storage }, { v: 1, enabled: false, speed: 4 })
  assert.equal(r2.savedRemote, false)
  assert.equal(r2.error, 'network_down')
  assert.equal(readCachedAutoConfig(storage).speed, 4)
})
