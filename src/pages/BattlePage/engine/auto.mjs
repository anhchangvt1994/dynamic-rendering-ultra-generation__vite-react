import { MOVES } from '../data/battle-data.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { rolesForMember } from '../auto/roles.mjs'
import { planReplacementPlacement } from '../auto/formation.mjs'
import { typeEffectiveness } from './damage.mjs'
import { moveEffectiveness } from './conditions.mjs'
import { canInflict } from './effects.mjs'
import { DODGE_STREAK_LIMIT } from './constants.mjs'
import { cellAfterPath, distance, normalizePath, spatialFactors } from './grid.mjs'
import { incoming, previewMove } from './preview.mjs'
import { activeOf, findCombatant } from './state.mjs'
import { isSelfTarget, legalCommands } from './turn.mjs'

const cellKey = (c, path) => {
  const p = cellAfterPath(c.pos, normalizePath(path))
  return `${c.side}:${p.lane}:${p.col}`
}
const hpPct = (c) => (c?.maxHp ? (100 * c.hp) / c.maxHp : 0)
const hasAnyStatus = (c) => Object.keys(c?.statuses ?? {}).length > 0

const REDIRECT_IDS = new Set(['follow-me', 'rage-powder'])
const SCREEN_IDS = new Set(['reflect', 'light-screen', 'aurora-veil', 'tailwind', 'safeguard', 'mist'])
const TEAM_HEAL_IDS = new Set(['jungle-healing', 'lunar-blessing', 'life-dew', 'floral-healing', 'heal-pulse'])
const CURE_TEAM_IDS = new Set(['heal-bell', 'aromatherapy'])
const ALLY_BUFF_IDS = new Set(['helping-hand', 'aromatic-mist', 'coaching', 'howl'])
const HAZARD_IDS = new Set(['stealth-rock', 'spikes', 'toxic-spikes', 'sticky-web'])

function isHealSelf(m) {
  if (!m) return false
  if (m.heal) return true
  if (['moonlight', 'morning-sun', 'synthesis', 'shore-up', 'wish', 'rest', 'swallow'].includes(m.id)) return true
  return m.official?.category === 'heal' && m.target === 'self'
}

function isSetupMove(m) {
  if (!m || m.cls !== 'status' || isHealSelf(m) || SCREEN_IDS.has(m.id)) return false
  if (m.target !== 'self' && m.target !== 'allies') return false
  return Object.values(m.effect?.boosts ?? {}).some((v) => v > 0)
}

function roleWeight(role, target) {
  if (role.primary === target) return 1
  if (role.secondary === target) return 0.45
  return 0
}

