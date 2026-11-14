import { TYPE_CHART } from '../data/typechart.mjs'
import { chain, mod4096 } from './math.mjs'

export const baseDamage = (level, power, atk, def) =>
  Math.floor(Math.floor(Math.floor(Math.floor((2 * level) / 5) + 2) * power * atk / def) / 50) + 2

/** Product of the type chart over every defending type: 0, .25, .5, 1, 2 or 4. */
export const typeEffectiveness = (moveType, defTypes) =>
  defTypes.reduce((m, t) => m * (TYPE_CHART[moveType]?.[t] ?? 1), 1)

/**
 * Showdown's modifyDamage order: spread → weather → crit → random → STAB → type → burn → other → min 1.
 * `stab`, `weather` and the `other` entries are numerators over 4096; `rand` is 0..15.
 */
export function computeDamage({ level, power, atk, def, rand, crit, stab, effectiveness, burn, spread, weather, other }) {
  if (effectiveness === 0) return 0
  let d = baseDamage(level, power, atk, def)
  if (spread) d = mod4096(d, 3072)
  if (weather !== 4096) d = mod4096(d, weather)
  if (crit) d = Math.floor(d * 1.5)
  d = Math.floor(Math.floor(d * (100 - rand)) / 100)
  if (stab !== 4096) d = mod4096(d, stab)
  let e = effectiveness
  while (e >= 2) {
    d *= 2
    e /= 2
  }
  while (e < 1 && e > 0) {
    d = Math.floor(d / 2)
    e *= 2
  }
  if (burn) d = mod4096(d, 2048)
  if (other?.length) d = mod4096(d, chain(other))
  return Math.max(1, d)
}
