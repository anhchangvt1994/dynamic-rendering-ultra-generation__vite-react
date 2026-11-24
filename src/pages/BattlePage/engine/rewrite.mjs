// Changes that last only while a Pokémon stays on the field (type, ability, stats, moves): the first change keeps the original in
// `volatile.was`, and leaving the field puts it back.
const was = (c) => (c.volatile.was ??= {})

export function restoreOriginals(c) {
  const w = c.volatile?.was
  if (!w) return
  if (w.types) c.types = w.types
  if ('ability' in w) c.ability = w.ability
  if (w.stats) Object.assign(c.stats, w.stats)
  if (w.moves) c.moves = w.moves
  delete c.volatile.was
}
export function setTypes(c, types) {
  was(c).types ??= [...c.types]
  c.types = [...types]
}
export function setAbility(c, id) {
  const w = was(c)
  if (!('ability' in w)) w.ability = c.ability
  c.ability = id
}
export function setStat(c, stat, value) {
  const w = (was(c).stats ??= {})
  w[stat] ??= c.stats[stat]
  c.stats[stat] = value
}
export function setMoves(c, moves) {
  was(c).moves ??= c.moves.map((m) => ({ ...m }))
  c.moves = moves
}