function statusMoveScore(state, c, move, target, allies, foes, role, safeHere) {
  const id = move.id
  const wTank = roleWeight(role, 'tank')
  const wSup = roleWeight(role, 'support')
  const wBrawl = roleWeight(role, 'brawler')
  const wDis = roleWeight(role, 'disruptor')
  const myPct = hpPct(c)
  const partner = allies[0] ?? null

  if (REDIRECT_IDS.has(id)) {
    if (!partner) return -50
    const partnerFragile = hpPct(partner) < 65 || ['brawler', 'ranged'].includes(role.partnerRole)
    return (partnerFragile ? 95 : 55) * (0.4 + wTank + wSup * 0.6)
  }
  if (move.effect?.volatile === 'protect') {
    if ((c.volatile?.stall ?? 0) > 0) return -80 // never spam protect consecutively
    if (!safeHere && myPct > 15) return 85 + wTank * 35
    if (myPct < 35 && hasAnyStatus(c)) return 40
    return -30
  }
  if (SCREEN_IDS.has(id)) {
    const scr = state.field?.screens?.[c.side] ?? {}
    if (id === 'reflect' && scr.reflect > 0) return -80
    if (id === 'light-screen' && scr.lightscreen > 0) return -80
    if (id === 'aurora-veil' && (scr.auroraveil > 0 || !['snow', 'hail'].includes(state.field?.weather))) return -80
    if (id === 'tailwind' && (state.field?.tailwind?.[c.side] ?? 0) > 0) return -80
    if (id === 'safeguard' && scr.safeguard > 0) return -80
    if (id === 'mist' && scr.mist > 0) return -80
    return (partner ? 92 : 68) * (0.45 + wSup * 0.9 + wTank * 0.6)
  }
  if (TEAM_HEAL_IDS.has(id)) {
    const hurtAlly = partner && hpPct(partner) < 75
    const hurtSelf = myPct < 70
    if (!hurtAlly && !hurtSelf) return -40
    const need = ((100 - myPct) + (partner ? 100 - hpPct(partner) : 0)) * 0.9
    return need * (0.5 + wSup + wTank * 0.5)
  }
  if (CURE_TEAM_IDS.has(id)) {
    const sick = [c, ...allies].filter(hasAnyStatus).length
    return sick ? (75 + sick * 25) * (0.5 + wSup) : -60
  }
  if (ALLY_BUFF_IDS.has(id)) {
    if (!partner) return -100 // never waste turn in 1v1 or alone
    if (id === 'helping-hand' && state.acted?.includes(partner.uid)) return -80
    return 78 * (0.3 + wSup + wTank * 0.3)
  }
  if (isHealSelf(move)) {
    if (myPct >= 75) return -60
    const urgency = myPct < 40 ? 115 : myPct < 60 ? 78 : 25
    return urgency * (0.6 + wTank * 0.6 + wSup * 0.4 + wDis * 0.3)
  }
  if (isSetupMove(move)) {
    const mainBoost = Math.max(c.boosts?.atk ?? 0, c.boosts?.spa ?? 0, c.boosts?.spe ?? 0)
    if (mainBoost >= 2 || myPct < 45 || !safeHere) return -25
    const behindCover = partner && c.pos.lane === partner.pos.lane && c.pos.col > partner.pos.col
    const lowFoe = foes.some((f) => hpPct(f) <= 30)
    if (lowFoe) return 15
    return (72 + (behindCover ? 26 : 0)) * (0.45 + wBrawl * 0.9 + wDis * 0.4 + (role.primary === 'ranged' ? 0.4 : 0))
  }
  if (HAZARD_IDS.has(id)) {
    const h = state.field?.hazards?.[1 - c.side] ?? {}
    const key = id.replace(/-/g, '')
    if (key === 'stealthrock' && h.stealthrock) return -80
    if (key === 'spikes' && (h.spikes ?? 0) >= 3) return -80
    if (key === 'toxicspikes' && (h.toxicspikes ?? 0) >= 2) return -80
    if (key === 'stickyweb' && h.stickyweb) return -80
    return 65 * (0.4 + wDis * 0.8 + wTank * 0.5)
  }
  // Status/Debuff on target foe
  if (target) {
    let v = 0
    if (
      move.effect?.status &&
      !hasAnyStatus(target) &&
      hpPct(target) > 25 &&
      canInflict(state, target, move.effect.status) &&
      (id !== 'thunder-wave' || moveEffectiveness(state, move, target) > 0)
    ) {
      v += (move.effect.status === 'brn' && (target.stats?.atk ?? 0) >= (target.stats?.spa ?? 0) ? 88 : 74)
    }
    if (move.effect?.volatile === 'confusion' && !target.volatile?.confusion) v += 52
    if (move.effect?.boosts) {
      const drops = Object.entries(move.effect.boosts).reduce((s, [k, n]) => s + (n < 0 && (target.boosts?.[k] ?? 0) > -3 ? -n : 0), 0)
      v += drops * 24
    }
    if (v > 0) {
      const boostCommitted = (c.boosts?.atk ?? 0) >= 1 || (c.boosts?.spa ?? 0) >= 1
      const mult = (0.45 + wDis * 0.95 + wSup * 0.35 + wTank * 0.25) * (boostCommitted && role.primary === 'brawler' ? 0.35 : 1)
      return v * mult
    }
  }
  return -10
}

