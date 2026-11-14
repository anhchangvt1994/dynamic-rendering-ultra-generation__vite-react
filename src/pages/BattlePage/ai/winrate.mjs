import { stepMut } from '../engine/turn.mjs'
import { allCommands, replacementCommands } from './policy.mjs'

const CAP = 80

/** Rollouts with the one-ply policy on both sides. Never touches the state it is given. */
export function estimateWinrate(state, { games = 100, seed = 1 } = {}) {
  const tally = { p0: 0, p1: 0, draws: 0 }
  for (let g = 0; g < games; g++) {
    const s = structuredClone(state)
    s.rng.s = (seed * 2654435761 + g * 40503 + 1) >>> 0
    try {
      for (let i = 0; i < CAP && !s.over; i++) stepMut(s, s.phase === 'replace' ? replacementCommands(s) : allCommands(s))
    } catch {
      /* an impossible state counts as a draw */
    }
    const w = s.over?.winner
    if (w === 0) tally.p0++
    else if (w === 1) tally.p1++
    else tally.draws++
  }
  return { p0: tally.p0 / games, p1: tally.p1 / games, draws: tally.draws / games }
}
