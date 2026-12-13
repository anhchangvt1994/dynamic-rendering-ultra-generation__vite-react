import { AUTO_SPEEDS, sanitizeAutoConfig } from './schema.mjs'
import { saveAutoConfig, writeAutoCache } from './store.mjs'

/** The saved config with only Auto on/off and/or speed replaced; roles and everything else stay. */
export function mergeAutoPrefs(config, { enabled, speed } = {}) {
  const base = sanitizeAutoConfig(config)
  return {
    ...base,
    ...(typeof enabled === 'boolean' ? { enabled } : {}),
    ...(AUTO_SPEEDS.includes(speed) ? { speed } : {}),
  }
}

/**
 * Remember the Auto/speed the player just chose as their default for every later battle.
 * Local cache first, account second (same contract as saveAutoConfig).
 */
export function rememberAutoPrefs(deps, config, prefs) {
  return saveAutoConfig(deps, mergeAutoPrefs(config, prefs))
}

/**
 * Keeps the Auto/speed the player picked as their account default.
 * Saves go out one at a time, each carrying every choice made so far; a config that loads later
 * (from the account) supplies the rest but never undoes a choice the player already made here.
 * `getClient` resolves the Supabase client (or null when signed out).
 * @param {{ getClient: () => Promise<any>, storage?: any }} deps
 * @param {any} initial
 */
export function createAutoRemember({ getClient, storage }, initial) {
  let current = sanitizeAutoConfig(initial)
  const touched = new Set()
  let chain = Promise.resolve()
  let base = current
  /** @type {Promise<any>} */
  let hydration = Promise.resolve()
  let wholeConfigSelected = false
  const enqueue = (transform) => {
    const run = chain.then(async () => {
      await hydration
      base = transform(base)
      let supabase = null
      try { supabase = await getClient() } catch { /* try local persistence */ }
      // Remote snapshots stay ordered; only current state may write the local cache.
      const result = await saveAutoConfig({ supabase, storage: null }, base)
      return { ...result, savedLocal: writeAutoCache(current, storage) }
    })
    chain = run.catch(() => {})
    return run
  }
  return {
    /** Reuse the caller's initial account load; no fetch per tap. */
    hydrate(promise) {
      hydration = Promise.resolve(promise).then((next) => {
        base = sanitizeAutoConfig(next)
        if (!wholeConfigSelected) {
          const merged = { ...base }
          for (const key of touched) merged[key] = current[key]
          current = merged
        }
        writeAutoCache(current, storage)
        return current
      }).catch(() => current)
      return hydration
    },
    save(next) {
      wholeConfigSelected = true
      touched.clear()
      current = sanitizeAutoConfig(next)
      const snapshot = current
      writeAutoCache(current, storage)
      return enqueue(() => snapshot)
    },
    config: () => current,
    /** The player saved a whole config on purpose (scenario dialog): it is the truth now. */
    replace(next) {
      touched.clear()
      current = sanitizeAutoConfig(next)
      base = current
      return current
    },
    adopt(next) {
      base = sanitizeAutoConfig(next)
      const merged = { ...base }
      for (const key of touched) merged[key] = current[key]
      current = merged
      return current
    },
    set(prefs) {
      for (const key of ['enabled', 'speed']) if (prefs?.[key] !== undefined) touched.add(key)
      current = mergeAutoPrefs(current, prefs)
      writeAutoCache(current, storage)
      const patch = { ...prefs }
      return enqueue((saved) => mergeAutoPrefs(saved, patch))
    },
  }
}