function positionScore(state, c, moved, path, allies, foes, role, canHitNow, cfg) {
  const partner = allies[0] ?? null
  const partnerRole = partner ? rolesForMember(cfg, partner.uid, partner).primary : null
  const effRole = role.primary === 'support' && !partner ? (role.secondary ?? 'disruptor') : role.primary
  const col = moved.pos.col
  const lane = moved.pos.lane
  let score = 0

  if (effRole === 'tank' || (effRole === 'support' && partner && !['tank', 'support'].includes(partnerRole))) {
    score += col === 0 ? 32 : col === 1 ? 10 : -15
    if (partner?.pos && lane === partner.pos.lane && col < partner.pos.col) score += 26 // shield behind ally
  } else if (effRole === 'brawler') {
    if (partner?.pos && ['tank', 'support'].includes(partnerRole) && !canHitNow) {
      if (lane === partner.pos.lane && col > partner.pos.col) score += 24
    }
    score += col === 1 ? 12 : col === 0 ? 4 : -8
  } else if (effRole === 'ranged') {
    score += col === 2 ? 34 : col === 1 ? 6 : -28
    if (partner?.pos && lane !== partner.pos.lane) score += 10
  } else if (effRole === 'disruptor') {
    score += col === 1 ? 14 : col === 2 ? 6 : -6
  }

  // Bonus for dodging straight shots when faster and under streak limit
  const sideways = normalizePath(path).some((d) => d === 'left' || d === 'right')
  if (sideways && (state.streak?.[c.uid] ?? 0) < DODGE_STREAK_LIMIT) {
    const shooterThreat = foes.some((f) => (f.stats?.spe ?? 0) < (c.stats?.spe ?? 0) && f.pos?.lane === c.pos.lane)
    if (shooterThreat) score += effRole === 'ranged' ? 18 : 10
  }
  return score
}

function bestRoleSwitch(state, c, activeSlot, legal, allies, foes, cfg, takenReserves, lastSwitched, claimedCells = new Set()) {
  if (lastSwitched[activeSlot] === state.turn) return null
  const avail = (legal.switches ?? []).filter((u) => !takenReserves.includes(u))
  if (!avail.length) return null

  // Compute current mon's matchup & danger
  const curBestDmg = Math.max(0, ...legal.uses.map((u) => {
    const m = MOVES[u.move]
    if (!m || m.cls === 'status' || !u.target) return 0
    const t = findCombatant(state, u.target)
    return t && moveEffectiveness(state, m, t) > 0 ? 1 : 0
  }))
  const worstIncomingType = Math.max(1, ...foes.flatMap((f) => (f.types ?? []).map((t) => typeEffectiveness(t, c.types ?? []))))
  const badBoosts = Object.values(c.boosts ?? {}).some((n) => n <= -3)
  const stranded = curBestDmg === 0
  const threatened = (worstIncomingType >= 2 && hpPct(c) < 55) || badBoosts
  if (!stranded && !threatened) return null

  const partner = allies[0] ?? null
  const partnerRole = partner ? rolesForMember(cfg, partner.uid, partner).primary : null
  let best = null, bestScore = -Infinity
  for (const uid of avail) {
    const r = findCombatant(state, uid)
    if (!r) continue
    const rRole = rolesForMember(cfg, uid, r).primary
    let s = (r.hp / r.maxHp) * 20
    if (partnerRole) {
      const pFront = ['tank', 'support'].includes(partnerRole)
      const rFront = ['tank', 'support'].includes(rRole)
      if (pFront !== rFront) s += 25
    }
    for (const f of foes) {
      const off = Math.max(0, ...(r.moves ?? []).map((m) => MOVES[m.id]).filter((mv) => mv && !mv.unsupported && mv.cls !== 'status').map((mv) => typeEffectiveness(mv.type, f.types ?? [])))
      const def = Math.max(1, ...(f.types ?? []).map((t) => typeEffectiveness(t, r.types ?? [])))
      s += off * 25 - def * 15
    }
    if (s > bestScore) { bestScore = s; best = uid }
  }
  if (!best) return null
  const takenPos = [...claimedCells].map((k) => {
    const [, lane, col] = k.split(':')
    return { lane: Number(lane), col: Number(col) }
  })
  const pos = planReplacementPlacement(state, best, activeSlot, cfg, takenPos)
  return { uid: best, pos }
}

/**
 * Pure deterministic Role-Driven Tactical Auto Battle evaluator for side 0.
 * Never mutates `state`, never touches `state.rng`, and always returns legal commands.
 */
