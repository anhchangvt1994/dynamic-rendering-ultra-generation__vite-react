// Small rules shared by effects.mjs and field.mjs (kept apart so the two do not import each other).

export function isGrounded(state, c) {
  if (c.types.includes('flying') || c.ability === 'levitate') return false
  if (c.item === 'airballoon' && !c.itemUsed) return false
  return true
}

/** Terrain and weather that stop a status from landing. */
export function statusImmune(state, c, status) {
  if (status === 'frz' && state.field.weather === 'sun') return true
  if (!isGrounded(state, c)) return false
  const t = state.field.terrain
  return t === 'misty' || (t === 'electric' && status === 'slp')
}
