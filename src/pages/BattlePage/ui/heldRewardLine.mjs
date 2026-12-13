import { HELD_TEXT, heldItemOf } from '../heldItems.mjs'

/** "Nhận Life Orb ×1" for each held item a win dropped (best tier first); unknown ids and bad counts are skipped. */
export function heldRewardLines(held) {
  return Object.entries(held ?? {})
    .map(([id, n]) => ({ item: heldItemOf(id), n: Number(n) }))
    .filter((x) => x.item && HELD_TEXT[x.item.id] && x.n > 0)
    .sort((a, b) => b.item.tier - a.item.tier || a.item.id.localeCompare(b.item.id))
    .map(({ item, n }) => `Nhận ${HELD_TEXT[item.id].name} ×${n}`)
}
