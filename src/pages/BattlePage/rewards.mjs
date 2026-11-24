// What a won battle pays out. The server rolls it (supabase/migrations/20261125000100_battle_rewards.sql,
// battle_reward_rules() is this REWARDS as JSON: sqlParity.test.mjs keeps them equal); this file names it for the UI.
import { GYMS } from '../MapPage/data/gyms.mjs'
import { REGIONS } from '../MapPage/data/regions.mjs'

/**
 * items: [min, max] items, each one's tier drawn with `tiers` (weights of tiers 1..4).
 * shards: a chance of [min, max] amber shards of one species of the leader's type.
 * Wild Pokémon scale with strength S (0..1, from rarity and power level): 2..2+round(5S) items,
 * tiers from `weak` to `strong`, and one shard of that species with a chance from 90% (S=0) to 70% (S=1).
 */
export const REWARDS = {
  npc: { items: [1, 3], tiers: [70, 25, 5, 0] },
  gym: { items: [2, 8], tiers: [50, 30, 15, 5], shards: { chance: 0.5, count: [1, 5] } },
  kahuna: { items: [2, 8], tiers: [50, 30, 15, 5], shards: { chance: 0.5, count: [1, 5] } },
  elite4: { items: [6, 14], tiers: [20, 30, 30, 20], shards: { chance: 0.5, count: [1, 5] } },
  champion: { items: [10, 20], tiers: [10, 20, 35, 35], shards: { chance: 0.5, count: [1, 5] } },
  pokemon: { items: [2, 7], weak: [75, 20, 5, 0], strong: [30, 30, 25, 15], shard: [0.9, 0.7] },
}

/** The gyms as the server knows them (battle_gyms() is this list as JSON). */
export const SERVER_GYMS = GYMS.map((g) => ({ id: g.id, region: g.region, kind: g.kind, type: g.type, badge: g.badge }))

const regionName = (id) => REGIONS.find((r) => r.id === id)?.name ?? id
const BADGE_COUNTS = { challenger: 1, badges_8: 8, badges_24: 24, badges_all: GYMS.filter((g) => g.kind === 'gym' || g.kind === 'kahuna').length }

/** A title's words. Ids: challenger, badges_8, badges_24, badges_all, legend, <region>_gyms, <region>_elite4, <region>_champion. */
export function titleOf(id) {
  if (id === 'challenger') return { label: 'Kẻ thách đấu', hint: 'Giành huy hiệu đầu tiên' }
  if (id === 'badges_8') return { label: 'Nhà sưu tầm huy hiệu', hint: 'Giành 8 huy hiệu' }
  if (id === 'badges_24') return { label: 'Bậc thầy huy hiệu', hint: 'Giành 24 huy hiệu' }
  if (id === 'badges_all') return { label: 'Huy hiệu khắp thế giới', hint: `Giành đủ ${BADGE_COUNTS.badges_all} huy hiệu` }
  if (id === 'legend') return { label: 'Huyền thoại', hint: 'Đánh bại Nhà vô địch của cả 9 vùng' }
  const m = /^([a-z]+)_(gyms|elite4|champion)$/.exec(id ?? '')
  if (!m) return { label: id ?? '', hint: '' }
  const r = regionName(m[1])
  if (m[2] === 'gyms') return { label: `Chinh phục ${r}`, hint: `Giành mọi huy hiệu vùng ${r}` }
  if (m[2] === 'elite4') return { label: `Vượt ải Tứ Thiên Vương ${r}`, hint: `Đánh bại cả Tứ Thiên Vương vùng ${r}` }
  return { label: `Nhà vô địch ${r}`, hint: `Đánh bại Nhà vô địch vùng ${r}` }
}

/** Every title there is, in the order the case shows them. */
export const TITLES = ['challenger', 'badges_8', 'badges_24', 'badges_all', ...REGIONS.flatMap((r) => [`${r.id}_gyms`, `${r.id}_elite4`, `${r.id}_champion`]), 'legend']

/** A gym's badge words (kahunas give a Z-crystal stamp). */
export const badgeLabel = (g) => (g.badge ? `Huy hiệu ${g.badge}` : g.kind === 'champion' ? `Dấu ấn Nhà vô địch ${g.leader}` : `Dấu ấn Tứ Thiên Vương ${g.leader}`)

/** Per region: badges won / gyms, Elite Four beaten / 4, champion beaten. `beaten` = gym ids beaten, `badges` = gym ids with a badge. */
export function regionProgress(beaten, badges) {
  return REGIONS.map((r) => {
    const gyms = GYMS.filter((g) => g.region === r.id)
    const leaders = gyms.filter((g) => g.kind === 'gym' || g.kind === 'kahuna')
    const elite = gyms.filter((g) => g.kind === 'elite4')
    const champ = gyms.filter((g) => g.kind === 'champion')
    return {
      id: r.id,
      name: r.name,
      leaders: leaders.map((g) => ({ ...g, won: badges.has(g.id) })),
      elite: elite.map((g) => ({ ...g, won: beaten.has(g.id) })),
      champion: champ.map((g) => ({ ...g, won: beaten.has(g.id) })),
    }
  })
}
