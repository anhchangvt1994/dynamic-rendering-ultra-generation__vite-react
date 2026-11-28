// Helpers for the AI tests.
import { createBattle } from '../engine/state.mjs'
import { generateNpcTeam, speciesPool } from '../engine/npcTeams.mjs'
import { legalCommands, stepMut } from '../engine/turn.mjs'
import { createRng, nextInt } from '../engine/rng.mjs'
import { activeOf } from '../engine/state.mjs'
import { commandsForSide, finalCell, replacementCommands } from './policy.mjs'

export const team = (species, level, side, seed = 1, count = species.length) =>
  generateNpcTeam({ seed, species, playerLevel: level, count, side, prefix: side === 0 ? 'p' : 'n', item: false, canonical: false })

export const battle = ({ a, b, seed = 1, mode = '1v1' }) =>
  createBattle({ seed, mode, sides: [{ name: 'A', team: a }, { name: 'B', team: b }], terrain: 'grass' })

export const randomPolicy = (state, side, rng) => {
  const taken = new Set()
  return activeOf(state, side).map((c) => {
    const l = legalCommands(state, c.uid)
    const open = l.moves.filter((m) => !taken.has(finalCell(c, m)))
    const move = open[nextInt(rng, open.length)] ?? 'stay'
    taken.add(finalCell(c, move))
    return { uid: c.uid, move, use: l.uses[nextInt(rng, l.uses.length)] }
  })
}

/** Play a match: `policies[side](state, side, turn)` returns that side's commands. Returns the winner (0, 1 or 'draw'). */
export function play(state, policies, max = 120) {
  for (let turn = 0; turn < max && !state.over; turn++) {
    if (state.phase === 'replace') stepMut(state, replacementCommands(state))
    else stepMut(state, [...policies[0](state, 0, turn), ...policies[1](state, 1, turn)])
  }
  return state.over?.winner ?? 'draw'
}
export const heuristic = (state, side) => commandsForSide(state, side)
export const rngOf = (seed) => createRng(seed)
export { speciesPool }
