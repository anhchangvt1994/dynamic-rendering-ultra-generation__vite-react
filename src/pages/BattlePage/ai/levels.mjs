import { AI_DODGE_RATE, AI_MAX_DODGE_STREAK } from '../engine/constants.mjs'

const BASE = { evals: 150, budgetMs: 300, deadlineMs: 1200, samples: 2, dodgeRate: AI_DODGE_RATE, maxDodgeStreak: AI_MAX_DODGE_STREAK, strong: false, breadth: 1 }
const GYM = { ...BASE, evals: 400, budgetMs: 600, deadlineMs: 1600, samples: 3, strong: true, breadth: 2 }
const TOP = { ...BASE, evals: 700, budgetMs: 900, deadlineMs: 2000, samples: 3, dodgeRate: AI_DODGE_RATE * 0.6, strong: true, breadth: 3 }

/** How hard an opponent thinks: wild Pokémon and trainers as before, leaders harder, the league hardest. */
export const aiLevel = (kind) => ({ gym: GYM, kahuna: GYM, elite4: TOP, champion: TOP })[kind] ?? BASE
