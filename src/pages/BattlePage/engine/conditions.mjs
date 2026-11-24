// Small rules shared by effects.mjs and field.mjs (kept apart so the two do not import each other).
import { typeEffectiveness } from './damage.mjs'

export function isGrounded(state, c) {
  if (state.field.gravity > 0) return true
  if (c.volatile?.magnetRise > 0 || c.volatile?.telekinesis > 0) return false
  if (c.types.includes('flying') || c.ability === 'levitate') return false
  if (c.item === 'airballoon' && !c.itemUsed) return false
  return true
}

/**
 * Type effectiveness of a move on one target, with the airborne rules: a Ground move cannot reach a Flying type
 * (the type chart's 0), nor a Pokémon lifted by Magnet Rise; Gravity pulls everyone down, Flying types included.
 * Levitate and Air Balloon stay ability/item hooks (Mold Breaker must be able to pierce Levitate).
 */
export function moveEffectiveness(state, move, t) {
  if (move.struggle) return 1
  const ground = move.type === 'ground' && move.cls !== 'status'
  if (ground && state.field.gravity > 0) return typeEffectiveness(move.type, t.types.filter((x) => x !== 'flying'))
  if (ground && (t.volatile?.magnetRise > 0 || t.volatile?.telekinesis > 0)) return 0
  // Foresight / Odor Sleuth: Ghosts lose their immunity to Normal and Fighting; Miracle Eye: Dark loses its to Psychic
  const id = t.volatile?.identified
  if (id === 'ghost' && (move.type === 'normal' || move.type === 'fighting')) return typeEffectiveness(move.type, t.types.filter((x) => x !== 'ghost'))
  if (id === 'dark' && move.type === 'psychic') return typeEffectiveness(move.type, t.types.filter((x) => x !== 'dark'))
  return typeEffectiveness(move.type, t.types)
}

/** Terrain and weather that stop a status from landing. */
export function statusImmune(state, c, status) {
  if (status === 'frz' && state.field.weather === 'sun') return true
  if (!isGrounded(state, c)) return false
  const t = state.field.terrain
  return t === 'misty' || (t === 'electric' && status === 'slp')
}
