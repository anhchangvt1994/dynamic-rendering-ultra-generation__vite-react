// Shared IV training, vitamin, room training, mini-game TP and battle EXP/TP rules.
// Kept in lockstep with supabase/migrations/20261125000400_pokemon_iv_training_and_battle_exp.sql.

export const VITAMIN_IDS = ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos']
export const VITAMIN_STAT = { 'hp-up': 0, protein: 1, iron: 2, calcium: 3, zinc: 4, carbos: 5 }

export const vitaminGain = (currentIv) => {
  const v = Number(currentIv)
  if (!Number.isFinite(v) || v >= 31) return 0
  return v < 20 ? 2 : 1
}

export const ivTpCost = (currentIv) => {
  const v = Number(currentIv)
  if (!Number.isFinite(v) || v >= 31) return null
  if (v < 20) return 100
  if (v <= 25) return 200
  return 350
}

export const ROOM_TRAIN = {
  dailyLimit: 3,
  minNeeds: { hunger: 40, clean: 35, fun: 35 },
  cost: { hunger: 22, clean: 18, fun: 12 },
  gain: { tp: 40, exp: 5 },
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
