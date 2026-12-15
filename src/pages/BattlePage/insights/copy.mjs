import { TYPE_DATA } from '../../../components/pokemon-page/type-data.mjs'
import { ROLE_META } from '../auto/roles.mjs'

/** Vietnamese wording for the team insights. The logic modules only return ids and params; every sentence lives here. */
export const DISCLAIMER = 'Đây là phân tích hệ và vai trò, không phải dự đoán tỷ lệ thắng.'

export const typeLabel = (type) => TYPE_DATA[type]?.label ?? type
const typeList = (types = []) => types.map(typeLabel).join(', ')
const roleLabel = (role) => ROLE_META[role]?.label ?? role
const nameList = (uids = [], nameOfUid) => uids.map(nameOfUid).join(', ')

const CELL_TEXT = {
  offence: { strong: 'đội đánh hiệu quả', neutral: 'đội đánh bình thường', weak: 'chiêu của đội bị kháng' },
  defence: { exposed: 'đội bị khắc nặng', ok: 'đội chịu đòn bình thường', solid: 'đội chống chịu tốt' },
}
const CELL_SYMBOL = {
  offence: { strong: '▲', neutral: '•', weak: '▼' },
  defence: { exposed: '!', ok: '•', solid: '✓' },
}

/** Accessible name of one diagram cell, e.g. "Hệ Lửa: đội đánh hiệu quả". */
export const cellLabel = (kind, type, level) => `Hệ ${typeLabel(type)}: ${CELL_TEXT[kind][level]}`
/** A symbol shown next to the type name so a cell never relies on its colour alone. */
export const cellSymbol = (kind, level) => CELL_SYMBOL[kind][level]

export function findingText(finding, nameOfUid = (uid) => uid) {
  const p = finding.params ?? {}
  switch (finding.id) {
    case 'empty': return 'Đội chưa có Pokémon. Thêm Pokémon để xem phân tích.'
    case 'noAttacks': return 'Đội chưa có chiêu tấn công gây sát thương, nên chưa thể đánh hiệu quả hệ nào.'
    case 'exposed': return `Dễ bị khắc nặng bởi hệ ${typeList(p.types)}: số thành viên yếu trước hệ này nhiều hơn số thành viên chống được.`
    case 'uncovered': return `Chiêu tấn công hiện có bị kháng hoặc miễn nhiễm trước hệ ${typeList(p.types)}.`
    case 'noFront': return 'Chưa có Pokémon giữ vai trò đỡ đòn hoặc hỗ trợ ở tiền tuyến.'
    case 'noCarry': return 'Chưa có Pokémon giữ vai trò tấn công chính (đấu sĩ, tầm xa hoặc phá rối).'
    case 'thin': return `${nameList(p.uids, nameOfUid)} khá mỏng máu so với cả đội.`
    case 'coverageGood': return 'Chiêu tấn công của đội phủ hầu hết các hệ.'
    case 'solidAgainst': return `Đội chống chịu tốt trước hệ ${typeList(p.types)}.`
    default: return 'Nhận xét về đội hình.'
  }
}

const moveLabel = (id = '') => id.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')

/** Advisory move idea (no apply): title, why, and the warning about the first custom move. */
export function moveText(advice, nameOfUid = (uid) => uid, nameOfMove = moveLabel) {
  const p = advice.params ?? {}
  const who = nameOfUid(p.uid)
  const move = nameOfMove(p.move)
  return {
    title: `${who} có thể học ${move}`,
    reason: `Chiêu hệ ${typeLabel(p.type)} đã mở từ cấp ${p.level}, đánh hiệu quả hệ ${typeList(p.covers)}, nơi chiêu hiện tại của đội bị kháng.`,
    warning: `Lần đổi chiêu đầu tiên sẽ chuyển ${who} sang bộ chiêu tự chọn, không tự cập nhật theo cấp nữa.`,
  }
}

export function suggestionText(s, nameOfUid = (uid) => uid, nameOfItem = (id) => id) {
  const p = s.params ?? {}
  if (s.kind === 'item') {
    const who = nameOfUid(p.uid)
    const item = nameOfItem(p.itemId)
    return {
      title: `Cho ${who} mang ${item}`,
      reason: `${who} dùng chiêu hệ ${typeLabel(p.type)}; ${item} tăng sát thương chiêu này.`,
      preview: `Lấy ${item} từ túi đồ và gắn cho ${who}. Hoàn tác sẽ trả item về túi đồ.`,
    }
  }
  if (s.kind === 'role') {
    const who = nameOfUid(p.uid)
    const reasons = {
      noFront: 'Đội chưa có ai đỡ đòn ở tiền tuyến; đây là thành viên chắc nhất.',
      noCarry: 'Đội chưa có ai tấn công chính; đây là thành viên có đòn đánh mạnh nhất.',
      disagree: 'Vai trò đang đặt khác với vai trò hợp nhất theo chỉ số và chiêu của Pokémon này.',
    }
    return {
      title: `Đổi vai trò của ${who} thành ${roleLabel(p.to)}`,
      reason: reasons[p.reason] ?? reasons.disagree,
      preview: `Vai trò chính của ${who}: ${roleLabel(p.from)} → ${roleLabel(p.to)}. Chỉ là bản nháp cho tới khi bạn bấm Lưu các đội hình.`,
    }
  }
  const inName = nameOfUid(p.inUid)
  const [e0, e1] = p.exposed ?? [0, 0]
  const [u0, u1] = p.uncovered ?? [0, 0]
  const change = `Hệ bị khắc nặng: ${e0} → ${e1}; hệ đánh kém: ${u0} → ${u1}.`
  const draft = 'Chỉ là bản nháp cho tới khi bạn bấm Lưu các đội hình.'
  if (p.outUid == null) {
    return { title: `Thêm ${inName} vào đội`, reason: `Còn chỗ trống; ${inName} bù điểm yếu của đội.`, preview: `${change} ${draft}` }
  }
  const outName = nameOfUid(p.outUid)
  return { title: `Đổi ${outName} lấy ${inName}`, reason: `${inName} bù điểm yếu tốt hơn ${outName}.`, preview: `${change} ${draft}` }
}
