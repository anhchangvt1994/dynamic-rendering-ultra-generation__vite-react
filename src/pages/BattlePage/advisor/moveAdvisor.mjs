import { MOVES } from '../data/battle-data.mjs'
import { buildEncounter } from '../encounter.mjs'
import { ROLE_META, rolesForMember } from '../auto/roles.mjs'
import { isHealSelf, isProtectMove, isSetupMove, REDIRECT_IDS, SCREEN_IDS, TEAM_HEAL_IDS } from '../engine/auto.mjs'
import { spatialFactors } from '../engine/grid.mjs'
import { AVOID_MOVES } from '../engine/npcTeams.mjs'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { usableMoves } from '../engine/teamAdapter.mjs'
import { hitFraction } from './features.mjs'
import { learnBackReason } from './moveApply.mjs'
import { winChanceJobs } from './winChance.mjs'

/** Opponent line-ups looked at when choosing moves, paired battles per moveset, and the seed domain of that comparison. */
export const MOVE_ADVICE = Object.freeze({ rosters: 6, draws: 16, domain: 'moveset-v1' })

// Rules of thumb, not measured rates: they only order moves for the shortlist; the simulation judges the result.
const STEP_IN = 0.6 // a melee move from a column that cannot reach: Auto has to spend energy walking first
const SLOW = 0.5 // charge and recharge moves act every other turn
// AVOID_MOVES are never suggested. The ones below still work when the player already carries them (they lock the user in, land
// later, or can miss their moment); the rest need a condition Auto does not set up, so they only fill a slot nothing else can.
const CARRIED = new Set(['outrage', 'raging-fury', 'thrash', 'petal-dance', 'uproar', 'future-sight', 'doom-desire', 'sucker-punch', 'thunderclap'])
const CARRIED_FACTOR = 0.6
// the engine's own special rules beyond that list: half of max HP per use, or a failure unless the user was hit first
const COSTLY = new Set(['raging-fury', 'steel-beam', 'mind-blown', 'shell-trap', 'metal-burst', 'comeuppance', 'bide', 'endeavor'])
const avoided = (id) => AVOID_MOVES.has(id) || COSTLY.has(id)
const KEEP = 0.12 // a move already carried counts for this much more of its own damage: near ties change nothing, a weak move still goes
const UNKNOWN_POWER = 60 // damage that depends on the battle (Gyro Ball, Low Kick…)
const NO_STATUS_ITEMS = new Set(['choiceband', 'choicespecs', 'choicescarf', 'assaultvest'])

const isAttack = (m) => m.cls !== 'status' && !m.ohko
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

const average = (row) => mean(row.hits.map((h) => h.frac))

/** The four saved slots of a combatant, null for an empty one. */
export const moveSlots = (c) => {
  const ids = c.build?.moves?.length ? c.build.moves : (c.moves ?? []).map((m) => m.id)
  return Array.from({ length: 4 }, (_, i) => ids[i] ?? null)
}

const withMoves = (c, slots) => ({ ...structuredClone(c), moves: usableMoves(slots), build: { ...structuredClone(c.build ?? {}), moves: slots } })

/** Every opponent of a few line-ups this Gym can send (no Gym: one line-up of each), with the column its role stands in. */
function sampleFoes(team, gymId) {
  const from = (id, draws) => winChanceJobs({ gymId: id, team, draws, domain: 'moveset-shortlist', comparison: true })
  return (gymId ? from(gymId, MOVE_ADVICE.rosters) : GYMS.flatMap((g) => from(g.id, 1))).flatMap((job) => {
    const built = buildEncounter(job)
    if (built.blocked) throw Error(built.blocked)
    return built.sides[1].team.map((c) => ({ c, col: ROLE_META[built.enemyRoles?.[c.uid]?.primary]?.col ?? 1 }))
  })
}

/** Expected share of the foe's HP one use takes, from the column of `role`. */
function damage(c, foe, m, role) {
  if (m.fixed != null) {
    const immune = hitFraction(c, foe.c, { ...m, power: 1 }).frac === 0
    return { frac: immune ? 0 : Math.min(1, (m.fixed === 'level' ? c.level : Number(m.fixed) || 0) / foe.c.maxHp), superEffective: false }
  }
  const hit = hitFraction(c, foe.c, m.power > 0 ? m : { ...m, power: UNKNOWN_POWER })
  let frac = hit.frac
  if (m.multihit) frac *= m.multihit[0] === m.multihit[1] ? m.multihit[0] : 3
  const at = (col) => ({ pos: { lane: 1, col } })
  const space = spatialFactors(m, at(ROLE_META[role]?.col ?? 1), at(foe.col), {})
  frac *= space.outOfReach ? STEP_IN : (space.acc * space.dmg) / 4096 ** 2
  if (m.flags.includes('charge') || m.flags.includes('recharge')) frac *= SLOW
  if (CARRIED.has(m.id)) frac *= CARRIED_FACTOR
  if (Object.values(m.effect?.selfBoosts ?? {}).some((v) => v < 0)) frac *= 0.85
  if (m.recoil) frac *= 0.92
  if (m.drain) frac *= 1.1
  return { frac: Math.min(1, frac), superEffective: hit.superEffective }
}