export function decideAutoCommands(state, config = defaultAutoConfig(), ctx = {}) {
  const cfg = config ?? defaultAutoConfig()
  const team = state.sides[0]?.team ?? []
  const activeIds = state.sides[0]?.active ?? []
  const foes = activeOf(state, 1).filter((f) => !f.fainted)
  const lastSwitched = ctx?.lastSwitched ?? {}

  const active = activeOf(state, 0)
    .filter((c) => !c.fainted)
    .map((c) => ({ c, slot: team.findIndex((m) => m.uid === c.uid) + 1, activeSlot: activeIds.indexOf(c.uid) }))
    .sort((a, b) => ((b.c.stats?.spe ?? 0) - (a.c.stats?.spe ?? 0)) || (a.slot - b.slot))

  const claimedCells = new Set()
  const takenReserves = []
  const commands = []
  const trace = []

  for (const { c, activeSlot } of active) {
    const legal = legalCommands(state, c.uid)
    const allies = activeOf(state, 0).filter((a) => a.uid !== c.uid && !a.fainted)
    const role = rolesForMember(cfg, c.uid, c)
    if (allies[0]) role.partnerRole = rolesForMember(cfg, allies[0].uid, allies[0]).primary
    const effRole = role.primary === 'support' && !allies.length ? (role.secondary ?? 'disruptor') : role.primary
    const activeRole = effRole === role.primary ? role : { ...role, primary: effRole, secondary: role.primary }

    const blockedCells = new Set(claimedCells)
    for (const other of active) if (other.c.uid !== c.uid) blockedCells.add(cellKey(other.c, 'stay'))

    if (legal.fixed && legal.uses.length > 0) {
      const use = legal.uses[0]
      let bestMove = 'stay', bestScore = -Infinity
      for (const path of [[], ...legal.paths]) {
        const dest = cellKey(c, path)
        if (blockedCells.has(dest)) continue
        const inc = incoming(state, c.uid, path)
        const take = inc.worst?.max ?? 0
        const s = (take < c.hp ? 1000 : 0) - take - path.length * 0.5
        if (s > bestScore) { bestScore = s; bestMove = path.length === 0 ? 'stay' : path.length === 1 ? path[0] : path }
      }
      claimedCells.add(cellKey(c, bestMove))
      commands.push({ uid: c.uid, move: bestMove, use })
      trace.push({ uid: c.uid, role: effRole, mode: 'fixed' })
      continue
    }

    // Check tactical switch if stranded or badly threatened
    const sw = bestRoleSwitch(state, c, activeSlot, legal, allies, foes, cfg, takenReserves, lastSwitched, claimedCells)
    if (sw && !blockedCells.has(`${c.side}:${sw.pos.lane}:${sw.pos.col}`)) {
      takenReserves.push(sw.uid)
      claimedCells.add(`${c.side}:${sw.pos.lane}:${sw.pos.col}`)
      commands.push({ uid: c.uid, move: 'stay', switch: sw.uid, switchPos: sw.pos })
      trace.push({ uid: c.uid, role: effRole, mode: 'switch', switch: sw.uid })
      continue
    }

    const paths = [[], ...legal.paths]
    let bestCmd = null
    let bestScore = -Infinity

    for (const path of paths) {
      const dest = cellKey(c, path)
      if (blockedCells.has(dest)) continue
      const moved = { ...c, pos: cellAfterPath(c.pos, path) }
      const inc = incoming(state, c.uid, path)
      const takeMax = inc.worst?.max ?? 0
      const safeHere = takeMax < c.hp * 0.55
      const stepUses = path.length ? legal.stepUsesFor(path) : legal.uses
      const canHitNow = stepUses.some((u) => {
        const m = MOVES[u.move]
        if (!m || m.cls === 'status' || !u.target) return false
        const t = findCombatant(state, u.target)
        if (!t || moveEffectiveness(state, m, t) === 0) return false
        return !spatialFactors(m, moved, t, { aim: t.pos, from: c.pos }).outOfReach
      })
      const posScore = positionScore(state, c, moved, path, allies, foes, activeRole, canHitNow, cfg)

      for (const use of stepUses) {
        const move = MOVES[use.move] ?? { id: use.move, cls: 'physical', power: 50, spatial: 'homing', target: 'normal' }
        const target = use.target ? findCombatant(state, use.target) : null
        let moveScore = 0
        if (move.cls === 'status') {
          moveScore = statusMoveScore(state, c, move, target, allies, foes, activeRole, safeHere)
        } else if (target) {
          const pv = previewMove(state, c.uid, use, path)
          const avg = pv.expected ? (pv.expected.min + pv.expected.max) * 0.5 : 0
          if (pv.outOfReach) {
            if (move.spatial === 'melee' && moveEffectiveness(state, move, target) > 0) {
              const progress = distance(c, target) - distance(moved, target)
              moveScore = progress * (effRole === 'brawler' ? 42 : 24)
            } else {
              moveScore = -40
            }
          } else if (avg > 0) {
            const pctHp = Math.min(1.5, avg / Math.max(1, target.hp))
            const koBonus = (pv.expected?.min ?? 0) >= target.hp ? 110 : avg >= target.hp ? 75 : 0
            const itemBonus = move.id === 'knock-off' && target.item && !target.itemUsed ? 22 * (1 + roleWeight(activeRole, 'disruptor')) : 0
            const offMult = 0.75 + roleWeight(activeRole, 'brawler') * 0.45 + roleWeight(activeRole, 'ranged') * 0.35 + roleWeight(activeRole, 'disruptor') * 0.15
            const committedBonus = effRole === 'brawler' && Math.max(c.boosts?.atk ?? 0, c.boosts?.spa ?? 0) >= 1 ? 30 : 0
            moveScore = pctHp * 95 * offMult + koBonus + itemBonus + committedBonus - (use.move === 'struggle' ? 60 : 0)
            if (koBonus && (move.energyCost ?? 0) <= 8) moveScore += 8 // save energy on clean low-cost finisher
          } else {
            moveScore = -90 // immune / zero-damage attack
          }
        }

        const riskMult = effRole === 'tank' ? 0.25 : effRole === 'ranged' ? 0.65 : 0.45
        const riskPenalty = (takeMax / Math.max(1, c.maxHp)) * 90 * riskMult + (takeMax >= c.hp && move.effect?.volatile !== 'protect' ? 50 : 0)
        const total = moveScore + posScore - riskPenalty - path.length * 1.5
        if (total > bestScore) {
          bestScore = total
          const moveDir = path.length === 0 ? 'stay' : path.length === 1 ? path[0] : path
          bestCmd = { uid: c.uid, move: moveDir, use }
        }
      }
    }

    const chosen = bestCmd ?? { uid: c.uid, move: 'stay', ...(legal.uses[0] ? { use: legal.uses[0] } : {}) }
    claimedCells.add(cellKey(c, chosen.move))
    commands.push(chosen)
    trace.push({ uid: c.uid, role: effRole, mode: 'role', move: chosen.use?.move ?? null })
  }

  return { commands, trace }
}

