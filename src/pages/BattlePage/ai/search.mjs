import { createRng, nextFloat } from '../engine/rng.mjs'
import { typeEffectiveness } from '../engine/damage.mjs'
import { activeOf } from '../engine/state.mjs'
import { legalCommands, stepMut } from '../engine/turn.mjs'
import { normalizePath } from '../engine/grid.mjs'
import { getMove } from '../engine/move.mjs'
import { bestReplacement, commandsForSide, finalCell, rankCommands, replacementCommands, switchCommands } from './policy.mjs'

const now = () => (typeof performance !== 'undefined' ? performance.now() : 0)

/** How good a state is for `side`: a win is ±100, otherwise the difference in remaining HP share. */
export function evaluate(state, side, strong = false) {
  if (state.over) return state.over.winner === 'draw' ? 0 : state.over.winner === side ? 100 : -100
  if (strong) return evaluateStrong(state, side)
  const share = (i) => state.sides[i].team.reduce((s, c) => s + c.hp / c.maxHp, 0) / state.sides[i].team.length
  const sick = (i) => state.sides[i].team.filter((c) => !c.fainted && Object.keys(c.statuses).length).length * 0.02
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
export function chooseCommands(state, side, { depth = 2, evals = 150, budgetMs = 150, seed = 1, samples = 2, dodgeRate = 1, maxDodgeStreak = Infinity, strong = false, breadth = 1, blend = 0, rollout = 0 } = {}) {
  return mixUp(state, side, searchCommands(state, side, { depth, evals, budgetMs, seed, samples, strong, breadth, blend, rollout }), seed, dodgeRate, maxDodgeStreak)
}

/**
 * The search assumes the foe always fires down our lane, so it sidesteps every turn and a straight shot can never land.
 * A real opponent has to guess: each sidestep made to dodge a straight shot is only kept with probability `dodgeRate`
 * and never after `maxDodgeStreak` sidesteps in a row (seeded, so a battle stays reproducible); otherwise the Pokémon holds its cell and attacks. The default 1 keeps the
 * full-strength search (AI-vs-AI estimates and tests); the player's battle passes a lower rate.
 */
export function mixUp(state, side, commands, seed, dodgeRate, maxDodgeStreak = Infinity) {
  if (dodgeRate >= 1 && maxDodgeStreak === Infinity) return commands
  const rng = createRng((seed ^ 0x5bd1e995) >>> 0)
  const mine = activeOf(state, side)
  const shooters = activeOf(state, 1 - side).filter((f) => legalCommands(state, f.uid).uses.some((u) => ['line', 'long'].includes(getMove(u.move)?.spatial) && getMove(u.move).cls !== 'status'))
  const mixed = commands.map((cmd) => {
    const roll = nextFloat(rng)
    const sideways = normalizePath(cmd.move).some((d) => d === 'left' || d === 'right')
    if (!sideways || !shooters.length) return cmd
    // a hard ceiling: after `maxDodgeStreak` sidesteps in a row the next turn is always held
    if ((state.streak?.[cmd.uid] ?? 0) < maxDodgeStreak && roll < dodgeRate) return cmd
    return { ...cmd, move: 'stay' }
  })
  // If holding a Pokémon back created a cell collision with a partner stepping onto its old cell, hold the moving partner too.
  const cellOf = (cmd) => {
    const mon = mine.find((m) => m.uid === cmd.uid)
    return mon ? finalCell(mon, cmd.move) : cmd.uid
  }
  const stayCellOf = (cmd) => {
    const mon = mine.find((m) => m.uid === cmd.uid)
    return mon ? finalCell(mon, 'stay') : cmd.uid
  }
  const held = new Set(mixed.filter((c) => c.move === 'stay').map(stayCellOf))
  const seen = new Set(held)
  return mixed.map((cmd) => {
    if (cmd.move === 'stay') return cmd
    const cell = cellOf(cmd)
    if (!seen.has(cell)) { seen.add(cell); return cmd }
    return { ...cmd, move: 'stay' }
  })
}

const alive = (i, s) => s.sides[i].team.filter((c) => !c.fainted)
const boostSum = (c) => Object.values(c.boosts).reduce((a, b) => a + b, 0)
/** Harder AI's view: HP share, Pokémon left, the type edge of those on the field, and stat stages. */
function evaluateStrong(state, side) {
  const me = side
  const foe = 1 - side
  const share = (i) => state.sides[i].team.reduce((s, c) => s + c.hp / c.maxHp, 0) / state.sides[i].team.length
  const sick = (i) => alive(i, state).filter((c) => Object.keys(c.statuses).length).length * 0.02
  const left = (alive(me, state).length - alive(foe, state).length) / state.sides[me].team.length
  const edge = (a, b) => (a.length && b.length ? Math.max(...a.flatMap((x) => b.map((y) => Math.max(...x.types.map((t) => typeEffectiveness(t, y.types)))))) : 1)
  const mine = activeOf(state, me)
  const theirs = activeOf(state, foe)
  const type = Math.max(-1, Math.min(1, edge(mine, theirs) - edge(theirs, mine))) * 4
  const boosts = (mine.reduce((n, c) => n + boostSum(c), 0) - theirs.reduce((n, c) => n + boostSum(c), 0)) * 0.8
  return 50 * (share(me) - share(foe)) + 22 * left + type + Math.max(-6, Math.min(6, boosts)) - 50 * (sick(me) - sick(foe))
}

function searchCommands(state, side, { depth, evals, budgetMs, seed, samples, strong, breadth, blend = 0, rollout = 0 }) {
  const mine = activeOf(state, side)
  const double = mine.length > 1
  // the habitual joint command always leads, so there is a candidate even when every ranked combo clashes
  const withBase = (list, cmds) => [{ cmds }, ...list.filter((c) => JSON.stringify(c.cmds) !== JSON.stringify(cmds))]
  const base = commandsForSide(state, side)
  // a threatened Pokémon may also be pulled out: the same joint plan with that one command replaced by a switch
  const swaps = switchCommands(state, side).map((sw) => {
    const swMon = mine.find((m) => m.uid === sw.uid)
    const swCell = swMon ? finalCell(swMon, 'stay') : null
    const cmds = base.map((cmd) => {
      if (cmd.uid === sw.uid) return sw
      const mon = mine.find((m) => m.uid === cmd.uid)
      return mon && swCell && finalCell(mon, cmd.move) === swCell ? { ...cmd, move: 'stay' } : cmd
    })
    return { cmds }
  })
  const candidates = [...withBase(topJoint(state, side, double ? 3 + breadth : 4 + breadth, Math.round((double ? 6 : 5) * breadth * 1.6)), base), ...swaps]
  const replies = withBase(topJoint(state, 1 - side, double ? 1 + breadth : 2 + breadth, Math.round((double ? 4 : 3) * (1 + (breadth - 1) * 0.8))), commandsForSide(state, 1 - side))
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
    let sum = 0
    let seen = 0
    for (const reply of foes) {
      if (best && out()) break
      let total = 0
      let n = 0
      for (let k = 0; k < samples; k++) {
        const s = simulate(state, [...cand.cmds, ...reply.cmds], seed * 7919 + k * 104729 + 17)
        spent.n++
        if (s && rollout) playOn(s, rollout)
        if (s) {
          total += evaluate(s, side, strong)
          n++
        }
      }
      if (n) {
        worst = Math.min(worst, total / n)
        sum += total / n
        seen++
      }
    }
    if (worst === Infinity) continue
    const value = (1 - blend) * worst + blend * (sum / seen) + (nextFloat(rng) - 0.5) * 0.01
    if (value > bestValue) {
      bestValue = value
      best = cand
    }
    if (out()) break
  }
  return (best ?? { cmds: fallback }).cmds
}

/** A few more turns with both sides' habitual commands, so a plan's payoff after this turn counts too. */
function playOn(s, turns) {
  try {
    for (let i = 0; i < turns && !s.over; i++) {
      stepMut(s, s.phase === 'replace' ? replacementCommands(s) : [...commandsForSide(s, 0), ...commandsForSide(s, 1)])
    }
  } catch {
    /* an impossible line just stops here */
  }
}

export { bestReplacement, replacementCommands }