/** How well a status move suits a role: 0 = not worth a slot. Mirrors what Auto rewards for that role (engine/auto.mjs). */
function statusValue(m, role, c, allies) {
  const by = (table) => (table[role] ?? 0) * (m.acc === true ? 1 : m.acc / 100)
  if (REDIRECT_IDS.has(m.id)) return allies ? by({ tank: 2.5, support: 2 }) : 0
  if (SCREEN_IDS.has(m.id)) return m.id === 'aurora-veil' ? 0 : by({ support: 3, tank: 1.5 })
  if (TEAM_HEAL_IDS.has(m.id)) return by({ support: 2.8, tank: 1.5 })
  if (isHealSelf(m)) return m.id === 'swallow' ? 0 : by({ tank: 3, support: 2.2, disruptor: 1.2 }) * (m.id === 'rest' ? 0.6 : 1)
  if (isProtectMove(m)) return m.effect?.volatile === 'endure' ? 0 : by({ tank: 2, support: 1.2 })
  if (isSetupMove(m)) {
    const main = c.stats.atk >= c.stats.spa ? 'atk' : 'spa'
    const boosts = m.effect?.boosts ?? {}
    return by({ brawler: 1, ranged: 0.8, disruptor: 0.6 }) * (Math.max(0, boosts[main] ?? 0) * 1.4 + Math.max(0, boosts.spe ?? 0) * 0.5)
  }
  if (m.effect?.status) return by({ disruptor: 3, support: 1.4, tank: 1.2 })
  if (m.effect?.volatile === 'confusion') return by({ disruptor: 2 })
  return 0
}
const STATUS_WORTH = 1.4

/**
 * Up to `count` attacks that together hurt the weighted foes most. Later picks count for what they add; a type not carried yet
 * also gets a little for the battles where the best move is resisted or out of energy, a second move of the same type does not.
 */
function pickAttacks(rows, count, weights) {
  const chosen = []
  const best = weights.map(() => 0)
  const left = [...rows]
  while (chosen.length < count && left.length) {
    const types = new Set(chosen.map((r) => r.m.type))
    const gain = (r) => r.hits.reduce((s, h, i) => s + weights[i] * (Math.max(0, h.frac - best[i]) + (types.has(r.m.type) ? 0 : (0.15 + r.keep) * h.frac)), 0)
    left.sort((a, b) => gain(b) - gain(a) || (a.id < b.id ? -1 : 1))
    const next = left.shift()
    if (gain(next) <= 0) break
    chosen.push(next)
    next.hits.forEach((h, i) => { best[i] = Math.max(best[i], h.frac) })
  }
  return { chosen, best }
}

/** Kept moves stay where they are; new ones take the freed slots in order. */
function arrange(before, ids) {
  const slots = before.map((id) => (ids.includes(id) ? id : null))
  for (const id of ids) if (!slots.includes(id)) slots[slots.indexOf(null)] = id
  return slots
}

function chooseFor({ c, rows, foes, weights, role, kind, allies }) {
  const before = moveSlots(c)
  const open = [...new Set([...before.filter((id) => MOVES[id]), ...rows.filter((r) => !r.reason).map((r) => r.move)])]
    .map((id) => MOVES[id]).filter((m) => m && !m.unsupported && (before.includes(m.id) || !avoided(m.id)))
  const judge = (m) => ({ id: m.id, m, keep: before.includes(m.id) ? KEEP : 0, hits: foes.map((f) => damage(c, f, m, role)) })
  const attacks = open.filter((m) => isAttack(m) && (!avoided(m.id) || CARRIED.has(m.id))).map(judge)
  let status = null
  if (kind === 'role' && !NO_STATUS_ITEMS.has(c.item)) {
    const ranked = open.filter((m) => m.cls === 'status')
      .map((m) => ({ m, v: statusValue(m, role, c, allies) * (before.includes(m.id) ? 1.03 : 1) }))
      .sort((a, b) => b.v - a.v || (a.m.id < b.m.id ? -1 : 1))
    if (ranked[0]?.v >= STATUS_WORTH) status = ranked[0].m
  }
  const { chosen, best } = pickAttacks(attacks, status ? 3 : 4, weights)
  const ids = [...chosen.map((r) => r.id), ...(status ? [status.id] : [])]
  // slots left over: attacks (carried first), then the status moves carried, then moves that need a condition; never empty
  const power = (r) => average(r) + (before.includes(r.id) ? 1 : 0)
  const spare = [
    ...[...attacks].sort((a, b) => power(b) - power(a) || (a.id < b.id ? -1 : 1)).map((r) => r.id),
    ...before.filter((id) => MOVES[id] && !avoided(id)),
    ...before,
  ]
  for (const id of spare) if (id && ids.length < 4 && !ids.includes(id)) ids.push(id)
  const lockedRows = rows.filter((r) => r.reason && MOVES[r.move] && isAttack(MOVES[r.move]) && !avoided(r.move) && !MOVES[r.move].unsupported)
    .map((r) => ({ r, gain: judge(MOVES[r.move]).hits.reduce((s, h, i) => s + weights[i] * Math.max(0, h.frac - best[i]), 0) / foes.length }))
    .sort((a, b) => b.gain - a.gain || (a.r.move < b.r.move ? -1 : 1))
  return {
    after: arrange(before, ids), before, best, attacks, status: status?.id ?? null,
    locked: lockedRows[0]?.gain > 0.05 ? { move: lockedRows[0].r.move, reason: lockedRows[0].r.reason } : null,
  }
}

