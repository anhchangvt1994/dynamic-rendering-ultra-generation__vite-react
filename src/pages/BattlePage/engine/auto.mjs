import { MOVES } from '../data/battle-data.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { rolesForMember } from '../auto/roles.mjs'
import { planReplacementPlacement } from '../auto/formation.mjs'
import { typeEffectiveness } from './damage.mjs'
import { moveEffectiveness } from './conditions.mjs'
import { DODGE_STREAK_LIMIT, MELEE_REACH } from './constants.mjs'
import { canInflict } from './effects.mjs'
import { cellAfterPath, distance, normalizePath, spatialFactors } from './grid.mjs'
import { pathCost } from './mobility.mjs'
import { guardFor } from './bodyguard.mjs'
import { getMove, movePriority } from './move.mjs'
import { actsBefore } from './order.mjs'
import { incoming, previewMove } from './preview.mjs'
import { activeOf, findCombatant } from './state.mjs'
import { isSelfTarget, legalCommands, stepMut } from './turn.mjs'
import { commandsForSide, replacementCommands } from '../ai/policy.mjs'
import { simulate } from '../ai/search.mjs'

const cellKey = (c, path) => {
  const p = cellAfterPath(c.pos, normalizePath(path))
  return `${c.side}:${p.lane}:${p.col}`
}
const hpPct = (c) => (c?.maxHp ? (100 * c.hp) / c.maxHp : 0)
const hasAnyStatus = (c) => Object.keys(c?.statuses ?? {}).length > 0