/** Choose replacement Pokémon + role-optimal entry coordinates for every fainted slot on side 0 without duplicates. */
export function decideAutoReplacement(state, pendingSlots, config = defaultAutoConfig()) {
  const cfg = config ?? defaultAutoConfig()
  const foes = activeOf(state, 1).filter((f) => !f.fainted)
  const taken = []
  const takenPositions = []
  const picks = []

  const livingActive = activeOf(state, 0).filter((c) => !c.fainted)

  for (const p of pendingSlots ?? []) {
    const reserves = state.sides[0].team.filter(
      (c) => !c.fainted && !state.sides[0].active.includes(c.uid) && !taken.includes(c.uid)
    )
    if (!reserves.length) break

    const partners = [...livingActive, ...taken.map((u) => findCombatant(state, u)).filter(Boolean)]
    const partnerHasFront = partners.some((a) => ['tank', 'support'].includes(rolesForMember(cfg, a.uid, a).primary))

    let best = null, bestScore = -Infinity
    for (const r of reserves) {
      const rRole = rolesForMember(cfg, r.uid, r).primary
      const rFront = ['tank', 'support'].includes(rRole)
      let s = (r.hp / r.maxHp) * 20
      if (partners.length) s += partnerHasFront !== rFront ? 45 : 0
      for (const f of foes) {
        const off = Math.max(0, ...(r.moves ?? []).map((m) => MOVES[m.id]).filter((mv) => mv && !mv.unsupported && mv.cls !== 'status').map((mv) => typeEffectiveness(mv.type, f.types ?? [])))
        const def = Math.max(1, ...(f.types ?? []).map((t) => typeEffectiveness(t, r.types ?? [])))
        s += off * 20 - def * 10
      }
      if (s > bestScore) { bestScore = s; best = r }
    }
    if (!best) break
    taken.push(best.uid)
    const pos = planReplacementPlacement(state, best.uid, p.slot, cfg, takenPositions)
    takenPositions.push(pos)
    picks.push({ uid: best.uid, pos })
  }
  return picks
}