/**
 * Up to two alternative movesets for the whole team against one Gym: `attack` (four attacks) and `role` (one status move that
 * suits the role). `options`: Map(uid -> picker rows { move, reason }), reason null = can be set now. `roles`: saved roles.
 * Heuristic order only: no win rate is implied. A variant equal to the current moves, or to the other variant, is left out.
 * When nothing is better the current set comes back alone, without changes, for the locked moves it names.
 * `gymId` null = general advice for the one Pokémon in `team`, wherever it fights.
 */
export function proposeMovesets({ team, gymId, options, roles = null }) {
  const foes = sampleFoes(team, gymId)
  const saved = { rolesByPokemon: roles ?? {} }
  const seen = new Set([JSON.stringify(team.map(moveSlots))])
  const variants = []
  for (const kind of ['attack', 'role']) {
    const covered = foes.map(() => 0)
    const members = team.map((c) => {
      const weights = covered.map((x) => 1 / (0.35 + x))
      const ask = (role, as = kind) => chooseFor({ c, rows: options.get(c.uid) ?? [], foes, weights, role, kind: as, allies: !gymId || team.length > 1 })
      const roleWith = (slots) => rolesForMember(saved, c.uid, { ...c, moves: usableMoves(slots) }).primary
      const roleBefore = rolesForMember(saved, c.uid, c).primary
      // without a saved role the new moves can change where it stands: choose again from there until both agree
      let role = roleBefore
      let picked = ask(role)
      for (let tries = 0; tries < 3 && roleWith(picked.after) !== role; tries++) { role = roleWith(picked.after); picked = ask(role) }
      // they never agree: a status move picked for a role it will not have is no use, attacks are
      if (roleWith(picked.after) !== role) picked = ask(role, 'attack')
      picked.best.forEach((x, i) => { covered[i] = Math.max(covered[i], x) })
      const roleAfter = roleWith(picked.after)
      const changes = picked.after.flatMap((to, slot) => (to === picked.before[slot] ? [] : [{
        slot, from: picked.before[slot], to, why: reasonFor(picked, to, c, roleAfter), lost: learnBackReason(options.get(c.uid), picked.before[slot]),
      }]))
      return { uid: c.uid, before: picked.before, after: picked.after, changes, locked: picked.locked, roleBefore, roleAfter }
    })
    const id = JSON.stringify(members.map((m) => m.after))
    const nothingYet = kind === 'role' && !variants.length
    if (seen.has(id) && !nothingYet) continue
    seen.add(id)
    variants.push({ kind, members, team: team.map((c, i) => withMoves(c, members[i].after)) })
  }
  return variants
}

function reasonFor(picked, id, c, role) {
  if (id === picked.status) return { status: true, role }
  const row = picked.attacks.find((r) => r.id === id)
  if (!row) return {}
  const had = picked.before.filter((x) => MOVES[x] && isAttack(MOVES[x]) && MOVES[x].type === row.m.type)
  const same = picked.attacks.filter((r) => had.includes(r.id))
  return {
    newType: !had.length,
    stronger: had.length > 0 && same.length === had.length && same.every((r) => average(r) < average(row)),
    superEffective: Math.round(100 * mean(row.hits.map((h) => Number(h.superEffective)))),
    stab: c.types.includes(row.m.type),
    reach: ROLE_META[role]?.col === 2 && row.m.spatial !== 'melee',
  }
}

/** Exact one-sided sign test at 0.025 over the draws whose result changed: 'better' | 'worse' | 'unclear'. */
export function pairedVerdict(base, next) {
  if (base.length !== next.length) throw Error('Paired outcomes must have the same length')
  let gain = 0
  let loss = 0
  base.forEach((x, i) => {
    if (x !== 0 && next[i] === 0) gain++
    else if (x === 0 && next[i] !== 0) loss++
  })
  const n = gain + loss
  const most = Math.max(gain, loss)
  let choose = 1 // C(n, k), from k = n down to `most`
  let tail = 0
  for (let k = n; k >= most; k--) { tail += choose; choose = (choose * k) / (n - k + 1) }
  const clear = n > 0 && gain !== loss && tail / 2 ** n <= 0.025
  return { gain, loss, verdict: clear ? (gain > loss ? 'better' : 'worse') : 'unclear' }
}
