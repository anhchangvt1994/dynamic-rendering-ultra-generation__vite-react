import { MOVES, SPECIES } from '../data/battle-data.mjs'
import { energyCost } from './constants.mjs'
import { makeCombatant } from './state.mjs'

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe']
const at = (v, i) => (Array.isArray(v) ? v[i] : v) ?? 0

/** Official Gen 9 stats: base[6], level, IV and EV (number or array) and nature multipliers like { atk: 1.1, spa: 0.9 }. */
export function computeStats(base, level, { iv = 31, ev = 0, nature = {} } = {}) {
  return base.map((b, i) => {
    const core = Math.floor(((2 * b + at(iv, i) + Math.floor(at(ev, i) / 4)) * level) / 100)
    if (i === 0) return core + level + 10
    return Math.floor(((core + 5) * Math.round((nature[STAT_KEYS[i]] ?? 1) * 100)) / 100)
  })
}

/** A trainer needs at least one Pokémon in the team they carry. */
export const canBattle = (team) => (team ?? []).some((m) => m != null)
export const battleBlockReason = (team) => (canBattle(team) ? null : 'Đội hình đang trống — hãy mang theo ít nhất 1 Pokémon để thách đấu.')

const moveId = (m) => (typeof m === 'string' ? m : (m?.move ?? m?.id ?? m?.name ?? null))

/** A player's configured slots: the playable moves in slot order, and the ids battle data cannot play (kept, never hidden). */
export function configuredMoves(list, label = 'Pokémon') {
  const slots = (list ?? []).map(moveId).filter(Boolean)
  const skipped = slots.filter((id) => !MOVES[id] || MOVES[id].unsupported)
  const moves = slots.filter((id) => !skipped.includes(id)).map((id) => ({ id, energyCost: energyCost(MOVES[id].pp) }))
  if (slots.length && !moves.length) throw new Error(`${label}: chưa có chiêu nào dùng được trong đối kháng (${skipped.join(', ')}). Hãy đổi bộ chiêu trong trang Pokémon của tôi.`)
  return { moves, skipped }
}

export const usableMoves = (list) =>
  (list ?? []).map(moveId).filter((id) => id && MOVES[id] && !MOVES[id].unsupported).map((id) => ({ id, energyCost: energyCost(MOVES[id].pp) }))

/** The `pokemon_build()` result of one individual → a battle combatant. */
export function combatantFromBuild(build, species, { uid, side, item = null, label = uid }) {
  if (!Array.isArray(build?.stats) || build.stats.length !== 6 || build.stats.some((n) => !Number.isFinite(n) || n <= 0))
    throw new Error(`${label}: build phải có đúng sáu chỉ số HP/Atk/Def/SpA/SpD/Spe hợp lệ`)
  if (!Array.isArray(build.iv) || build.iv.length !== 6 || !Array.isArray(build.ev) || build.ev.length !== 6)
    throw new Error(`${label}: build thiếu IV/EV hợp lệ`)
  const sp = SPECIES[species]
  if (!sp) throw new Error(`${label}: không tìm thấy dữ liệu loài #${species}`)
  const [hp, atk, def, spa, spd, spe] = build.stats
  const { moves, skipped } = configuredMoves(build.moves, label)
  return makeCombatant({
    uid,
    side,
    species,
    name: build.nickname ?? null,
    level: build.level,
    types: sp.types,
    legendary: sp.legendary,
    stats: { hp, atk, def, spa, spd, spe },
    moves,
    ability: build.ability?.name ? build.ability.name.replace(/-/g, '') : null,
    ...{ build: { ...build, moves: [...(build.moves ?? [])], unsupportedMoves: skipped } },
    item,
  })
}
