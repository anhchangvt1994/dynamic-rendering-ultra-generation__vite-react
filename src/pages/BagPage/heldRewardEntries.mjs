import { HELD_TEXT, heldItemOf } from '../BattlePage/heldItems.mjs'

/** Display only recognized held items; never send these through ordinary Pokémon-gift handlers. */
export function heldRewardEntries(held) {
  return Object.entries(held ?? {})
    .filter(([id, count]) => heldItemOf(id) && HELD_TEXT[id] && Number.isSafeInteger(count) && count > 0)
    .sort(([a], [b]) => heldItemOf(b).tier - heldItemOf(a).tier || a.localeCompare(b))
    .map(([id, count]) => ({ id, name: HELD_TEXT[id].name, count }))
}
