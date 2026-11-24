import { applyStage, chain, mod4096 } from './math.mjs'
import { runHook } from './hooks.mjs'
import { findCombatant } from './state.mjs'
import { shuffle } from './rng.mjs'
import { hasStatus } from './statuses.mjs'

/** Speed after stages, item/side modifiers and paralysis (Showdown getActionSpeed, minus Trick Room). */
export function effectiveSpeed(state, c) {
  let s = applyStage(c.stats.spe, c.boosts.spe)
  const mods = []
  runHook(state, 'modifySpeed', { c, mods }, [[c, 'self']])
  if (state.field.tailwind[c.side] > 0) mods.push(8192)
  if (mods.length) s = mod4096(s, chain(mods))
  if (hasStatus(c, 'par')) s = Math.floor((s * 50) / 100)
  return s % 8192
}

const actionSpeed = (state, uid) => {
  const s = effectiveSpeed(state, findCombatant(state, uid))
  return state.field.trickRoom > 0 ? (10000 - s) & 8191 : s
}

/**
 * Sort key, descending: phase (movement before attacks) → priority → speed. Exact ties are shuffled with the
 * battle's seeded rng, after being put in uid order so the result never depends on the input order.
 */
export function orderActions(state, actions) {
  const keyed = actions
    .map((a) => ({ a, speed: actionSpeed(state, a.uid) }))
    .sort((x, y) => x.a.phase - y.a.phase || y.a.priority - x.a.priority || y.speed - x.speed || (x.a.uid < y.a.uid ? -1 : 1))
  const out = []
  for (let i = 0; i < keyed.length; ) {
    let j = i + 1
    while (j < keyed.length && keyed[j].a.phase === keyed[i].a.phase && keyed[j].a.priority === keyed[i].a.priority && keyed[j].speed === keyed[i].speed) j++
    const group = keyed.slice(i, j).map((k) => k.a)
    out.push(...(group.length > 1 ? shuffle(state.rng, group) : group))
    i = j
  }
  return out
}

/** True when `me` (no priority) acts before `foe` using a move of `priority`: only then can a sidestep take it out of the shot's way. */
export function actsBefore(state, me, foe, priority = 0) {
  const p = priority
  if (p !== 0) return p < 0
  const a = effectiveSpeed(state, me)
  const b = effectiveSpeed(state, foe)
  return state.field.trickRoom > 0 ? a < b : a > b
}
