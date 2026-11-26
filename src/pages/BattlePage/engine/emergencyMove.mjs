import { MOVES } from '../data/battle-data.mjs'
import { activeOf, findCombatant } from './state.mjs'
import { moveEffectiveness } from './conditions.mjs'
import { runHook } from './hooks.mjs'
import { energyCost } from './constants.mjs'

/** Immunity only, not range, affordability, accuracy or transient protection. Hooks run on a disposable copy. */
export function canDamageByImmunity(state, uid, moveId, targetUid) {
  const move = MOVES[moveId]
  if (!move || move.unsupported || move.cls === 'status') return false
  const copy = structuredClone(state)
  const user = findCombatant(copy, uid), target = findCombatant(copy, targetUid)
  if (!user || !target || moveEffectiveness(copy, move, target) === 0) return false
  return !runHook(copy, 'onTryHit', { user, target, move, events: [], immune: false }, [[target, 'target']]).immune
}

export function emergencyOptions(state, uid, learnset) {
  const user = findCombatant(state, uid)
  const no = reason => ({ eligible: false, reason, candidates: [] })
  if (!user || user.side !== 0 || user.fainted || state.over || state.phase !== 'command' || !state.sides[0].active.includes(uid)) return no('Chưa thể đổi chiêu lúc này.')
  if (state.emergencyMoves?.[uid]) return no('Đã dùng lượt đổi chiêu tạm thời trong trận này.')
  if (user.volatile.charging || user.volatile.recharge || user.volatile.locked || user.volatile.choiceLock || user.volatile.encore?.turns > 0 || user.volatile.was?.moves) return no('Đang bị khóa hoặc biến đổi bộ chiêu, chưa thể đổi.')
  const foes = activeOf(state, 1)
  const damaging = user.moves.filter(m => MOVES[m.id] && !MOVES[m.id].unsupported && MOVES[m.id].cls !== 'status')
  if (!foes.length || !damaging.length || damaging.some(m => foes.some(f => canDamageByImmunity(state, uid, m.id, f.uid)))) return no('Bộ chiêu vẫn có thể gây sát thương hoặc không có chiêu tấn công.')
  if (!learnset) return { eligible: true, reason: 'Chưa tải được danh sách chiêu.', candidates: [] }
  const existing = new Set(user.moves.map(m => m.id))
  const candidates = [...new Set(learnset.map(row => row.move))].filter(id => !existing.has(id) && foes.some(f => canDamageByImmunity(state, uid, id, f.uid))).sort()
  return { eligible: true, reason: candidates.length ? null : 'Không có chiêu thay thế phù hợp.', candidates }
}

export function replaceEmergencyMove(state, uid, slot, moveId, learnset) {
  const options = emergencyOptions(state, uid, learnset)
  const user = findCombatant(state, uid)
  if (!options.eligible || !options.candidates.includes(moveId) || !Number.isInteger(slot) || slot < 0 || slot >= Math.min(4, user.moves.length)) throw Object.assign(new Error('Không thể đổi chiêu tạm thời.'), { code: 'bad_emergency_move' })
  const change = { uid, slot, from: user.moves[slot].id, to: moveId }
  user.moves = user.moves.map((m, i) => i === slot ? { id: moveId, energyCost: energyCost(MOVES[moveId].pp) } : { ...m })
  ;(state.emergencyMoves ??= {})[uid] = change
  return change
}
