import { runHook } from './hooks.mjs'
import { chain, mod4096 } from './math.mjs'
import { chance } from './rng.mjs'

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

/**
 * Hit chance in percent after weather, accuracy/evasion stages and the grid's accuracy factor (4096-based).
 * `true` means the move never misses.
 */
export function hitChance(move, user, target, spatialAcc, state) {
  let acc = move.acc
  const weather = state.field.weather
  if (move.id === 'thunder' || move.id === 'hurricane') {
    if (weather === 'rain') return true
    if (weather === 'sun') acc = 50
  }
  if (move.id === 'blizzard' && weather === 'snow') return true
  if (acc === true || user.volatile.lockOn === target.uid || target.volatile.telekinesis > 0) return true
  const stage = clamp(user.boosts.acc - (target.volatile.identified ? Math.min(0, target.boosts.eva) : target.boosts.eva), -6, 6)
  if (stage > 0) acc = Math.trunc((acc * (3 + stage)) / 3)
  else if (stage < 0) acc = Math.trunc((acc * 3) / (3 - stage))
  if (spatialAcc !== 4096) acc = mod4096(acc, spatialAcc)
  const mods = []
  runHook(state, 'modifyAccuracy', { user, target, move, mods }, [[user, 'user'], [target, 'target']])
  if (mods.length) acc = mod4096(acc, chain(mods))
  return acc
}

export const rollHit = (rng, p) => (p === true ? true : chance(rng, p, 100))

const CRIT_DENOM = [24, 8, 2, 1]
/** Crit stage 0..3 (Gen 9: 1/24, 1/8, 1/2, always). */
export function critStage(move, user, state) {
  const extra = state ? runHook(state, 'modifyCritStage', { user, stage: 0 }, [[user, 'user']]).stage : 0
  const ratio = clamp((move.crit ?? 1) + (user.volatile.focusEnergy ? 2 : 0) + extra, 1, 4)
  return ratio - 1
}
export const rollCrit = (rng, stage) => chance(rng, 1, CRIT_DENOM[clamp(stage, 0, 3)])
