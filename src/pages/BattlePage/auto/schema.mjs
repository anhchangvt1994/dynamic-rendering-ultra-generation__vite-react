import { TACTICAL_ROLES } from './roleMeta.mjs'

export const AUTO_VERSION = 1
export const AUTO_SPEEDS = [1, 2, 4]
export const AUTO_LIMITS = { maxPokemon: 60, maxBytes: 16384 }

export const defaultAutoConfig = () => ({
  v: AUTO_VERSION,
  enabled: false,
  speed: 1,
  rolesByPokemon: {},
})

function sanitizeRoleEntry(raw) {
  if (!raw || typeof raw !== 'object' || !TACTICAL_ROLES.includes(raw.primary)) return null
  const secondary = TACTICAL_ROLES.includes(raw.secondary) && raw.secondary !== raw.primary ? raw.secondary : null
  return { primary: raw.primary, secondary }
}

const enc = new TextEncoder()
const byteLen = (obj) => enc.encode(JSON.stringify(obj).replace(/([,:])/g, '$1 ')).length

/**
 * Clamp stored battle_auto JSONB to tactical-role shape inside Postgres 16 KiB limit.
 * Legacy v1 rule configs gracefully migrate to empty rolesByPokemon while preserving enabled & speed.
 */
export function sanitizeAutoConfig(input) {
  const base = defaultAutoConfig()
  if (!input || typeof input !== 'object') return base
  const out = {
    v: AUTO_VERSION,
    enabled: input.enabled === true,
    speed: AUTO_SPEEDS.includes(input.speed) ? input.speed : 1,
    rolesByPokemon: {},
  }
  if (input.rolesByPokemon && typeof input.rolesByPokemon === 'object') {
    const entries = Object.entries(input.rolesByPokemon).filter(
      ([k, v]) => typeof k === 'string' && k.trim() && v && typeof v === 'object'
    )
    for (const [uid, raw] of entries) {
      if (Object.keys(out.rolesByPokemon).length >= AUTO_LIMITS.maxPokemon) break
      const clean = sanitizeRoleEntry(raw)
      if (clean) out.rolesByPokemon[uid.trim().slice(0, 64)] = clean
    }
  }
  const keys = Object.keys(out.rolesByPokemon)
  while (keys.length && byteLen(out) > AUTO_LIMITS.maxBytes) {
    delete out.rolesByPokemon[keys.pop()]
  }
  return out
}
