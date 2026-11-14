export const MAX_TURNS = 200
export const MAX_LEVEL = 100

// energy (replaces PP)
export const ENERGY_MAX = 100
export const ENERGY_REGEN = 20
// every step on the grid costs this much energy, so dodging every turn is not free (a turn regenerates ENERGY_REGEN)
export const STEP_COST = 20
export const energyCost = (pp) => Math.min(40, Math.max(5, Math.ceil(100 / Math.max(1, pp))))

// grid: 3 lanes × 5 columns per side (research §11)
export const LANES = 3
export const COLS = 5
export const MELEE_REACH = 2
export const GRID = {
  // moving closer than the "optimal" range helps, moving away hurts; every factor has a floor/ceiling
  line: { accPerCell: 0.95, accFloor: 0.75, dmgPerCell: 0.96, dmgFloor: 0.85, optimal: 3 },
  homing: { dmgPerCell: 0.97, dmgFloor: 0.85, optimal: 3 },
  area: { dmgPerCell: 0.95, dmgFloor: 0.75 },
  closeBonus: { dmg: 1.15, acc: 1.1 },
  // the combined distance penalty never goes below these
  totalFloor: { dmg: 0.64, acc: 0.75 },
}

export const SPREAD = 3072 // 0.75
