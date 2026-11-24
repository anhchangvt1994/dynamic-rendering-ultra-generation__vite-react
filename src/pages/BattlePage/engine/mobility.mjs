import { MOBILITY } from './constants.mjs'
import { effectiveSpeed } from './order.mjs'
import { activeOf, allActive } from './state.mjs'

const CHEAPER = { 30: 20, 20: 10, 10: 10 }

function computeTier(state, c) {
  const foes = activeOf(state, 1 - c.side).filter((f) => !f.fainted)
  if (!foes.length) return 'mid'
  const mean = foes.reduce((n, f) => n + effectiveSpeed(state, f), 0) / foes.length
  if (!mean) return 'fast'
  const ratio = effectiveSpeed(state, c) / mean
  if (ratio >= MOBILITY.fast.ratio) return 'fast'
  if (ratio <= MOBILITY.slow.ratio) return 'slow'
  return 'mid'
}

/** 'fast' | 'mid' | 'slow': fixed for the turn once freezeTiers ran (Trick Room never flips it). */
export const speedTier = (state, c) => state.tiers?.[c.uid] ?? computeTier(state, c)

/** Fix every active Pokémon's tier for this turn, so speed changed mid-turn only counts from the next one. */
export function freezeTiers(state) {
  state.tiers = {}
  for (const c of allActive(state)) state.tiers[c.uid] = computeTier(state, c)
}

const floats = (c) => c.types.includes('flying') || c.ability === 'levitate'

/** Energy for one cell. */
export function stepCost(state, c) {
  const base = MOBILITY[speedTier(state, c)].cost
  return floats(c) ? CHEAPER[base] : base
}

export const maxCells = (state, c) => MOBILITY[speedTier(state, c)].cells

export const pathCost = (state, c, path) => path.length * stepCost(state, c)
