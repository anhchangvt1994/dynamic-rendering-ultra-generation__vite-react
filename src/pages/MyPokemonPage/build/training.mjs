// Shared EV training, vitamin, room training, mini-game TP and battle EXP/TP/EV rules.
// Kept in lockstep with supabase/migrations/20261125000400_pokemon_iv_training_and_battle_exp.sql and 20261126000000_pokemon_ev_training.sql.

export const VITAMIN_IDS = ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos']
export const VITAMIN_STAT = { 'hp-up': 0, protein: 1, iron: 2, calcium: 3, zinc: 4, carbos: 5 }

export const VITAMIN_EV = 10
export const EV_TP = { ev: 4, tp: 20 }
export const EV_MAX_STAT = 252
export const EV_MAX_TOTAL = 510

/** EV that can still be added to `stat` (0..5): capped at 252 per stat and 510 in total; never lowers other stats. */
export function evGrantAllowed(evs, stat, amount) {
  if (!Array.isArray(evs) || stat < 0 || stat > 5) return 0
  const cur = Number(evs[stat]) || 0
  const total = evs.reduce((n, v) => n + (Number(v) || 0), 0)
  return Math.max(0, Math.min(Number(amount) || 0, EV_MAX_STAT - cur, EV_MAX_TOTAL - total))
}

export const ROOM_TRAIN = {
  dailyLimit: 3,
  minNeeds: { hunger: 40, clean: 35, fun: 35 },
  cost: { hunger: 22, clean: 18, fun: 12 },
  gain: { ev: 8, tp: 20, exp: 5 },
}

export function roomTrainBlocked(needs, trainedToday = 0) {
  if ((trainedToday ?? 0) >= ROOM_TRAIN.dailyLimit) return 'train_daily_limit'
  if (!needs) return null
  if (needs.hunger < ROOM_TRAIN.minNeeds.hunger) return 'too_hungry'
  if (needs.clean < ROOM_TRAIN.minNeeds.clean) return 'too_dirty'
  if (needs.fun < ROOM_TRAIN.minNeeds.fun) return 'too_tired'
  return null
}

export const MINIGAME_TP = [25, 45, 75]

/** EV each carried Pokémon gets for a battle (mirror of SQL battle_grant_growth). */
export function battleEvFor(kind, { won = true, strength = 0 } = {}) {
  if (!won) return 0
  const S = Math.max(0, Math.min(1, Number(strength) || 0))
  if (kind === 'pokemon') return 2 + Math.round(2 * S)
  if (kind === 'gym' || kind === 'kahuna') return 6
  if (kind === 'elite4') return 10
  if (kind === 'champion') return 15
  return 3
}
export const BATTLE_LOSE_EXP_RATIO = 0.1

/** Mirror of SQL battle_grant_growth(p_user, p_ticket, p_won), scaled to pokemon_level_exp (raw / 250). */
export function battleGrowthFor(kind, avgLevel, { won = true, strength = 0 } = {}) {
  const L = Math.max(1, Math.round(Number(avgLevel) || 1))
  const S = Math.max(0, Math.min(1, Number(strength) || 0))
  let winExp = 5
  let winTp = 30
  if (kind === 'pokemon') {
    winExp = Math.max(3, Math.round((0.0015 + 0.002 * S) * L * L))
    winTp = 15 + Math.round(25 * S)
  } else if (kind === 'npc') {
    winExp = Math.max(5, Math.round(0.0025 * L * L))
    winTp = 30
  } else if (kind === 'gym' || kind === 'kahuna') {
    winExp = Math.max(10, Math.round(0.005 * L * L))
    winTp = 60
  } else if (kind === 'elite4') {
    winExp = Math.max(16, Math.round(0.0085 * L * L))
    winTp = 100
  } else if (kind === 'champion') {
    winExp = Math.max(24, Math.round(0.012 * L * L))
    winTp = 150
  }
  if (won) return { exp: winExp, tp: winTp }
  return { exp: Math.max(1, Math.round(BATTLE_LOSE_EXP_RATIO * winExp)), tp: 0 }
}
