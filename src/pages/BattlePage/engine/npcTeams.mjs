import { MOVES, SPECIES } from '../data/battle-data.mjs'
import { learnsetFor } from '../data/canonicalLearnsets.mjs'
import { createRng, nextFloat, nextInt, shuffle } from './rng.mjs'
import { computeStats, usableMoves } from './teamAdapter.mjs'
import { makeCombatant } from './state.mjs'

const bst = (id) => SPECIES[id].base.reduce((a, b) => a + b, 0)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

/** Non-legendary species of the given types whose strength suits the level. */
export function speciesPool({ types = [], level, exclude = [], prefer = [] }) {
  const target = 250 + level * 3.5
  const skip = new Set(exclude)
  const pool = Object.keys(SPECIES)
    .map(Number)
    .filter((id) => !SPECIES[id].legendary && !skip.has(id) && (!types.length || SPECIES[id].types.some((t) => types.includes(t))) && Math.abs(bst(id) - target) <= 110)
  const wanted = new Set(prefer)
  return wanted.size ? [...wanted].filter((id) => pool.includes(id)).concat(pool.filter((id) => !wanted.has(id))) : pool
}

// moves whose real effect depends on conditions the engine data does not carry
/** Moves whose printed power misleads: first turn only, faints the user, locks it in, or needs a condition. */
export const AVOID_MOVES = new Set(['dream-eater', 'fake-out', 'first-impression', 'last-resort', 'focus-punch', 'belch', 'steel-roller', 'poltergeist', 'snore', 'spit-up', 'upper-hand', 'synchronoise', 'sucker-punch', 'thunderclap', 'counter', 'mirror-coat', 'explosion', 'self-destruct', 'misty-explosion', 'memento', 'final-gambit', 'rollout', 'ice-ball', 'fling', 'natural-gift', 'future-sight', 'doom-desire', 'uproar', 'outrage', 'thrash', 'petal-dance'])
let damaging = null
const byType = () => {
  if (damaging) return damaging
  damaging = {}
  for (const m of Object.values(MOVES)) {
    if (m.unsupported || AVOID_MOVES.has(m.id) || m.cls === 'status' || !m.power || m.ohko || m.fixed != null || m.flags.includes('charge') || m.flags.includes('recharge')) continue
    if (m.acc !== true && m.acc < 75) continue
    ;(damaging[m.type] ??= []).push(m)
  }
  for (const list of Object.values(damaging)) list.sort((a, b) => b.power - a.power || (a.id < b.id ? -1 : 1))
  return damaging
}

const SETUP_BY_CLS = {
  physical: ['swords-dance', 'bulk-up', 'dragon-dance', 'work-up', 'hone-claws'],
  special: ['nasty-plot', 'calm-mind', 'quiver-dance', 'work-up'],
}
const ROLE_UTILITY = {
  tank: ['protect', 'recover', 'roost', 'slack-off', 'reflect', 'light-screen', 'follow-me', 'will-o-wisp', 'toxic'],
  support: ['reflect', 'light-screen', 'helping-hand', 'life-dew', 'heal-pulse', 'tailwind', 'thunder-wave', 'protect', 'recover'],
  disruptor: ['will-o-wisp', 'thunder-wave', 'toxic', 'stealth-rock', 'protect', 'taunt', 'nasty-plot'],
  brawler: ['swords-dance', 'dragon-dance', 'bulk-up', 'nasty-plot', 'protect'],
  ranged: ['nasty-plot', 'calm-mind', 'quiver-dance', 'protect', 'thunder-wave'],
}

