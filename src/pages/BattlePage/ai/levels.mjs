import { AI_DODGE_RATE, AI_MAX_DODGE_STREAK } from '../engine/constants.mjs'

const BASE = { evals: 150, budgetMs: 300, deadlineMs: 1200, samples: 2, dodgeRate: AI_DODGE_RATE, maxDodgeStreak: AI_MAX_DODGE_STREAK, strong: false, breadth: 1 }
// rollout: one more turn of habitual play after the reply before judging; blend: 40% of the average reply, 60% the worst one
const GYM = { ...BASE, evals: 400, budgetMs: 600, deadlineMs: 1600, samples: 2, strong: true, breadth: 2, rollout: 1, blend: 0.4 }
const TOP = { ...BASE, evals: 700, budgetMs: 900, deadlineMs: 2000, samples: 2, dodgeRate: AI_DODGE_RATE * 0.6, strong: true, breadth: 3, rollout: 1, blend: 0.4 }

/** How hard an opponent thinks: wild Pokémon and trainers as before, leaders harder, the league hardest. */
export const aiLevel = (kind) => ({ gym: GYM, kahuna: GYM, elite4: TOP, champion: TOP })[kind] ?? BASE

const SPEED_BUDGET = { 1: 1, 2: 0.6, 4: 0.35 }
const MIN_BUDGET_MS = 100
/**
 * The same opponent at a faster playback speed: the animation shrinks with the speed but the search does not, so at x4
 * the wait between turns would dominate. Think for less time (never below 100 ms); the deadline keeps its margin above it.
 */
export const scaleLevel = (level, speed = 1) => {
  const k = SPEED_BUDGET[speed] ?? 1
  if (k === 1) return level
  const budgetMs = Math.max(MIN_BUDGET_MS, Math.round(level.budgetMs * k))
  return { ...level, budgetMs, deadlineMs: Math.min(level.deadlineMs, Math.max(budgetMs * 2, 600)) }
}
