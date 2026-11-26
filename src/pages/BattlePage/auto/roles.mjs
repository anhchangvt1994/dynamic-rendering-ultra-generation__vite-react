import { MOVES, SPECIES } from '../data/battle-data.mjs'

export const TACTICAL_ROLES = ['tank', 'support', 'brawler', 'ranged', 'disruptor']

export const ROLE_META = {
  tank: {
    id: 'tank',
    label: 'Đỡ đòn',
    short: 'Đỡ đòn',
    soccer: 'Hậu vệ',
    col: 0,
    summary: 'Đứng sát lưới chắn đòn thẳng, hút sát thương và giữ nhịp cho đồng đội.',
  },
  support: {
    id: 'support',
    label: 'Hỗ trợ',
    short: 'Hỗ trợ',
    soccer: 'Tiền vệ',
    col: 0,
    summary: 'Dựng màn chắn, tăng tốc, hồi HP hoặc giải trạng thái cho cả đội.',
  },
  brawler: {
    id: 'brawler',
    label: 'Đấu sĩ',
    short: 'Đấu sĩ',
    soccer: 'Tiền đạo',
    col: 1,
    summary: 'Núp sau tuyến trước để tự buff rồi áp sát tung đòn dứt điểm mạnh.',
  },
  ranged: {
    id: 'ranged',
    label: 'Tầm xa',
    short: 'Tầm xa',
    soccer: 'Xạ thủ',
    col: 2,
    summary: 'Giữ hàng cuối, tận dụng tốc độ né đòn và xoay chiêu tầm xa gây áp lực.',
  },
  disruptor: {
    id: 'disruptor',
    label: 'Phá rối',
    short: 'Phá rối',
    soccer: 'Đánh chặn',
    col: 1,
    summary: 'Gây trạng thái bất lợi, hạ chỉ số, đánh rơi vật phẩm và dọn mục tiêu yếu.',
  },
}

const REDIRECT_MOVES = new Set(['follow-me', 'rage-powder'])
const TEAM_SUPPORT_MOVES = new Set([
  'reflect', 'light-screen', 'aurora-veil', 'tailwind', 'helping-hand',
  'heal-bell', 'aromatherapy', 'jungle-healing', 'lunar-blessing', 'life-dew',
  'safeguard', 'mist', 'wide-guard', 'quick-guard', 'crafty-shield', 'coaching', 'howl',
])
const SETUP_MOVES = new Set([
  'swords-dance', 'nasty-plot', 'calm-mind', 'bulk-up', 'dragon-dance',
  'quiver-dance', 'coil', 'shell-smash', 'belly-drum', 'agility', 'work-up',
  'iron-defense', 'amnesia', 'acid-armor', 'growth', 'tail-glow', 'shift-gear',
])
const HEAL_SELF_MOVES = new Set(['recover', 'roost', 'slack-off', 'soft-boiled', 'milk-drink', 'moonlight', 'morning-sun', 'synthesis', 'shore-up', 'wish', 'rest'])

const moveId = (m) => (typeof m === 'string' ? m : m?.id ?? m?.move ?? null)

/** Suggest a sensible primary + optional secondary tactical role from stats and moveset. */
export function suggestRolesFor(member = {}) {
  const sp = SPECIES[member.species] ?? {}
  const st = member.stats ?? {}
  const arr = Array.isArray(st) ? st : null
  const base = sp.base ?? []
  const hp = (arr ? arr[0] : st.hp) ?? base[0] ?? 100
  const atk = (arr ? arr[1] : st.atk) ?? base[1] ?? 80
  const def = (arr ? arr[2] : st.def) ?? base[2] ?? 80
  const spa = (arr ? arr[3] : st.spa) ?? base[3] ?? 80
  const spd = (arr ? arr[4] : st.spd) ?? base[4] ?? 80
  const spe = (arr ? arr[5] : st.spe) ?? base[5] ?? 80
  const moves = (member.moves ?? []).map(moveId).filter(Boolean).map((id) => MOVES[id]).filter(Boolean)

  const scores = { tank: 0, support: 0, brawler: 0, ranged: 0, disruptor: 0 }
  const bulk = hp * 0.4 + def + spd
  const offense = Math.max(atk, spa)

  if (bulk >= 250) scores.tank += 25
  if (def + spd > atk + spa) scores.tank += 20
  if (spe < 75 && bulk > 200) scores.tank += 12

  if (spe >= 100 && spa >= atk) scores.ranged += 24
  else if (spe >= 95) scores.ranged += 12
  if (atk >= spa && atk >= 100) scores.brawler += 22
  if (spe >= 90 && moves.some((m) => m.cls === 'status')) scores.disruptor += 10

  for (const m of moves) {
    if (REDIRECT_MOVES.has(m.id) || m.effect?.volatile === 'protect') scores.tank += 28
    if (HEAL_SELF_MOVES.has(m.id)) scores.tank += 14
    if (TEAM_SUPPORT_MOVES.has(m.id) || ['allySide', 'allyTeam', 'adjacentAlly', 'allies'].includes(m.target)) scores.support += 32
    if (m.cls === 'status' && (m.effect?.status || m.effect?.volatile === 'confusion' || m.effect?.boosts)) {
      const targetSelf = m.target === 'self'
      if (!targetSelf) scores.disruptor += 26
    }
    if (m.id === 'knock-off' || m.secondary?.some((s) => s.status || s.boosts)) scores.disruptor += 10
    if (SETUP_MOVES.has(m.id) || (m.cls === 'status' && m.effect?.boosts && m.target === 'self')) scores.brawler += 20
    if (m.cls !== 'status') {
      if (m.spatial === 'melee') scores.brawler += 16
      else if (['line', 'long', 'area'].includes(m.spatial)) scores.ranged += 16
      else if (m.cls === 'special') scores.ranged += 10
      else scores.brawler += 10
    }
  }
  if (offense > bulk * 0.65 && scores.brawler === 0 && scores.ranged === 0) {
    if (spa > atk) scores.ranged += 15
    else scores.brawler += 15
  }

  const ranked = [...TACTICAL_ROLES].sort((a, b) => scores[b] - scores[a])
  const primary = ranked[0]
  const runner = ranked[1]
  const secondary = scores[runner] >= 16 && runner !== primary ? runner : null
  return { primary, secondary }
}

/** Resolve configured { primary, secondary } for `uid`, falling back to suggestion. */
export function rolesForMember(config, uid, member) {
  const saved = config?.rolesByPokemon?.[uid]
  if (saved && TACTICAL_ROLES.includes(saved.primary)) {
    const secondary = TACTICAL_ROLES.includes(saved.secondary) && saved.secondary !== saved.primary ? saved.secondary : null
    return { primary: saved.primary, secondary, autoSuggested: false }
  }
  return { ...suggestRolesFor(member), autoSuggested: true }
}
