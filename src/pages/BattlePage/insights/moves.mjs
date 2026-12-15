import { typeEffectiveness } from '../engine/damage.mjs'
import { TYPES } from './analyze.mjs'

/**
 * Advisory move ideas, never an action: setting a move switches a Pokémon to a custom moveset for good
 * (pokemon_growth.moves_custom), so there is nothing a Hoàn tác could restore. See the spec addendum.
 *
 * learnsets: { [uid]: { learnset: { move, method, level }[], moves: { [move]: { type, power, damageClass } } } | null }
 * Only level-up moves the Pokémon already has the level for count: they need no item and no affection.
 */
export const MAX_MOVE_ADVICE = 2

const idOf = (m) => (typeof m === 'string' ? m : m?.id ?? null)

export function moveAdvice(members, analysis, learnsets = {}) {
  const team = (members ?? []).filter(Boolean)
  const uncovered = analysis?.uncovered ?? []
  if (!team.length || !uncovered.length) return []
  const found = []
  for (const member of team) {
    const data = learnsets?.[member.uid]
    if (!data || !Number.isFinite(member.level)) continue
    const known = new Set((member.moves ?? []).map(idOf))
    let best = null
    for (const row of data.learnset ?? []) {
      if (row.method !== 'level-up' || !(row.level <= member.level) || known.has(row.move)) continue
      const ref = data.moves?.[row.move]
      if (!ref || ref.damageClass === 'status' || !(Number(ref.power) > 0) || !TYPES.includes(ref.type)) continue
      const covers = uncovered.filter((type) => typeEffectiveness(ref.type, [type]) > 1)
      if (!covers.length) continue
      const candidate = { covers, power: Number(ref.power), move: row.move, type: ref.type, level: row.level }
      if (!best || covers.length > best.covers.length || (covers.length === best.covers.length && (candidate.power > best.power || (candidate.power === best.power && candidate.move < best.move)))) {
        best = candidate
      }
    }
    if (best) {
      found.push({
        id: `move:${member.uid}:${best.move}`, kind: 'move', gain: best.covers.length,
        params: { uid: member.uid, move: best.move, type: best.type, level: best.level, covers: best.covers },
      })
    }
  }
  return found.sort((a, b) => b.gain - a.gain).slice(0, MAX_MOVE_ADVICE)
}
