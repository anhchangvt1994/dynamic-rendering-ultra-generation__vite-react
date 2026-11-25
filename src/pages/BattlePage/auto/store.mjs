import { defaultAutoConfig, sanitizeAutoConfig } from './schema.mjs'

export const AUTO_STORAGE_KEY = 'pokedex:battle-auto:v1'

const safeStorage = () => {
  try { return globalThis.localStorage ?? null } catch { return null }
}

/** Synchronous cache read so pre-battle controls render without CLS before the server RPC settles. */
export function readCachedAutoConfig(storage = safeStorage()) {
  try {
    const raw = storage?.getItem?.(AUTO_STORAGE_KEY)
    if (!raw) return defaultAutoConfig()
    return sanitizeAutoConfig(JSON.parse(raw))
  } catch {
    return defaultAutoConfig()
  }
}

function writeCache(storage, cfg) {
  try { storage?.setItem?.(AUTO_STORAGE_KEY, JSON.stringify(cfg)) } catch { /* ignore private/blocked storage */ }
}

/** Load account Auto Battle config from Supabase RPC, caching locally; falls back to cache/defaults on failure. */
export async function loadAutoConfig({ supabase = null, storage = safeStorage() } = {}) {
  const fallback = readCachedAutoConfig(storage)
  if (!supabase) return fallback
  try {
    const { data, error } = await supabase.rpc('battle_auto_get')
    if (error || !data || typeof data !== 'object' || Object.keys(data).length === 0) return fallback
    const clean = sanitizeAutoConfig(data)
    writeCache(storage, clean)
    return clean
  } catch {
    return fallback
  }
}

/** Sanitize and persist Auto Battle config locally immediately, then to Supabase RPC when signed in. */
export async function saveAutoConfig({ supabase = null, storage = safeStorage() } = {}, config) {
  const clean = sanitizeAutoConfig(config)
  writeCache(storage, clean)
  if (!supabase) return { config: clean, savedRemote: false }
  try {
    const { error } = await supabase.rpc('battle_auto_set', { p_config: clean })
    if (error) return { config: clean, savedRemote: false, error: error.message || 'Không lưu được lên máy chủ.' }
    return { config: clean, savedRemote: true }
  } catch (e) {
    return { config: clean, savedRemote: false, error: e?.message || 'Không lưu được lên máy chủ.' }
  }
}
