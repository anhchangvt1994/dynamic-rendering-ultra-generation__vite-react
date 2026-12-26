import { ROLE_META } from '../auto/roleMeta.mjs'

const label = (role) => ROLE_META[role]?.label ?? role

export function reasonText(why) {
  if (why.status) return `hợp vai trò ${label(why.role)}`
  const parts = []
  if (why.superEffective >= 20) parts.push(`khắc hệ ${why.superEffective}% đối thủ hay gặp`)
  if (why.stab) parts.push('cùng hệ với Pokémon')
  if (why.reach) parts.push('đánh được từ hàng sau')
  return parts.join(', ') || (why.newType ? 'thêm hệ tấn công' : why.stronger ? 'mạnh hơn chiêu cùng hệ đang có' : 'có ích hơn chiêu bị thay')
}

/** Whether the saved moves are still the set the advice started from, or the one it saved. */
export const fitsMoves = (member, moves) => [member.before, member.after]
  .some((set) => set.every((move, i) => (moves[i] ?? null) === move))

export const roleText = ({ roleBefore, roleAfter }) =>
  roleBefore === roleAfter ? label(roleAfter) : `${label(roleBefore)} → ${label(roleAfter)}`

const VERDICT = {
  better: 'Bộ mới thắng nhiều hơn rõ trong mô phỏng.',
  worse: 'Bộ mới thua nhiều hơn rõ, nên giữ bộ cũ.',
  unclear: 'Chênh lệch này chưa đủ để kết luận bộ nào hơn.',
}
export function compareText({ oldWins, newWins, draws, verdict }) {
  if (!oldWins && !newWins) return `Cả hai bộ đều không thắng trận nào trong ${draws} trận, nên chưa so được.`
  const end = oldWins === newWins ? 'Hai bộ thắng như nhau.' : VERDICT[verdict]
  return `Bộ cũ thắng ${oldWins}/${draws}, bộ mới thắng ${newWins}/${draws}. ${end}`
}

export const deadlineText = (what) => what === 'sim'
  ? 'Quá 30 giây nên đã dừng, chưa có so sánh. Gợi ý bên dưới vẫn dùng được.'
  : 'Quá 30 giây nên đã dừng, chưa có gợi ý. Hãy thử lại.'

/** `kept`: [{ name, move, reason }] that could not return; `returned`: how many slots did. */
export function undoText(kept, returned) {
  if (!kept.length) return 'Đã trả lại bộ chiêu cũ.'
  const list = kept.map((k) => `${k.move} của ${k.name} (${k.reason})`).join(', ')
  return `${returned ? 'Đã trả lại các chiêu lấy lại được. ' : ''}Chưa lấy lại được: ${list}.`
}

export function errorText(e, what, nameOf = null) {
  if (e?.code === 'deadline') return deadlineText(what)
  // a chunk that did not load: the browser's own English text helps nobody
  if (!e?.message || e instanceof TypeError || e instanceof SyntaxError) return 'Chưa làm được, hãy thử lại.'
  if (e.code === 'partial' && nameOf && e.uids?.length) return `${e.message.replace(/\.$/, '')}: ${e.uids.map(nameOf).join(', ')}.`
  return e.message
}
