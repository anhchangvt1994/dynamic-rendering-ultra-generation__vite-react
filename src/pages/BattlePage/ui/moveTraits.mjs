const SPREAD = new Set(['allAdjacentFoes', 'allAdjacent'])
const SELF_LIKE = new Set(['self', 'allySide', 'allyTeam', 'adjacentAllyOrSelf', 'all', 'foeSide', 'allies', 'adjacentAlly'])

/** How a move reaches its target, for the move cards: straight shot, area, sure hit. Self and field moves carry no tag. */
export function moveTraits(move) {
  const out = []
  if (!move) return out
  if (SELF_LIKE.has(move.target)) return out
  if (move.spatial === 'line' || move.spatial === 'long') out.push({ id: 'line', label: 'Thẳng', hint: 'Đánh thẳng theo làn: đổi làn là né được' })
  if (move.target === 'allAdjacent') out.push({ id: 'aoe', label: 'Diện rộng', hint: 'Trúng mọi Pokémon trên sân, kể cả đồng đội (trừ người dùng); không né được' })
  else if (move.spatial === 'area' || SPREAD.has(move.target)) out.push({ id: 'aoe', label: 'Diện rộng', hint: 'Trúng mọi đối thủ trên sân; không né được' })
  if (move.acc === true || move.spatial === 'homing') out.push({ id: 'sure', label: 'Chắc trúng', hint: 'Không bao giờ trượt' })
  return out
}