/** Up to four canonical supported moves: STAB attacks, legal coverage, and role utility/setup. */
export function pickMoves(types, level, stats, rng, species = null, role = null) {
  const cap = 40 + level * 1.1
  const cls = stats.atk >= stats.spa ? 'physical' : 'special'
  const canonical = species ? learnsetFor(species).filter((id) => MOVES[id] && !MOVES[id].unsupported && !AVOID_MOVES.has(id)) : null
  const canSet = canonical?.length ? new Set(canonical) : null

  const poolFor = (type, exclude) => {
    const raw = (byType()[type] ?? []).filter((m) => !exclude.has(m.id) && (!canSet || canSet.has(m.id)))
    return raw
  }
  const best = (type, exclude, preferClass = true) => {
    const pool = poolFor(type, exclude)
    const fit = pool.filter((m) => m.power <= cap)
    const list = fit.length ? fit : pool.slice(-1)
    return (preferClass && list.find((m) => m.cls === cls)) || list[0] || null
  }
  const chosen = []
  const ids = new Set()
  const add = (m) => m && !ids.has(m.id) && chosen.length < 4 && (ids.add(m.id), chosen.push(m))
  for (const t of types) add(best(t, ids))
  if (chosen.length < 2) add(best(types[0], ids, false))

  // Coverage move from canonical learnset (or 6 random types when unconstrained)
  if (canSet) {
    const covTypes = [...new Set(canonical.map((id) => MOVES[id]).filter((m) => m && !types.includes(m.type) && m.cls !== 'status' && m.power >= 55 && (m.acc === true || m.acc >= 85)).map((m) => m.type))]
    for (let tries = 0; tries < covTypes.length && chosen.length < 3; tries++) {
      const m = best(covTypes[nextInt(rng, covTypes.length)], ids)
      if (m) add(m)
    }
  } else {
    const others = Object.keys(byType()).filter((t) => !types.includes(t))
    for (let tries = 0; tries < 6 && chosen.length < 3; tries++) {
      const m = best(others[nextInt(rng, others.length)], ids)
      if (m && m.acc !== true && m.acc >= 90 && m.power >= 60) add(m)
      else if (m && m.acc === true) add(m)
    }
  }

  // Add role-appropriate utility/setup move from canonical learnset when a role is supplied, else canonical setup boost
  if (role && level >= 20 && chosen.length < 4) {
    for (const uid of (ROLE_UTILITY[role] ?? [...SETUP_BY_CLS[cls], 'protect'])) {
      const m = MOVES[uid]
      if (m && !m.unsupported && (!canSet || canSet.has(uid)) && add(m)) break
    }
  } else if (level >= 25 && chosen.length < 4) {
    for (const uid of SETUP_BY_CLS[cls]) {
      const m = MOVES[uid]
      if (m && !m.unsupported && (!canSet || canSet.has(uid)) && add(m)) break
    }
  }
  for (const t of types) chosen.length < 4 && add(best(t, ids, false))
  if (canSet) {
    for (const id of canonical) {
      if (chosen.length >= 4) break
      const m = MOVES[id]
      if (m && m.cls !== 'status' && m.power > 0) add(m)
    }
  }
  if (!chosen.some((m) => m.cls !== 'status' && m.power > 0)) {
    const fallback = (canonical ?? []).map((id) => MOVES[id]).find((m) => m && !m.unsupported && m.cls !== 'status' && m.power > 0)
    if (fallback) chosen[0] = fallback
    else add(best('normal', ids, false))
  }
  return chosen.map((m) => m.id)
}

const ITEM_POOL = ['leftovers', 'lifeorb', null, 'expertbelt', 'sitrusberry', 'focussash']

/** `count` distinct Pokémon around the player's level, fixed by `seed`. */
export function generateNpcTeam({ seed, species, playerLevel, count, side, prefix, iv = null, item = true, roles = [], canonical = true }) {
  const rng = createRng(seed ^ 0x9e3779b9)
  return shuffle(rng, species)
    .slice(0, count)
    .map((id, i) => {
      const sp = SPECIES[id]
      const level = clamp(playerLevel + nextInt(rng, 7) - 3, 5, 100)
      const ivs = iv ?? 20 + nextInt(rng, 12)
      const [hp, atk, def, spa, spd, spe] = computeStats(sp.base, level, { iv: ivs, ev: 0 })
      const stats = { hp, atk, def, spa, spd, spe }
      return makeCombatant({
        uid: `${prefix}${i + 1}`,
        side,
        species: id,
        level,
        types: sp.types,
        stats,
        moves: usableMoves(pickMoves(sp.types, level, stats, rng, canonical ? id : null, roles[i] ?? null)),
        ability: sp.abilities.length ? sp.abilities[nextInt(rng, sp.abilities.length)] : null,
        item: item ? ITEM_POOL[Math.floor(nextFloat(rng) * ITEM_POOL.length)] : null,
      })
    })
}
