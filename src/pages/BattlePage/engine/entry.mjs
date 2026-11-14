import { applyHazards } from './field.mjs'
import { isKnownAbility, isKnownItem, runHook } from './hooks.mjs'
import { effectiveSpeed } from './order.mjs'
import { allActive } from './state.mjs'

/** A Pokémon arrives: hazards bite, then its ability (Intimidate, weather setters…) fires. */
export function switchIn(state, c, events) {
  c.volatile = {}
  c.boosts = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 }
  if (c.status === 'tox') c.statusTurns = 1
  events.push({ t: 'switchIn', uid: c.uid, side: c.side, pos: { ...c.pos } })
  applyHazards(state, c, events)
  if (!c.fainted) runHook(state, 'onSwitchIn', { c, events }, [[c, 'self']])
}

/** The opening: everyone on the field arrives, fastest first, and unknown abilities/items are reported once. */
export function startBattle(state, events) {
  const list = allActive(state).sort((a, b) => effectiveSpeed(state, b) - effectiveSpeed(state, a) || (a.uid < b.uid ? -1 : 1))
  for (const c of list) {
    if (!isKnownAbility(c.ability)) events.push({ t: 'unsupported', id: c.ability })
    if (!isKnownItem(c.item)) events.push({ t: 'unsupported', id: c.item })
    switchIn(state, c, events)
  }
}
