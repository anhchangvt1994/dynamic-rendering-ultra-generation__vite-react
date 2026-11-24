import { switchIn } from './entry.mjs'
import { findCombatant } from './state.mjs'
import { restoreOriginals } from './rewrite.mjs'

export const reservesOf = (state, side) => state.sides[side].team.filter((c) => !c.fainted && !state.sides[side].active.includes(c.uid))

/** The reserve the engine brings in when nobody chooses: healthiest first, then team order. */
export function autoReserve(state, side, rng = null) {
  const list = reservesOf(state, side)
  if (!list.length) return null
  if (rng) return list[Math.floor(rng() * list.length)]
  return [...list].sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp)[0]
}

const FRESH = () => ({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 })

/** `incoming` takes the cell of the Pokémon in `slot`. A voluntary swap wipes what only lasted while on the field. */
export function placeAt(state, side, slot, incoming, events, voluntary = false) {
  const s = state.sides[side]
  const gone = findCombatant(state, s.active[slot])
  restoreOriginals(gone)
  incoming.pos = { ...gone.pos }
  s.active[slot] = incoming.uid
  if (voluntary) {
    gone.volatile = {}
    gone.boosts = FRESH()
    if (state.swapped) state.swapped[gone.uid] = incoming.uid
    if (state.aims) state.aims[incoming.uid] = { ...incoming.pos }
  }
  switchIn(state, incoming, events, voluntary ? gone.uid : null)
}

/**
 * Switch the active Pokémon `uid` for `incoming` because of an effect (U-turn, Roar…), not a command.
 * `pass` carries stat stages and a few volatiles to the newcomer (Baton Pass, Shed Tail).
 */
export function swapForced(state, uid, incoming, events, { pass = null } = {}) {
  const c = findCombatant(state, uid)
  const slot = state.sides[c.side].active.indexOf(uid)
  if (slot < 0 || !incoming) return false
  const carry = pass ? { boosts: { ...c.boosts }, volatile: Object.fromEntries(pass.volatile.filter((k) => c.volatile[k]).map((k) => [k, c.volatile[k]])) } : null
  placeAt(state, c.side, slot, incoming, events, true)
  if (carry) {
    incoming.boosts = carry.boosts
    Object.assign(incoming.volatile, carry.volatile)
  }
  return true
}
