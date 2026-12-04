export const MAX_TURNS = 200
// stalemate guards: Auto drops a damaging move after this many misses in a row; this many turns without damage ends the battle by remaining HP
export const MISS_STREAK_LIMIT = 2
export const IDLE_LIMIT = 24
export const MAX_LEVEL = 100

// energy (replaces PP)
export const ENERGY_MAX = 100
export const ENERGY_REGEN = 20
// Speed tier against the mean speed of the active foes: how far a Pokémon may walk in a turn and what each cell costs
// (a turn regenerates ENERGY_REGEN, so dodging every turn is not free)
export const MOBILITY = {
  fast: { ratio: 1.5, cells: 2, cost: 10 },
  slow: { ratio: 0.67, cells: 1, cost: 30 },
  mid: { cells: 1, cost: 20 },
}
export const STEP_COST = MOBILITY.mid.cost
export const energyCost = (pp) => Math.min(40, Math.max(5, Math.ceil(100 / Math.max(1, pp))))

// Each side has a 3×3 board; mirror the columns across the net.
export const LANES = 3
export const COLS = 3
// Open one column from the net so each side can advance or retreat.
export const START_COL = 1
export const MELEE_REACH = 2
export const GRID = {
  // moving closer than the "optimal" range helps, moving away hurts; every factor has a floor/ceiling
  line: { accPerCell: 0.95, accFloor: 0.75, dmgPerCell: 0.96, dmgFloor: 0.85, optimal: 3 },
  homing: { dmgPerCell: 0.97, dmgFloor: 0.85, optimal: 3 },
  closeBonus: { dmg: 1.15, acc: 1.1 },
  // the combined distance penalty never goes below these
  totalFloor: { dmg: 0.64, acc: 0.75 },
}

export const SPREAD = 3072 // 0.75

// the AI's answer to straight shots: it sidesteps only some of the time, and never more than this many turns in a row
export const AI_DODGE_RATE = 0.15
export const AI_MAX_DODGE_STREAK = 2

// Sidestepping a straight shot (line/long): allowed 1 turn in a row (2nd+ consecutive sidestep cannot dodge);
// on a valid sidestep, accuracy drops to 70% and any hit that still grazes deals a random 0..25% of full damage.
export const DODGE_STREAK_LIMIT = 1
export const DODGE_GRAZE_ACC = 0.7
export const DODGE_GRAZE_MAX_PCT = 25
