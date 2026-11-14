import { createRng, nextFloat } from '../engine/rng.mjs'
import { activeOf } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'
import { bestReplacement, commandsForSide, finalCell, rankCommands, replacementCommands } from './policy.mjs'

const now = () => (typeof performance !== 'undefined' ? performance.now() : 0)

/** How good a state is for `side`: a win is ±100, otherwise the difference in remaining HP share. */
export function evaluate(state, side) {
  if (state.over) return state.over.winner === 'draw' ? 0 : state.over.winner === side ? 100 : -100
  const share = (i) => state.sides[i].team.reduce((s, c) => s + c.hp / c.maxHp, 0) / state.sides[i].team.length
  const sick = (i) => state.sides[i].team.filter((c) => !c.fainted && c.status).length * 0.02
  return 50 * (share(side) - share(1 - side)) - 50 * (sick(side) - sick(1 - side))
}

/** Play a turn on a copy, with a chosen seed, then settle any replacements. null if the commands are illegal. */
export function simulate(state, commands, seed) {
  const s = structuredClone(state)
  s.rng.s = seed >>> 0
  try {
    stepMut(s, commands)
    for (let i = 0; i < 4 && s.phase === 'replace' && !s.over; i++) stepMut(s, replacementCommands(s))
  } catch {
    return null
  }
  return s
}

const product = (lists) => lists.reduce((acc, list) => acc.flatMap((a) => list.map((x) => [...a, x])), [[]])
const topJoint = (state, side, k, cap) => {
  const mine = activeOf(state, side)
  const lists = mine.map((c) => rankCommands(state, c.uid).slice(0, k))
  const clash = (combo) => new Set(combo.map((x, i) => finalCell(mine[i], x.cmd.move))).size < combo.length
  return product(lists)
    .filter((combo) => !clash(combo))
    .map((combo) => ({ cmds: combo.map((x) => x.cmd), score: combo.reduce((s, x) => s + x.score, 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, cap)
}

/**
 * Pick commands for every living Pokémon of `side` by simulating the real engine: each candidate is played against
 * the foe's best replies (depth 2) or its habitual reply (depth 1), over a few random seeds.
 * Stops after `evals` simulations or `budgetMs`, whichever comes first, and always returns a legal command set.
 */
export function chooseCommands(state, side, { depth = 2, evals = 150, budgetMs = 150, seed = 1, samples = 2 } = {}) {
  const mine = activeOf(state, side)
  const double = mine.length > 1
  // the habitual joint command always leads, so there is a candidate even when every ranked combo clashes
  const withBase = (list, cmds) => [{ cmds }, ...list.filter((c) => JSON.stringify(c.cmds) !== JSON.stringify(cmds))]
  const candidates = withBase(topJoint(state, side, double ? 3 : 5, double ? 6 : 5), commandsForSide(state, side))
  const replies = withBase(topJoint(state, 1 - side, double ? 2 : 3, double ? 4 : 3), commandsForSide(state, 1 - side))
  const fallback = candidates[0].cmds
  if (candidates.length === 1 && depth < 2) return fallback
  const rng = createRng(seed)
  const start = now()
  const spent = { n: 0 }
  const out = () => spent.n >= evals || now() - start > budgetMs
  let best = null
  let bestValue = -Infinity
  for (const cand of candidates) {
    const foes = depth >= 2 ? replies : replies.slice(0, 1)
    let worst = Infinity
    for (const reply of foes) {
      if (best && out()) break
      let total = 0
      let n = 0
      for (let k = 0; k < samples; k++) {
        const s = simulate(state, [...cand.cmds, ...reply.cmds], seed * 7919 + k * 104729 + 17)
        spent.n++
        if (s) {
          total += evaluate(s, side)
          n++
        }
      }
      if (n) worst = Math.min(worst, total / n)
    }
    if (worst === Infinity) continue
    const value = worst + (nextFloat(rng) - 0.5) * 0.01
    if (value > bestValue) {
      bestValue = value
      best = cand
    }
    if (out()) break
  }
  return (best ?? { cmds: fallback }).cmds
}

export { bestReplacement, replacementCommands }
