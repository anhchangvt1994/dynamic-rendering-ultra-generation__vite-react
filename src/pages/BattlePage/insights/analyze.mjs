import { MOVES, SPECIES } from '../data/battle-data.mjs'
import { TYPE_CHART } from '../data/typechart.mjs'
import { typeEffectiveness } from '../engine/damage.mjs'
import { rolesForMember } from '../auto/roles.mjs'

/**
 * A qualitative read of a team: which types it hits well, which types hit it, whether the roles make sense.
 * Pure and deterministic. It is NOT a win prediction and never produces a percentage.
 */
export const TYPES = Object.keys(TYPE_CHART)

// Thresholds in one place (see docs/superpowers/plans/2026-12-14-team-insights.md, Rulings).
export const EXPOSED_AT = 2 // defence score at or above: several members are hurt by this type
export const SOLID_AT = -2 // at or below: the team shrugs this type off
export const THIN_RATIO = 0.6 // HP*(Def+SpD) under this share of the team mean
export const THIN_MIN_TEAM = 3
export const UNCOVERED_PROBLEM_AT = 4
export const COVERAGE_GOOD_MAX_UNCOVERED = 2

const FRONT = new Set(['tank', 'support'])
const CARRY = new Set(['brawler', 'ranged', 'disruptor'])
const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe']

const moveOf = (m) => (m && typeof m === 'object' ? (MOVES[m.id] ?? m) : MOVES[m]) ?? null
const isAttack = (m) => Boolean(m) && m.cls !== 'status' && Number(m.power) > 0 && TYPES.includes(m.type)

/** The member's types: given ones, else the species' (unknown species: none, so every type is neutral). */
export const typesOf = (m) => m.types ?? SPECIES[m.species]?.types ?? []

/** { hp, atk, def, spa, spd, spe } from an array, an object or the species base stats. */
export function statsOf(m) {
  const base = SPECIES[m.species]?.base ?? []
  const given = m.stats
  return Object.fromEntries(STAT_KEYS.map((key, i) => {
    const v = Array.isArray(given) ? given[i] : given?.[key]
    return [key, Number.isFinite(v) ? v : (Number.isFinite(base[i]) ? base[i] : 0)]
  }))
}

const weaknessPoints = (eff) => (eff >= 4 ? 2 : eff > 1 ? 1 : eff === 0 ? -2 : eff < 1 ? -1 : 0)

export function analyze(members, config = null) {
  const team = (members ?? []).filter(Boolean)
  const size = team.length
  const empty = {
    size, offence: {}, defence: {}, roles: { byUid: {}, hasFront: false, hasCarry: false },
    thin: [], items: {}, uncovered: [], exposed: [], solid: [], findings: [],
  }
  if (!size) return { ...empty, findings: [{ id: 'empty', level: 'watch', params: {} }] }

  const info = team.map((m) => ({
    uid: m.uid,
    types: typesOf(m),
    stats: statsOf(m),
    attacks: (m.moves ?? []).map(moveOf).filter(isAttack),
  }))

  const offence = {}
  for (const t of TYPES) {
    let best = 0
    for (const member of info) for (const move of member.attacks) best = Math.max(best, typeEffectiveness(move.type, [t]))
    offence[t] = best > 1 ? 'strong' : best < 1 ? 'weak' : 'neutral'
  }

  const defence = {}
  for (const attackType of TYPES) {
    const score = info.reduce((sum, member) => sum + weaknessPoints(typeEffectiveness(attackType, member.types)), 0)
    defence[attackType] = { score, level: score >= EXPOSED_AT ? 'exposed' : score <= SOLID_AT ? 'solid' : 'ok' }
  }

  const byUid = {}
  team.forEach((m, i) => {
    const { primary, secondary } = rolesForMember(config, m.uid, { species: m.species, stats: info[i].stats, moves: m.moves ?? [] })
    byUid[m.uid] = { primary, secondary }
  })
  const primaries = Object.values(byUid).map((r) => r.primary)
  const roles = { byUid, hasFront: primaries.some((r) => FRONT.has(r)), hasCarry: primaries.some((r) => CARRY.has(r)) }

  const bulk = info.map((member) => member.stats.hp * (member.stats.def + member.stats.spd))
  const meanBulk = bulk.reduce((a, b) => a + b, 0) / size
  const thin = size >= THIN_MIN_TEAM ? info.filter((_, i) => bulk[i] < THIN_RATIO * meanBulk).map((member) => member.uid) : []

  const uncovered = TYPES.filter((t) => offence[t] === 'weak')
  const exposed = TYPES.filter((t) => defence[t].level === 'exposed')
  const solid = TYPES.filter((t) => defence[t].level === 'solid')
  const noAttacks = info.every((member) => member.attacks.length === 0)

  const findings = []
  if (noAttacks) findings.push({ id: 'noAttacks', level: 'problem', params: {} })
  if (exposed.length) findings.push({ id: 'exposed', level: 'problem', params: { types: exposed } })
  if (!noAttacks && uncovered.length) findings.push({ id: 'uncovered', level: uncovered.length >= UNCOVERED_PROBLEM_AT ? 'problem' : 'watch', params: { types: uncovered } })
  if (!roles.hasFront) findings.push({ id: 'noFront', level: 'watch', params: {} })
  if (!roles.hasCarry) findings.push({ id: 'noCarry', level: 'watch', params: {} })
  if (thin.length) findings.push({ id: 'thin', level: 'watch', params: { uids: thin } })
  if (!noAttacks && uncovered.length <= COVERAGE_GOOD_MAX_UNCOVERED) findings.push({ id: 'coverageGood', level: 'good', params: {} })
  if (solid.length) findings.push({ id: 'solidAgainst', level: 'good', params: { types: solid } })

  return { size, offence, defence, roles, thin, items: Object.fromEntries(team.map((m) => [m.uid, m.item ?? null])), uncovered, exposed, solid, findings }
}
