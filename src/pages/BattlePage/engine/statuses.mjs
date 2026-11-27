// Adverse conditions can coexist: `c.statuses` maps a status id to the end-of-turn ticks it has left.
// Rules of this project (not official Pokémon rules):
//  - brn, par, slp, frz and one poison (psn or tox) may be held at the same time; the same status never stacks.
//  - each lasts 2–7 end-of-turn ticks (the landing turn counts as the first), rolled from the engine's seeded RNG when it lands, then it ends with a `cure` event.
//  - brn takes 1/16 of max HP, psn 1/8, tox 1/16 × its counter, at the end of every turn; par halves speed and skips the
//    action half the time; slp and frz stop both stepping and moves; confusion (volatile) hits itself 1 time in 3.
import { nextInt } from './rng.mjs'

export const STATUS_IDS = ['brn', 'par', 'psn', 'tox', 'slp', 'frz']
export const MIN_TURNS = 2
export const MAX_TURNS = 7

/** End-of-turn ticks a fresh status lasts, 2–7 (the tick of the turn it landed in is the first). */
export const rollTurns = (rng) => MIN_TURNS + nextInt(rng, MAX_TURNS - MIN_TURNS + 1)

export const hasStatus = (c, status) => Boolean(c?.statuses && status in c.statuses)
export const statusList = (c) => Object.keys(c?.statuses ?? {})
export const hasAnyStatus = (c) => statusList(c).length > 0
const POISON = ['psn', 'tox']
/** True when `status` can still be added: not already held, and only one kind of poison. */
export const freeSlot = (c, status) => !hasStatus(c, status) && !(POISON.includes(status) && POISON.some((p) => hasStatus(c, p)))
/** Why a Pokémon cannot act this turn, in the order they bite: sleep, then freeze. */
export const blockReason = (c) => (hasStatus(c, 'slp') ? 'sleep' : hasStatus(c, 'frz') ? 'frozen' : null)
