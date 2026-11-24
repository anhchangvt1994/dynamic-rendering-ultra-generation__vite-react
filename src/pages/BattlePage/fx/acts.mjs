/** Events that open a new action: a Pokémon starts its turn (walks, attacks, is held back) or the end of turn begins. */
// a miss with `move` is a move that never fired (out of reach, no target): it opens the user's action
export const ACT_START = new Set(['move', 'blocked', 'selfHit', 'switchIn', 'step', 'residual', 'turn', 'cant', 'confusedHit', 'noEnergy', 'missMove'])
/** The Pokémon whose action an event opens; null for turn and end-of-turn markers. */
const actorOf = (e) => (e.t === 'turn' || e.t === 'residual' ? null : e.uid)

/**
 * The action index of every event: one index per Pokémon action (its blocked check, steps, move and every consequence),
 * one per end-of-turn phase. Shared by the beat timeline and the battle log so both agree on what "one action" is.
 */
export function actOf(events) {
  const out = []
  let act = -1
  let actor
  let residual = false
  for (const e of events) {
    const kind = e.t === 'miss' && e.move ? 'missMove' : e.t
    const starts = ACT_START.has(kind) && !residual && (e.t === 'turn' || e.t === 'residual' || actorOf(e) !== actor || e.t === 'switchIn')
    if (e.t === 'turn') residual = false
    if (starts || act < 0) {
      // a Pokémon's move right after its own steps or block stays in the same action
      act++
      actor = actorOf(e)
    }
    if (e.t === 'residual') residual = true
    out.push(act)
  }
  return out
}
