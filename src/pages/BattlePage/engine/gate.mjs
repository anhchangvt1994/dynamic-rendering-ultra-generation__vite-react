import { computeDamage } from './damage.mjs'
import { cureStatus, damageTo } from './effects.mjs'
import { applyStage } from './math.mjs'
import { getMove } from './move.mjs'
import { chance, nextInt, shuffle } from './rng.mjs'
import { activeOf } from './state.mjs'
import { src, withSource } from './source.mjs'
import { hasStatus } from './statuses.mjs'

/** Odds (%) of what holds a Pokémon back; project rules, not the official ones. */
export const GATE = { par: 50, trapStep: 50, flinchLose: 10, flinchSelf: 25, confusionSelf: 50, flinchTurns: [2, 5] }

/** Flinch the target for 2–5 turns (seeded). Inner Focus is checked by the caller. */
export function flinch(state, t) {
  const [lo, hi] = GATE.flinchTurns
  t.volatile.flinch = lo + nextInt(state.rng, hi - lo + 1)
  t.volatile.flinchTurn = state.turn
}

/** Strikes itself or a random ally on the field: 40 power, physical, no STAB, no type. */
function selfHit(state, c, reason, events) {
  const pool = activeOf(state, c.side).filter((m) => !m.fainted)
  const target = shuffle(state.rng, pool)[0] ?? c
  const amount = computeDamage({
    level: c.level, power: 40, atk: applyStage(c.stats.atk, c.boosts.atk), def: applyStage(target.stats.def, target.boosts.def),
    rand: nextInt(state.rng, 16), crit: false, stab: 4096, effectiveness: 1, burn: false, spread: false, weather: 4096, other: [],
  })
  events.push({ t: 'selfHit', uid: c.uid, target: target.uid, amount, reason })
  damageTo(state, target, amount, events, { cause: reason })
}

const lose = (c, what, reason, events) => events.push({ t: 'blocked', uid: c.uid, what, reason })

/**
 * Checked when the Pokémon's own action comes up, before it walks. One roll decides the turn, in this order:
 * sleep/freeze → paralysis → flinch → confusion; the first that lands is the only explanation of the turn.
 * Trapping is separate: it may stop the entire action, even without walking. Returns what may still happen.
 */
export function gate(state, c, { path = [], use = null } = {}, events) {
  const out = { step: path.length > 0, move: Boolean(use) }
  if (!out.step && !out.move) return out
  const move = use ? getMove(use.move) : null
  // a recharge only explains the turn when nothing bigger (sleep, freeze…) already does
  const recharging = Boolean(c.volatile.recharge)
  delete c.volatile.recharge
  if (recharging) out.move = false
  if (hasStatus(c, 'slp')) {
    if (!(move?.id === 'sleep-talk' && out.move)) {
      lose(c, 'turn', 'slp', events)
      return { step: false, move: false }
    }
    out.step = false // Sleep Talk is a move, not a walk; the rolls below still apply
  } else if (hasStatus(c, 'frz')) {
    if (!(move?.flags.includes('defrost') && out.move)) {
      lose(c, 'turn', 'frz', events)
      return { step: false, move: false }
    }
    withSource(src('move', move.id), () => cureStatus(c, events, 'frz'))
    out.step = false
  }
  if (hasStatus(c, 'par') && chance(state.rng, GATE.par, 100)) {
    lose(c, 'turn', 'par', events)
    return { step: false, move: false }
  }
  // a flinch landed earlier this same turn waits for the next one
  if (c.volatile.flinch && c.volatile.flinchTurn !== state.turn) {
    const r = nextInt(state.rng, 100)
    if (r < GATE.flinchLose) {
      lose(c, 'turn', 'flinch', events)
      return { step: false, move: false }
    }
    if (r < GATE.flinchLose + GATE.flinchSelf && out.move) {
      selfHit(state, c, 'flinch', events)
      out.move = false
    }
  }
  if (out.move && c.volatile.confusion && chance(state.rng, GATE.confusionSelf, 100)) {
    selfHit(state, c, 'confusion', events)
    out.move = false
  }
  if ((out.step || out.move) && c.volatile.trap > 0 && chance(state.rng, GATE.trapStep, 100)) {
    lose(c, 'turn', 'trap', events)
    return { step: false, move: false }
  }
  if (c.fainted) return { step: false, move: false }
  if (recharging && use) lose(c, 'move', 'recharge', events)
  return out
}
