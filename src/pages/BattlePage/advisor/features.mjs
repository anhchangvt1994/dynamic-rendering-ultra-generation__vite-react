import { MOVES } from '../data/battle-data.mjs'
import { baseDamage, typeEffectiveness } from '../engine/damage.mjs'
import { suggestRolesFor } from '../auto/roles.mjs'
import { heldItemOf } from '../heldItems.mjs'

/**
 * Readable features of a team against an opposing roster, the input of the win-rate formula (advisor/model.json).
 * Positive values favour the team, negative the opponent. Everything is an expected value: no randomness, no clock.
 */
export const FEATURES = ['turnsRatio', 'speedEdge', 'typeEdge', 'levelGap', 'sizeEdge', 'healSupport', 'itemPower', 'roleBalance']

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const moveOf = (m) => (m && MOVES[m.id ?? m]) || (typeof m === 'object' ? m : null)
const isAttack = (m) => Boolean(m) && m.cls !== 'status' && Number(m.power) > 0
const attacksOf = (c) => (c.moves ?? []).map(moveOf).filter(isAttack)
const POWER_ITEMS = new Set(['lifeorb', 'choiceband', 'choicespecs', 'expertbelt'])
const boostsDamage = (item) => POWER_ITEMS.has(item) || Boolean(heldItemOf(item)?.type)
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

/** Expected share of the defender's HP one use of `m` removes (no crit, average roll, accuracy, spread penalty, items). */
export function hitFraction(a, d, m) {
  const physical = m.cls === 'physical'
  let atk = physical ? a.stats.atk : a.stats.spa
  let def = physical ? d.stats.def : d.stats.spd
  if (a.item === 'choiceband' && physical) atk *= 1.5
  if (a.item === 'choicespecs' && !physical) atk *= 1.5
  if (d.item === 'assaultvest' && !physical) def *= 1.5
  if (d.item === 'eviolite' && d.canEvolve) def *= 1.5
  const eff = typeEffectiveness(m.type, d.types)
  if (eff === 0) return { frac: 0, superEffective: false }
  let dmg = baseDamage(a.level, m.power, atk, def) * 0.925
  if (a.types.includes(m.type)) dmg *= 1.5
  dmg *= eff
  if (a.item === 'lifeorb') dmg *= 1.3
  else if (a.item === 'expertbelt' && eff > 1) dmg *= 1.2
  else if (heldItemOf(a.item)?.type === m.type) dmg *= 1.2
  if (/allAdjacent/.test(m.target ?? '')) dmg *= 0.75
  const accuracy = m.acc === true || m.acc == null ? 1 : m.acc / 100
  return { frac: Math.min(1, (dmg * accuracy) / Math.max(1, d.maxHp ?? d.stats.hp)), superEffective: eff > 1 }
}

/** The attack of `a` that hurts `d` most. */
function bestHit(a, d) {
  let best = { frac: 0, superEffective: false }
  for (const m of attacksOf(a)) {
    const hit = hitFraction(a, d, m)
    if (hit.frac > best.frac) best = hit
  }
  return best
}

const speedOf = (c) => c.stats.spe * (c.item === 'choicescarf' ? 1.5 : 1)
const topTwoSum = (xs) => [...xs].sort((a, b) => b - a).slice(0, 2).reduce((s, x) => s + x, 0)

export function matchupFeatures(team, foes, ctx = {}) {
  const mine = team ?? []
  const theirs = foes ?? []
  const dealt = mine.map((a) => theirs.map((d) => bestHit(a, d)))
  const taken = theirs.map((d) => mine.map((a) => bestHit(d, a)))
  // two fighters at a time focus one target: how many turns each side needs to clear the other's whole roster
  const clearUs = theirs.reduce((t, _, j) => t + 1 / Math.max(topTwoSum(mine.map((_, i) => dealt[i][j].frac)), 0.03), 0)
  const clearThem = mine.reduce((t, _, i) => t + 1 / Math.max(topTwoSum(theirs.map((_, j) => taken[j][i].frac)), 0.03), 0)
  const turnsRatio = clamp(Math.log(Math.max(clearThem, 1e-6) / Math.max(clearUs, 1e-6)), -3, 3)

  const pairs = mine.length * theirs.length
  let speed = 0
  let type = 0
  for (let i = 0; i < mine.length; i++)
    for (let j = 0; j < theirs.length; j++) {
      speed += Math.sign(speedOf(mine[i]) - speedOf(theirs[j]))
      type += Number(dealt[i][j].superEffective) - Number(taken[j][i].superEffective)
    }

  const healers = mine.filter((c) => (c.moves ?? []).some((m) => moveOf(m)?.heal)).length
  const roles = new Set(mine.map((c) => ctx.roles?.[c.uid] ?? suggestRolesFor({ species: c.species, stats: c.stats, moves: c.moves }).primary))
  return [
    turnsRatio,
    pairs ? speed / pairs : 0,
    pairs ? type / pairs : 0,
    (mean(mine.map((c) => c.level)) - mean(theirs.map((c) => c.level))) / 10,
    clamp(mine.length - theirs.length, -3, 3),
    Math.min(2, healers) / 2,
    mine.length ? mine.filter((c) => boostsDamage(c.item)).length / mine.length : 0,
    mine.length ? roles.size / Math.min(5, mine.length) : 0,
  ]
}

/** How much each Pokémon contributes against these foes (damage dealt, weighted a little by bulk); sums to 1. */
export function memberContribution(team, foes) {
  const mine = team ?? []
  const bulk = mine.map((c) => (c.stats.hp * (c.stats.def + c.stats.spd)) / 2)
  const avgBulk = mean(bulk) || 1
  const raw = mine.map((a, i) => {
    const offense = (foes ?? []).reduce((s, d) => s + bestHit(a, d).frac, 0)
    return Math.max(0.01, offense * (0.5 + (0.5 * bulk[i]) / avgBulk))
  })
  const total = raw.reduce((a, b) => a + b, 0) || 1
  return mine.map((c, i) => ({ uid: c.uid, share: raw[i] / total }))
}

/** A team is worth rating when it has members and every member can attack. */
export const isComplete = (team) => (team ?? []).length > 0 && team.every((c) => attacksOf(c).length > 0)