const REDIRECT_IDS = new Set(['follow-me', 'rage-powder'])
const PROTECT_IDS = new Set(['protect', 'detect', 'endure', 'spiky-shield', 'baneful-bunker', 'king-s-shield', 'obstruct', 'silk-trap', 'burning-bulwark'])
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
  if (move.effect?.volatile === 'protect' || PROTECT_IDS.has(id)) {
    if ((c.volatile?.stall ?? 0) > 0) return -80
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
    if (!partner) return -100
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

function positionScore(state, c, moved, path, allies, foes, role, canHitNow, hasRangedOption, cfg) {
  const partner = allies[0] ?? null
  const partnerRole = partner ? rolesForMember(cfg, partner.uid, partner).primary : null
  const effRole = role.primary === 'support' && !partner ? (role.secondary ?? 'disruptor') : role.primary
  const col = moved.pos.col
  const lane = moved.pos.lane
  let score = 0

  if (!hasRangedOption) {
    score += col === 0 ? 18 : col === 1 ? 8 : -16
    if (foes.length) {
      const minNow = Math.min(...foes.map((f) => distance(c, f)))
      const minAfter = Math.min(...foes.map((f) => distance(moved, f)))
      if (minNow > MELEE_REACH) score += (minNow - minAfter) * 52
    }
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

  if (effRole === 'tank' || (effRole === 'support' && partner && !['tank', 'support'].includes(partnerRole))) {
    score += col === 0 ? 32 : col === 1 ? 10 : -15
    if (partner?.pos) {
      const testState = { ...state, tacticalRoles: { ...(state.tacticalRoles ?? {}), [c.uid]: { primary: effRole }, [partner.uid]: { primary: partnerRole } }, sides: state.sides.map((sd, idx) => idx === c.side ? { ...sd, team: sd.team.map((m) => m.uid === c.uid ? moved : m) } : sd) }
      if (guardFor(testState, foes[0] ?? { side: 1 - c.side }, partner, { cls: 'special', target: 'normal' })?.uid === c.uid) score += 34
      else if (col < partner.pos.col) {
        const dBefore = Math.abs(c.pos.lane - partner.pos.lane) + Math.abs(c.pos.col - partner.pos.col)
        const dAfter = Math.abs(lane - partner.pos.lane) + Math.abs(col - partner.pos.col)
        score += (dBefore - dAfter) * 20
      }
    }
  }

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
  if (!avail.length || !foes.length) return null

  const myBestOff = Math.max(0, ...legal.uses.map((u) => {
    const m = MOVES[u.move]
    if (!m || m.cls === 'status' || !u.target) return 0
    const t = findCombatant(state, u.target)
    return t ? moveEffectiveness(state, m, t) : 0
  }))
  const worstIn = Math.max(1, ...foes.flatMap((f) => (f.types ?? []).map((t) => typeEffectiveness(t, c.types ?? []))))
  const badBoosts = Object.values(c.boosts ?? {}).some((n) => n <= -3)
  const stranded = myBestOff === 0
  const poorMatchup = worstIn >= 4 && myBestOff <= 1
  const threatened = (worstIn >= 2 && hpPct(c) < 55) || badBoosts || poorMatchup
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
    let resOffMax = 0, resDefMax = 0
    for (const f of foes) {
      const off = Math.max(0, ...(r.moves ?? []).map((m) => MOVES[m.id]).filter((mv) => mv && !mv.unsupported && mv.cls !== 'status').map((mv) => typeEffectiveness(mv.type, f.types ?? [])))
      const def = Math.max(1, ...(f.types ?? []).map((t) => typeEffectiveness(t, r.types ?? [])))
      resOffMax = Math.max(resOffMax, off)
      resDefMax = Math.max(resDefMax, def)
      s += off * 25 - def * 15
    }
    if (!stranded && !badBoosts && hpPct(c) >= 55 && (resOffMax < 2 || resDefMax > 1)) continue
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

function rankRoleCandidates(state, c, activeSlot, allies, foes, cfg, blockedCells, takenReserves, lastSwitched, cap = 4) {
  const legal = legalCommands(state, c.uid)
  const role = rolesForMember(cfg, c.uid, c)
  if (allies[0]) role.partnerRole = rolesForMember(cfg, allies[0].uid, allies[0]).primary
  const effRole = role.primary === 'support' && !allies.length ? (role.secondary ?? 'disruptor') : role.primary
  const activeRole = effRole === role.primary ? role : { ...role, primary: effRole, secondary: role.primary }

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
    return [{ cmd: { uid: c.uid, move: bestMove, use }, score: bestScore, role: effRole }]
  }

  const hasRangedOption = legal.uses.some((u) => {
    const m = MOVES[u.move]
    if (!m || m.cls === 'status' || m.spatial === 'melee') return false
    const t = u.target ? findCombatant(state, u.target) : null
    return !t || moveEffectiveness(state, m, t) > 0
  })

  const out = []
  const paths = [[], ...legal.paths]
  for (const path of paths) {
    const dest = cellKey(c, path)
    if (blockedCells.has(dest)) continue
    const moved = { ...c, pos: cellAfterPath(c.pos, path), energy: Math.max(0, c.energy - pathCost(state, c, path)) }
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
    const posScore = positionScore(state, c, moved, path, allies, foes, activeRole, canHitNow, hasRangedOption, cfg)

    for (const use of stepUses) {
      const move = MOVES[use.move] ?? { id: use.move, cls: 'physical', power: 50, spatial: 'homing', target: 'normal' }
      const target = use.target ? findCombatant(state, use.target) : null
      let moveScore = 0
      let lethalBypass = 1
      if (move.cls === 'status') {
        moveScore = statusMoveScore(state, c, move, target, allies, foes, activeRole, safeHere)
      } else if (target) {
        const pv = previewMove(state, c.uid, use, path)
        const avg = pv.expected ? (pv.expected.min + pv.expected.max) * 0.5 : 0
        if (pv.outOfReach) {
          if (move.spatial === 'melee' && moveEffectiveness(state, move, target) > 0) {
            const progress = distance(c, target) - distance(moved, target)
            // If we have no status/buff/ranged option, reward closing in, but less than landing a real status/buff/ranged move while closing
            moveScore = progress > 0 ? progress * 18 : -75
          } else {
            moveScore = -75
          }
        } else if (avg > 0) {
          const pctHp = Math.min(1.5, avg / Math.max(1, target.hp))
          const minKo = (pv.expected?.min ?? 0) >= target.hp
          const avgKo = avg >= target.hp
          const koBonus = minKo ? 130 : avgKo ? 85 : 0
          if ((minKo || avgKo) && inc.worst?.foe === target.uid && actsBefore(state, moved, target, movePriority(state, c, getMove(use.move)))) {
            lethalBypass = minKo ? 0.1 : 0.3
          }
          const itemBonus = move.id === 'knock-off' && target.item && !target.itemUsed ? 22 * (1 + roleWeight(activeRole, 'disruptor')) : 0
          const offMult = 0.75 + roleWeight(activeRole, 'brawler') * 0.45 + roleWeight(activeRole, 'ranged') * 0.35 + roleWeight(activeRole, 'disruptor') * 0.15
          const committedBonus = effRole === 'brawler' && Math.max(c.boosts?.atk ?? 0, c.boosts?.spa ?? 0) >= 1 ? 30 : 0
          moveScore = pctHp * 95 * offMult + koBonus + itemBonus + committedBonus - (use.move === 'struggle' ? 60 : 0)
          if (koBonus && (move.energyCost ?? 0) <= 8) moveScore += 8
        } else {
          moveScore = -95
        }
      }

      const riskMult = effRole === 'tank' ? 0.25 : effRole === 'ranged' ? 0.65 : 0.45
      const effTake = takeMax * lethalBypass
      const riskPenalty = (effTake / Math.max(1, c.maxHp)) * 90 * riskMult + (effTake >= c.hp && move.effect?.volatile !== 'protect' && !PROTECT_IDS.has(move.id) ? 55 : 0)
      const total = moveScore + posScore - riskPenalty - path.length * 1.5
      const moveDir = path.length === 0 ? 'stay' : path.length === 1 ? path[0] : path
      out.push({ cmd: { uid: c.uid, move: moveDir, use }, score: total, role: effRole })
    }
  }

  // Deduplicate by (moveDir + use.move + use.target), keep top `cap`, AND guarantee at least one 'stay' / distinct-cell option so two allies can never deadlock on a shared cell.
  out.sort((a, b) => b.score - a.score)
  const picked = []
  const seen = new Set()
  const addItem = (item) => {
    const key = `${Array.isArray(item.cmd.move) ? item.cmd.move.join(',') : item.cmd.move}:${item.cmd.use?.move}:${item.cmd.use?.target ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    picked.push(item)
    return true
  }
  for (const item of out) {
    if (picked.length >= cap) break
    addItem(item)
  }
  const bestStay = out.find((x) => x.cmd.move === 'stay')
  if (bestStay) addItem(bestStay)
  const seenCells = new Set(picked.map((x) => cellKey(c, x.cmd.move)))
  for (const item of out) {
    if (seenCells.size >= 3) break
    const ck = cellKey(c, item.cmd.move)
    if (!seenCells.has(ck)) {
      seenCells.add(ck)
      addItem(item)
    }
  }

  // Include proactive/defensive switch option when warranted
  const sw = bestRoleSwitch(state, c, activeSlot, legal, allies, foes, cfg, takenReserves, lastSwitched, blockedCells)
  if (sw && !blockedCells.has(`${c.side}:${sw.pos.lane}:${sw.pos.col}`)) {
    picked.push({
      cmd: { uid: c.uid, move: 'stay', switch: sw.uid, switchPos: sw.pos },
      score: (picked[0]?.score ?? 0) + 18,
      role: effRole,
      isSwitch: true,
    })
    picked.sort((a, b) => b.score - a.score)
  }

  if (!picked.length) picked.push({ cmd: { uid: c.uid, move: 'stay', ...(legal.uses[0] ? { use: legal.uses[0] } : {}) }, score: 0, role: effRole })
  return picked
}

const aliveList = (s, i) => s.sides[i].team.filter((c) => !c.fainted)
const boostTotal = (c) => Object.values(c.boosts ?? {}).reduce((a, b) => a + b, 0)

function evaluateTactical(state, cfg) {
  if (state.over) return state.over.winner === 'draw' ? 0 : state.over.winner === 0 ? 500 : -500
  const share = (i) => state.sides[i].team.reduce((t, c) => t + c.hp / c.maxHp, 0) / Math.max(1, state.sides[i].team.length)
  const sick = (i) => aliveList(state, i).filter(hasAnyStatus).length * 2.5
  const aliveDiff = (aliveList(state, 0).length - aliveList(state, 1).length) / Math.max(1, state.sides[0].team.length)
  const mine = activeOf(state, 0)
  const theirs = activeOf(state, 1)
  const edge = (a, b) => (a.length && b.length ? Math.max(...a.flatMap((x) => b.map((y) => Math.max(...x.types.map((t) => typeEffectiveness(t, y.types)))))) : 1)
  const typeScore = Math.max(-1, Math.min(1, edge(mine, theirs) - edge(theirs, mine))) * 6
  const boosts = Math.max(-8, Math.min(8, (mine.reduce((n, c) => n + boostTotal(c), 0) - theirs.reduce((n, c) => n + boostTotal(c), 0)) * 1.1))
  const scr = state.field?.screens?.[0] ?? {}
  const screensBonus = (scr.reflect > 0 ? 4 : 0) + (scr.lightscreen > 0 ? 4 : 0) + ((state.field?.tailwind?.[0] ?? 0) > 0 ? 4 : 0)

  let formationBonus = 0
  for (const c of mine) {
    const role = rolesForMember(cfg, c.uid, c).primary
    const hasMeleeOnly = !(c.moves ?? []).some((m) => {
      const mv = MOVES[m.id]
      return mv && mv.cls !== 'status' && mv.spatial !== 'melee'
    })
    if (hasMeleeOnly && theirs.some((f) => distance(c, f) <= MELEE_REACH)) formationBonus += 4
    else if (!hasMeleeOnly && role === 'ranged' && c.pos.col === 2) formationBonus += 3
    else if ((role === 'tank' || role === 'support') && c.pos.col === 0) formationBonus += 3
  }

  return 80 * (share(0) - share(1)) + 36 * aliveDiff + typeScore + boosts + screensBonus + formationBonus - (sick(0) - sick(1))
}

function cmdCellKey(c, cmd) {
  if (cmd.switch !== undefined) {
    const p = cmd.switchPos ?? c.pos
    return `${c.side}:${p.lane}:${p.col}`
  }
  return cellKey(c, cmd.move)
}

/**
 * Pure deterministic Role-Driven Tactical Auto Battle evaluator for side 0.
 * Combines 5-role positioning & 4-move rotation with joint multi-turn real-engine simulation lookahead.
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

  const fixedActive = active.filter(({ c }) => legalCommands(state, c.uid).fixed)
  if (fixedActive.length === active.length || !active.length) {
    const claimed = new Set()
    const commands = []
    const trace = []
    for (const { c, activeSlot } of active) {
      const blocked = new Set(claimed)
      for (const o of active) if (o.c.uid !== c.uid) blocked.add(cellKey(o.c, 'stay'))
      const best = rankRoleCandidates(state, c, activeSlot, active.filter((x) => x.c.uid !== c.uid).map((x) => x.c), foes, cfg, blocked, [], lastSwitched, 1)[0]
      claimed.add(cmdCellKey(c, best.cmd))
      commands.push(best.cmd)
      trace.push({ uid: c.uid, role: best.role, mode: 'fixed' })
    }
    return { commands, trace }
  }

  // Generate top tactical options per active ally
  const perAlly = active.map(({ c, activeSlot }) => {
    const allies = active.filter((x) => x.c.uid !== c.uid).map((x) => x.c)
    const blocked = new Set()
    for (const o of active) if (o.c.uid !== c.uid) blocked.add(cellKey(o.c, 'stay'))
    return rankRoleCandidates(state, c, activeSlot, allies, foes, cfg, blocked, [], lastSwitched, 4)
  })

  // Assemble non-colliding joint command sets (single or pair)
  const joints = []
  if (perAlly.length === 1) {
    for (const opt of perAlly[0].slice(0, 6)) joints.push({ cmds: [opt.cmd], h: opt.score, roles: [opt.role] })
  } else if (perAlly.length >= 2) {
    const cA = active[0].c, cB = active[1].c
    const pairs = []
    for (const a of perAlly[0]) {
      for (const b of perAlly[1]) {
        if (a.cmd.switch && b.cmd.switch && a.cmd.switch === b.cmd.switch) continue
        if (cmdCellKey(cA, a.cmd) === cmdCellKey(cB, b.cmd)) continue
        // Ensure a switch doesn't enter a cell currently occupied by a living ally (phase -1 before phase 0)
        if (a.cmd.switch && a.cmd.switchPos && a.cmd.switchPos.lane === cB.pos.lane && a.cmd.switchPos.col === cB.pos.col) continue
        if (b.cmd.switch && b.cmd.switchPos && b.cmd.switchPos.lane === cA.pos.lane && b.cmd.switchPos.col === cA.pos.col) continue
        pairs.push({ cmds: [a.cmd, b.cmd], h: a.score + b.score, roles: [a.role, b.role] })
      }
    }
    pairs.sort((x, y) => y.h - x.h)
    joints.push(...pairs.slice(0, 10))
  }

  if (!joints.length) {
    const claimed = new Set()
    const cmds = []
    const roles = []
    for (const { c, activeSlot } of active) {
      const blocked = new Set(claimed)
      for (const o of active) if (o.c.uid !== c.uid) blocked.add(cellKey(o.c, 'stay'))
      const best = rankRoleCandidates(state, c, activeSlot, active.filter((x) => x.c.uid !== c.uid).map((x) => x.c), foes, cfg, blocked, [], lastSwitched, 1)[0]
      claimed.add(cmdCellKey(c, best.cmd))
      cmds.push(best.cmd)
      roles.push(best.role)
    }
    return {
      commands: cmds,
      trace: cmds.map((cmd, idx) => ({ uid: cmd.uid, role: roles[idx], mode: 'fallback', move: cmd.use?.move ?? null })),
    }
  }

  const foeReply = foes.length ? commandsForSide(state, 1) : []
  const maxSims = ctx?.maxSims ?? 10
  const seed = ((state.turn ?? 0) + 1) * 7919 + 17
  let best = joints[0]
  let bestVal = -Infinity

  for (let i = 0; i < Math.min(joints.length, maxSims); i++) {
    const cand = joints[i]
    const s1 = simulate(state, [...cand.cmds, ...foeReply], seed)
    if (!s1) continue
    if (!s1.over && s1.phase === 'command') {
      try {
        stepMut(s1, [...commandsForSide(s1, 0), ...commandsForSide(s1, 1)])
        for (let k = 0; k < 2 && s1.phase === 'replace' && !s1.over; k++) stepMut(s1, replacementCommands(s1))
      } catch {
        /* partial rollout stops cleanly */
      }
    }
    const val = evaluateTactical(s1, cfg) + cand.h * 0.08
    if (val > bestVal) {
      bestVal = val
      best = cand
    }
  }

  return {
    commands: best.cmds,
    trace: best.cmds.map((cmd, idx) => ({
      uid: cmd.uid,
      role: best.roles[idx],
      mode: cmd.switch ? 'switch' : 'role',
      move: cmd.use?.move ?? null,
    })),
  }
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
