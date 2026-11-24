import { modifyStat } from './hooks.mjs'
import { applyStage } from './math.mjs'
import { activeOf } from './state.mjs'

export const PIERCE = { slope: 0.5, cap: 0.5, crit: 1.5 }

/** Allies of `front` standing further back in its lane (a straight shot passes through them). */
export const behindInLane = (state, front) =>
  activeOf(state, front.side)
    .filter((c) => c.uid !== front.uid && !c.fainted && c.pos.lane === front.pos.lane && c.pos.col > front.pos.col)
    .sort((a, b) => a.pos.col - b.pos.col)

/**
 * Share of a straight shot that carries past the Pokémon in front: (A / D − 1) × 0.5, in [0, 0.5].
 * A crit ignores the attacker's drops and the front's raised defence, and multiplies the share by 1.5 (still capped).
 */
export function pierceFactor(state, user, move, front, crit) {
  const off = move.cls === 'physical' ? 'atk' : 'spa'
  const def = (move.cls === 'physical') !== (state.field.wonderRoom > 0) ? 'def' : 'spd'
  let ob = user.boosts[off]
  let db = front.boosts[def]
  if (crit) {
    ob = Math.max(0, ob)
    db = Math.min(0, db)
  }
  const a = modifyStat(state, user, off, applyStage(user.stats[off], ob), { attacking: true, move, opponent: front })
  const d = modifyStat(state, front, def, applyStage(front.stats[def], db), { attacking: false, move, opponent: user })
  if (!d) return PIERCE.cap
  const f = Math.max(0, (a / d - 1) * PIERCE.slope) * (crit ? PIERCE.crit : 1)
  return Math.min(PIERCE.cap, f)
}
