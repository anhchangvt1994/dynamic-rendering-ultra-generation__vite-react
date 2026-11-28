import { readFileSync } from 'node:fs'

const DATA = JSON.parse(readFileSync(new URL('./canonicalLearnsets.json', import.meta.url), 'utf8'))

const cache = new Map()
const rowCache = new Map()

/** Canonical supported move IDs for `species` (sorted), or [] when unknown. */
export function learnsetFor(species) {
  const id = Number(species)
  if (cache.has(id)) return cache.get(id)
  const list = (DATA.learnsets[id] ?? []).map((i) => DATA.moves[i]).filter(Boolean)
  cache.set(id, list)
  return list
}

/** `{ move }[]` format matching `pokemon_learnset` RPC / `emergencyOptions`. */
export function learnsetRowsFor(species) {
  const id = Number(species)
  if (rowCache.has(id)) return rowCache.get(id)
  const rows = learnsetFor(id).map((move) => ({ move }))
  rowCache.set(id, rows)
  return rows
}
