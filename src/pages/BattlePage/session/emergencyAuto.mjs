import { MOVES } from '../data/battle-data.mjs'
import { learnsetRowsFor } from '../data/canonicalLearnsets.mjs'
import { emergencyOptions, canDamageByImmunity } from '../engine/emergencyMove.mjs'
import { activeOf } from '../engine/state.mjs'

/**
 * Pure deterministic emergency move replacement plan for Auto on `opts.side` (0 or 1).
 * Prefers replacing a status slot, otherwise the last slot; picks the highest-power supported effective candidate (tie-break: move ID).
 * Side 1 uses canonical species learnset when no override is supplied.
 */
export function planEmergencyAuto(state, learnsetOverrides = null, opts = {}) {
  const side = opts?.side ?? 0
  const allowSide1 = side === 1
  const foes = activeOf(state, 1 - side)
  if (!foes.length) return []
  const plan = []
  for (const c of activeOf(state, side)) {
    const learnset = learnsetOverrides?.get?.(c.species) ?? c.build?.battleLearnset ?? (side === 1 ? learnsetRowsFor(c.species) : null)
    if (!learnset) continue
    if (c.moves.some(m => foes.some(f => canDamageByImmunity(state, c.uid, m.id, f.uid)))) continue
    const eOpts = emergencyOptions(state, c.uid, learnset, { allowSide1 })
    const effective = eOpts.candidates.filter(id => foes.some(f => canDamageByImmunity(state, c.uid, id, f.uid)))
    if (!eOpts.eligible || !effective.length) continue
    const maxSlot = Math.min(4, c.moves.length)
    if (maxSlot <= 0) continue
    const statusIdx = c.moves.slice(0, maxSlot).findIndex((m) => MOVES[m.id]?.cls === 'status')
    const slot = statusIdx >= 0 ? statusIdx : maxSlot - 1
    const moveId = [...effective].sort((a, b) => {
      const pa = MOVES[a]?.power ?? 0
      const pb = MOVES[b]?.power ?? 0
      if (pb !== pa) return pb - pa
      return a < b ? -1 : a > b ? 1 : 0
    })[0]
    if (moveId) plan.push({ uid: c.uid, slot, moveId })
  }
  return plan
}
