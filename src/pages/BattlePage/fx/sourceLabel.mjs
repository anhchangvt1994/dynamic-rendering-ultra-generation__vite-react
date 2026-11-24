import { MOVES } from '../data/battle-data.mjs'

const TITLE = (id) => String(id).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const ICON = { move: '', ability: '✦ ', item: '🎒 ', terrain: '🌿 ', weather: '🌦 ', side: '🛡 ', status: '', volatile: '', field: '🌐 ' }
const TERRAIN = { grassy: 'Grassy Terrain', electric: 'Electric Terrain', misty: 'Misty Terrain', psychic: 'Psychic Terrain' }
const WEATHER = { sand: 'Bão cát', hail: 'Mưa đá', snow: 'Tuyết', sun: 'Nắng gắt', rain: 'Mưa' }
const STATUS = { brn: 'Bỏng', par: 'Tê liệt', psn: 'Độc', tox: 'Độc nặng', slp: 'Ngủ', frz: 'Đóng băng' }
const VOLATILE = { trap: 'Bị trói', leechseed: 'Leech Seed', curse: 'Curse', nightmare: 'Nightmare', ingrain: 'Ingrain', aquaring: 'Aqua Ring', confusion: 'Rối loạn', flinch: 'Choáng', substitute: 'Substitute' }
const ITEM = { leftovers: 'Leftovers', blacksludge: 'Black Sludge', sitrusberry: 'Sitrus Berry', oranberry: 'Oran Berry', shellbell: 'Shell Bell', rockyhelmet: 'Rocky Helmet', lifeorb: 'Life Orb' }

/** "🌿 Grassy Terrain", "Swords Dance", "🎒 Leftovers"… for an event's `source` ({kind, id}). */
export function sourceLabel(source) {
  if (!source?.kind) return ''
  const { kind, id } = source
  const name =
    kind === 'move' ? MOVES[id]?.name ?? TITLE(id)
    : kind === 'terrain' ? TERRAIN[id] ?? TITLE(id)
    : kind === 'weather' ? WEATHER[id] ?? TITLE(id)
    : kind === 'status' ? STATUS[id] ?? TITLE(id)
    : kind === 'volatile' ? VOLATILE[id] ?? TITLE(id)
    : kind === 'item' ? ITEM[id] ?? TITLE(id)
    : TITLE(id)
  return `${ICON[kind] ?? ''}${name}`
}
