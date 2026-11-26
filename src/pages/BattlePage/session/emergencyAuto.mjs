import { MOVES } from '../data/battle-data.mjs'
import { emergencyOptions } from '../engine/emergencyMove.mjs'
import { activeOf } from '../engine/state.mjs'

/**
 * Pure deterministic emergency move replacement plan for Auto on side 0.
 * Prefers replacing a status slot, otherwise the last slot; picks the highest-power supported effective candidate (tie-break: move ID).
 * Defers when reference learnset data is unavailable.
 */
export function planEmergencyAuto(state, learnsetOverrides = null) {
  const plan = []
  for (const c of activeOf(state, 0)) {
    const learnset = learnsetOverrides?.get?.(c.species) ?? c.build?.battleLearnset ?? null
    if (!learnset) continue
    const opts = emergencyOptions(state, c.uid, learnset)
    if (!opts.eligible || !opts.candidates.length) continue
    const maxSlot = Math.min(4, c.moves.length)
    if (maxSlot <= 0) continue
    const statusIdx = c.moves.slice(0, maxSlot).findIndex((m) => MOVES[m.id]?.cls === 'status')
    const slot = statusIdx >= 0 ? statusIdx : maxSlot - 1
    const moveId = [...opts.candidates].sort((a, b) => {
      const pa = MOVES[a]?.power ?? 0
      const pb = MOVES[b]?.power ?? 0
      if (pb !== pa) return pb - pa
      return a < b ? -1 : a > b ? 1 : 0
    })[0]
    if (moveId) plan.push({ uid: c.uid, slot, moveId })
  }
  return plan
}
