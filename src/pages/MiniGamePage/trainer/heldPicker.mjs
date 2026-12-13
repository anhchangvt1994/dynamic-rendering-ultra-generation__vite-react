import { HELD_TEXT, heldItemOf } from '../../BattlePage/heldItems.mjs'

/**
 * What a Pokémon can be given: every held item the trainer has in stock, plus the ones another Pokémon carries (the
 * server moves those when the stock is empty). Best tier first, then by name.
 *  - left: copies in stock
 *  - usedBy: who carries it (only when the stock is empty, i.e. choosing it moves it)
 *  - mine: this Pokémon already carries it
 */
export function pickerOptions({ held, individuals, currentId, labelOf }) {
  const worn = new Map()
  for (const who of individuals ?? []) if (who.heldItem && who.id !== currentId && !worn.has(who.heldItem)) worn.set(who.heldItem, who)
  const mineId = (individuals ?? []).find((who) => who.id === currentId)?.heldItem ?? null
  const ids = new Set([...Object.keys(held ?? {}).filter((id) => held[id] > 0), ...worn.keys(), ...(mineId ? [mineId] : [])])
  return [...ids]
    .filter((id) => heldItemOf(id) && HELD_TEXT[id])
    .map((id) => {
      const left = held?.[id] ?? 0
      const option = { id, name: HELD_TEXT[id].name, hint: HELD_TEXT[id].hint, left }
      if (id === mineId) option.mine = true
      else if (left === 0 && worn.has(id)) option.usedBy = { id: worn.get(id).id, label: labelOf(worn.get(id)) }
      return option
    })
    .sort((a, b) => heldItemOf(b.id).tier - heldItemOf(a.id).tier || a.name.localeCompare(b.name))
}
