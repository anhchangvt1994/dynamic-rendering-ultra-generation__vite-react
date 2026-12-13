/**
 * Held (battle) items a trainer can own and give to a Pokémon. Every id is an item the battle engine already implements
 * (engine/items.mjs). `type` marks a type-boosting item: it only drops from a leader of that type.
 * The SQL migration seeds its tables from this list and a parity test keeps the two equal.
 */
/** @typedef {{ id: string, tier: 1 | 2 | 3 | 4, type?: string }} HeldItem */
/** @type {[string, 1 | 2 | 3 | 4][]} */
const GENERAL = [
  ['leftovers', 1], ['sitrusberry', 1], ['expertbelt', 1],
  ['lifeorb', 3], ['choiceband', 3], ['choicespecs', 3], ['choicescarf', 3], ['assaultvest', 3], ['eviolite', 3], ['rockyhelmet', 3],
  ['focussash', 4],
]
/** @type {[string, string][]} */
const BY_TYPE = [
  ['charcoal', 'fire'], ['mysticwater', 'water'], ['magnet', 'electric'], ['miracleseed', 'grass'], ['nevermeltice', 'ice'],
  ['blackbelt', 'fighting'], ['poisonbarb', 'poison'], ['softsand', 'ground'], ['sharpbeak', 'flying'], ['twistedspoon', 'psychic'],
  ['silverpowder', 'bug'], ['hardstone', 'rock'], ['spelltag', 'ghost'], ['dragonfang', 'dragon'], ['blackglasses', 'dark'],
  ['metalcoat', 'steel'], ['silkscarf', 'normal'], ['pixieplate', 'fairy'],
]

/** @type {readonly HeldItem[]} */
export const HELD_ITEMS = Object.freeze([
  ...GENERAL.map(([id, tier]) => Object.freeze({ id, tier })),
  ...BY_TYPE.map(([id, type]) => Object.freeze({ id, tier: /** @type {2} */ (2), type })),
])

/** @param {string} id @returns {HeldItem | null} */
export const heldItemOf = (id) => HELD_ITEMS.find((it) => it.id === id) ?? null

/** The boosting item of a leader's type (null when the type has none). */
export const typeItemFor = (type) => BY_TYPE.find(([, t]) => t === type)?.[0] ?? null

export const HELD_TEXT = Object.freeze({
  leftovers: { name: 'Leftovers', hint: 'Hồi 1/16 HP mỗi lượt.' },
  sitrusberry: { name: 'Sitrus Berry', hint: 'Hồi 1/4 HP một lần khi HP xuống dưới một nửa.' },
  expertbelt: { name: 'Expert Belt', hint: 'Tăng sát thương đòn khắc hệ.' },
  lifeorb: { name: 'Life Orb', hint: 'Tăng sát thương nhưng mất một ít HP mỗi lần tấn công.' },
  choiceband: { name: 'Choice Band', hint: 'Tăng mạnh Tấn công vật lý.' },
  choicespecs: { name: 'Choice Specs', hint: 'Tăng mạnh Tấn công đặc biệt.' },
  choicescarf: { name: 'Choice Scarf', hint: 'Tăng mạnh Tốc độ.' },
  assaultvest: { name: 'Assault Vest', hint: 'Tăng Phòng thủ đặc biệt.' },
  eviolite: { name: 'Eviolite', hint: 'Tăng phòng thủ cho Pokémon chưa tiến hóa hết.' },
  rockyhelmet: { name: 'Rocky Helmet', hint: 'Đối thủ đánh trực tiếp sẽ mất HP.' },
  focussash: { name: 'Focus Sash', hint: 'Chịu được một đòn chí mạng khi còn đầy HP.' },
  charcoal: { name: 'Charcoal', hint: 'Tăng sát thương chiêu hệ Lửa.' },
  mysticwater: { name: 'Mystic Water', hint: 'Tăng sát thương chiêu hệ Nước.' },
  magnet: { name: 'Magnet', hint: 'Tăng sát thương chiêu hệ Điện.' },
  miracleseed: { name: 'Miracle Seed', hint: 'Tăng sát thương chiêu hệ Cỏ.' },
  nevermeltice: { name: 'Never-Melt Ice', hint: 'Tăng sát thương chiêu hệ Băng.' },
  blackbelt: { name: 'Black Belt', hint: 'Tăng sát thương chiêu hệ Giác đấu.' },
  poisonbarb: { name: 'Poison Barb', hint: 'Tăng sát thương chiêu hệ Độc.' },
  softsand: { name: 'Soft Sand', hint: 'Tăng sát thương chiêu hệ Đất.' },
  sharpbeak: { name: 'Sharp Beak', hint: 'Tăng sát thương chiêu hệ Bay.' },
  twistedspoon: { name: 'Twisted Spoon', hint: 'Tăng sát thương chiêu hệ Siêu năng.' },
  silverpowder: { name: 'Silver Powder', hint: 'Tăng sát thương chiêu hệ Bọ.' },
  hardstone: { name: 'Hard Stone', hint: 'Tăng sát thương chiêu hệ Đá.' },
  spelltag: { name: 'Spell Tag', hint: 'Tăng sát thương chiêu hệ Ma.' },
  dragonfang: { name: 'Dragon Fang', hint: 'Tăng sát thương chiêu hệ Rồng.' },
  blackglasses: { name: 'Black Glasses', hint: 'Tăng sát thương chiêu hệ Bóng tối.' },
  metalcoat: { name: 'Metal Coat', hint: 'Tăng sát thương chiêu hệ Thép.' },
  silkscarf: { name: 'Silk Scarf', hint: 'Tăng sát thương chiêu hệ Thường.' },
  pixieplate: { name: 'Pixie Plate', hint: 'Tăng sát thương chiêu hệ Tiên.' },
})

/**
 * Chance that a win drops one held item, and the weights of tiers 1..4 for the pick. A leader of a type that has a
 * boosting item drops that item instead half of the time. Rematch rewards scale the chance (see battle_give_held).
 */
export const HELD_REWARDS = Object.freeze({
  gym: { chance: 0.35, tiers: [40, 35, 20, 5] },
  kahuna: { chance: 0.35, tiers: [40, 35, 20, 5] },
  elite4: { chance: 0.6, tiers: [20, 30, 30, 20] },
  champion: { chance: 0.9, tiers: [10, 20, 35, 35] },
  pokemon: { chance: 0.05, tiers: [60, 30, 10, 0] },
  npc: { chance: 0.05, tiers: [60, 30, 10, 0] },
})
