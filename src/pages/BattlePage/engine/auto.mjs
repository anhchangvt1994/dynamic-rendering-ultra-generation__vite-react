import { MOVES } from '../data/battle-data.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { rolesForMember } from '../auto/roles.mjs'
import { planReplacementPlacement } from '../auto/formation.mjs'
import { AUTO_WEIGHTS } from './autoWeights.mjs'
import { typeEffectiveness } from './damage.mjs'
import { moveEffectiveness } from './conditions.mjs'
import { DODGE_STREAK_LIMIT, MELEE_REACH, MISS_STREAK_LIMIT } from './constants.mjs'
import { canInflict } from './effects.mjs'
import { cellAfterPath, distance, normalizePath, spatialFactors } from './grid.mjs'
import { pathCost } from './mobility.mjs'
import { guardFor } from './bodyguard.mjs'
import { getMove, movePriority } from './move.mjs'
import { actsBefore } from './order.mjs'
import { incoming, previewMove } from './preview.mjs'
import { activeOf, findCombatant } from './state.mjs'
import { legalCommands, stepMut } from './turn.mjs'
import { commandsForSide, finalCell, rankCommands, replacementCommands } from '../ai/policy.mjs'
import { simulate } from '../ai/search.mjs'

const cellKey = (c, path) => {
  const p = cellAfterPath(c.pos, normalizePath(path))
  return `${c.side}:${p.lane}:${p.col}`
}
const hpPct = (c) => (c?.maxHp ? (100 * c.hp) / c.maxHp : 0)
const hasAnyStatus = (c) => Object.keys(c?.statuses ?? {}).length > 0

export const REDIRECT_IDS = new Set(['follow-me', 'rage-powder'])
const PROTECT_IDS = new Set(['protect', 'detect', 'endure', 'spiky-shield', 'baneful-bunker', 'kings-shield', 'obstruct', 'silk-trap', 'burning-bulwark'])
const PROTECT_VOLATILES = new Set(['protect', 'endure', 'spikyshield', 'banefulbunker', 'kingsshield', 'obstruct', 'silktrap', 'burningbulwark'])
export const isProtectMove = (m) => PROTECT_IDS.has(m?.id) || PROTECT_VOLATILES.has(m?.effect?.volatile)
export const SCREEN_IDS = new Set(['reflect', 'light-screen', 'aurora-veil', 'tailwind', 'safeguard', 'mist'])
export const TEAM_HEAL_IDS = new Set(['jungle-healing', 'lunar-blessing', 'life-dew', 'floral-healing', 'heal-pulse'])
const CURE_TEAM_IDS = new Set(['heal-bell', 'aromatherapy'])
const ALLY_BUFF_IDS = new Set(['helping-hand', 'aromatic-mist', 'coaching', 'howl'])
const HAZARD_IDS = new Set(['stealth-rock', 'spikes', 'toxic-spikes', 'sticky-web'])

export function isHealSelf(m) {
  if (!m) return false
  if (m.heal) return true
  if (['moonlight', 'morning-sun', 'synthesis', 'shore-up', 'wish', 'rest', 'swallow'].includes(m.id)) return true
  return m.official?.category === 'heal' && m.target === 'self'
}

export function isSetupMove(m) {
  if (!m || m.cls !== 'status' || isHealSelf(m) || SCREEN_IDS.has(m.id)) return false
  if (m.target !== 'self' && m.target !== 'allies') return false
  return Object.values(m.effect?.boosts ?? {}).some((v) => v > 0)
}

function roleWeight(role, target) {
  if (role.primary === target) return 1
  if (role.secondary === target) return 0.45
  return 0
}

function statusMoveScore(state, c, move, target, allies, foes, role, safeHere, w = AUTO_WEIGHTS) {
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
  if (isProtectMove(move)) {
    if ((c.volatile?.stall ?? 0) > 0) return -80
    if (!safeHere && myPct > 15) return w.moveProtectThreat + wTank * 35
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
    return (partner ? w.moveScreenBase : w.moveScreenBase * 0.74) * (0.45 + wSup * 0.9 + wTank * 0.6)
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
    const urgency = myPct < 40 ? w.moveHealUrgent : myPct < 60 ? 78 : 25
    return urgency * (0.6 + wTank * 0.6 + wSup * 0.4 + wDis * 0.3)
  }
  if (isSetupMove(move)) {
    const boosted = Object.keys(move.effect?.boosts ?? {}).filter((k) => (move.effect.boosts[k] ?? 0) > 0)
    const mainBoost = Math.max(c.boosts?.atk ?? 0, c.boosts?.spa ?? 0, c.boosts?.spe ?? 0, ...boosted.map((k) => c.boosts?.[k] ?? 0))
    if (mainBoost >= 2 || myPct < 45 || !safeHere) return -25
    const behindCover = partner && c.pos.lane === partner.pos.lane && c.pos.col > partner.pos.col
    const lowFoe = foes.some((f) => hpPct(f) <= 30)
    if (lowFoe) return 15
    return (w.moveSetupBase + (behindCover ? w.moveSetupCover : 0)) * (0.45 + wBrawl * 0.9 + wDis * 0.4 + (role.primary === 'ranged' ? 0.4 : 0))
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
      v += (move.effect.status === 'brn' && (target.stats?.atk ?? 0) >= (target.stats?.spa ?? 0) ? w.moveStatusBurnPhys : w.moveStatusBase)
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

function positionScore(state, c, moved, path, allies, foes, role, canHitNow, hasRangedOption, cfg, w = AUTO_WEIGHTS) {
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
      if (minNow > MELEE_REACH) score += (minNow - minAfter) * w.posMeleeProgress
    }
  } else if (effRole === 'brawler') {
    if (partner?.pos && ['tank', 'support'].includes(partnerRole) && !canHitNow) {
      if (lane === partner.pos.lane && col > partner.pos.col) score += 24
    }
    score += col === 1 ? 12 : col === 0 ? 4 : -8
  } else if (effRole === 'ranged') {
    score += col === 2 ? w.posRangedCol2 : col === 1 ? 6 : -28
    if (partner?.pos && lane !== partner.pos.lane) score += 10
  } else if (effRole === 'disruptor') {
    score += col === 1 ? 14 : col === 2 ? 6 : -6
  }

  if (effRole === 'tank' || (effRole === 'support' && partner && !['tank', 'support'].includes(partnerRole))) {
    score += col === 0 ? w.posTankCol0 : col === 1 ? 10 : -15
    if (partner?.pos) {
      const testState = {
        ...state,
        tacticalRoles: { ...(state.tacticalRoles ?? {}), [c.uid]: { primary: effRole }, [partner.uid]: { primary: partnerRole } },
        sides: state.sides.map((sd, idx) => idx === c.side ? { ...sd, team: sd.team.map((m) => m.uid === c.uid ? moved : m) } : sd),
      }
      if (guardFor(testState, foes[0] ?? { side: 1 - c.side }, partner, { cls: 'special', target: 'normal' })?.uid === c.uid) score += w.posCover
      else if (col < partner.pos.col) {
        const dBefore = Math.abs(c.pos.lane - partner.pos.lane) + Math.abs(c.pos.col - partner.pos.col)
        const dAfter = Math.abs(lane - partner.pos.lane) + Math.abs(col - partner.pos.col)
        score += (dBefore - dAfter) * w.posFrontFollow
      }
    }
  }

  const sideways = normalizePath(path).some((d) => d === 'left' || d === 'right')
  if (sideways && (state.streak?.[c.uid] ?? 0) < DODGE_STREAK_LIMIT) {
    const shooterThreat = foes.some((f) => (f.stats?.spe ?? 0) < (c.stats?.spe ?? 0) && f.pos?.lane === c.pos.lane)
    if (shooterThreat) score += effRole === 'ranged' ? w.posDodgeRanged : w.posDodgeOther
  }
  return score
}

/**
 * Generate non-overriding voluntary switch candidates for simulation when switching could plausibly help.
 * Never forces a switch above moves — simulation + evaluateTactical decide if switching actually pays off.
 */
const mergeConfig = (state, config) => {
  const base = config ?? defaultAutoConfig()
  const roles = state?.tacticalRoles
  if (!roles) return base
  return { ...base, rolesByPokemon: { ...roles, ...(base.rolesByPokemon ?? {}) } }
}

function candidateRoleSwitches(state, c, activeSlot, legal, allies, foes, cfg, blockedCells, lastSwitched, limit = 2, side = 0) {
  if (lastSwitched[activeSlot] === state.turn) return []
  const avail = legal.switches ?? []
  if (!avail.length || !foes.length) return []

  const myBestOff = Math.max(0, ...legal.uses.map((u) => {
    const m = MOVES[u.move]
    if (!m || m.cls === 'status' || !u.target) return 0
    const t = findCombatant(state, u.target)
    return t ? moveEffectiveness(state, m, t) : 0
  }))
  const worstIn = Math.max(1, ...foes.flatMap((f) => (f.types ?? []).map((t) => typeEffectiveness(t, c.types ?? []))))
  const badBoosts = Object.values(c.boosts ?? {}).some((n) => n <= -3)
  const stranded = myBestOff === 0
  // Only propose switch candidates when stranded, debuffed, or clearly pressured; simulation filters suicidal switches
  if (!stranded && !badBoosts && worstIn < 2 && hpPct(c) > 60) return []

  const partner = allies[0] ?? null
  const partnerRole = partner ? rolesForMember(cfg, partner.uid, partner).primary : null
  const takenPos = [...blockedCells].map((k) => {
    const [, lane, col] = k.split(':')
    return { lane: Number(lane), col: Number(col) }
  })

  const scored = []
  for (const uid of avail) {
    const r = findCombatant(state, uid)
    if (!r) continue
    const pos = planReplacementPlacement(state, uid, activeSlot, cfg, takenPos, side)
    if (blockedCells.has(`${c.side}:${pos.lane}:${pos.col}`)) continue
    const rRole = rolesForMember(cfg, uid, r).primary
    let s = (r.hp / r.maxHp) * 20
    if (partnerRole) {
      const pFront = ['tank', 'support'].includes(partnerRole)
      const rFront = ['tank', 'support'].includes(rRole)
      if (pFront !== rFront) s += 20
    }
    for (const f of foes) {
      const off = Math.max(0, ...(r.moves ?? []).map((m) => MOVES[m.id]).filter((mv) => mv && !mv.unsupported && mv.cls !== 'status').map((mv) => typeEffectiveness(mv.type, f.types ?? [])))
      const def = Math.max(1, ...(f.types ?? []).map((t) => typeEffectiveness(t, r.types ?? [])))
      s += off * 22 - def * 18
    }
    scored.push({ uid, pos, score: s })
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, limit)
}

function rankRoleCandidates(state, c, activeSlot, allies, foes, cfg, blockedCells, lastSwitched, cap = 4, w = AUTO_WEIGHTS, side = 0) {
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

  const hasNonProtectUse = legal.uses.some((u) => !isProtectMove(MOVES[u.move]))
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
    const posScore = positionScore(state, c, moved, path, allies, foes, activeRole, canHitNow, hasRangedOption, cfg, w)

    for (const use of stepUses) {
      const move = MOVES[use.move] ?? { id: use.move, cls: 'physical', power: 50, spatial: 'homing', target: 'normal' }
      // consecutive protection mostly fails: never offered while another legal move exists
      if (isProtectMove(move) && (c.volatile?.stall ?? 0) > 0 && hasNonProtectUse) continue
      const target = use.target ? findCombatant(state, use.target) : null
      let moveScore = 0
      let lethalBypass = 1
      if (move.cls === 'status') {
        moveScore = statusMoveScore(state, c, move, target, allies, foes, activeRole, safeHere, w)
      } else if (target) {
        const pv = previewMove(state, c.uid, use, path)
        const avg = pv.expected ? (pv.expected.min + pv.expected.max) * 0.5 : 0
        if (pv.outOfReach) {
          if (move.spatial === 'melee' && moveEffectiveness(state, move, target) > 0) {
            const progress = distance(c, target) - distance(moved, target)
            moveScore = progress > 0 ? progress * 18 : -75
          } else {
            moveScore = -75
          }
        } else if (avg > 0) {
          const pctHp = Math.min(1.5, avg / Math.max(1, target.hp))
          const minKo = (pv.expected?.min ?? 0) >= target.hp
          const avgKo = avg >= target.hp
          const koBonus = minKo ? w.moveKoMin : avgKo ? w.moveKoAvg : 0
          if ((minKo || avgKo) && inc.worst?.foe === target.uid && actsBefore(state, moved, target, movePriority(state, c, getMove(use.move)))) {
            lethalBypass = minKo ? 0.1 : 0.3
          }
          const itemBonus = move.id === 'knock-off' && target.item && !target.itemUsed ? 22 * (1 + roleWeight(activeRole, 'disruptor')) : 0
          const offMult = 0.75 + roleWeight(activeRole, 'brawler') * 0.45 + roleWeight(activeRole, 'ranged') * 0.35 + roleWeight(activeRole, 'disruptor') * 0.15
          const committedBonus = effRole === 'brawler' && Math.max(c.boosts?.atk ?? 0, c.boosts?.spa ?? 0) >= 1 ? 30 : 0
          moveScore = pctHp * w.moveDmgScale * offMult + koBonus + itemBonus + committedBonus - (use.move === 'struggle' ? 60 : 0)
          if (koBonus && (move.energyCost ?? 0) <= 8) moveScore += 8
        } else {
          moveScore = -95
        }
      }

      if (move.cls !== 'status' && (state.missStreak?.[c.uid]?.[use.move] ?? 0) >= MISS_STREAK_LIMIT) moveScore -= w.moveMissPenalty

      const riskMult = effRole === 'tank' ? 0.25 : effRole === 'ranged' ? 0.65 : 0.45
      const effTake = takeMax * lethalBypass
      const riskPenalty = (effTake / Math.max(1, c.maxHp)) * w.riskScale * riskMult + (effTake >= c.hp && !isProtectMove(move) ? w.riskLethalPenalty : 0)
      const total = moveScore + posScore - riskPenalty - path.length * 1.5
      const moveDir = path.length === 0 ? 'stay' : path.length === 1 ? path[0] : path
      out.push({ cmd: { uid: c.uid, move: moveDir, use }, score: total, role: effRole })
    }
  }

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

  // Add candidate voluntary switches purely for lookahead simulation (no forced score boost!)
  for (const sw of candidateRoleSwitches(state, c, activeSlot, legal, allies, foes, cfg, blockedCells, lastSwitched, 2, side)) {
    picked.push({
      cmd: { uid: c.uid, move: 'stay', switch: sw.uid, switchPos: sw.pos },
      score: Math.min(picked[0]?.score ?? 0, sw.score) - 5,
      role: effRole,
      isSwitch: true,
    })
  }

  if (!picked.length) picked.push({ cmd: { uid: c.uid, move: 'stay', ...(legal.uses[0] ? { use: legal.uses[0] } : {}) }, score: 0, role: effRole })
  return picked
}

const aliveList = (s, i) => s.sides[i].team.filter((c) => !c.fainted)
const boostTotal = (c) => Object.values(c.boosts ?? {}).reduce((a, b) => a + b, 0)

function evaluateTactical(state, cfg, w = AUTO_WEIGHTS, side = 0) {
  const enemy = 1 - side
  if (state.over) return state.over.winner === 'draw' ? 0 : state.over.winner === side ? 500 : -500
  const share = (i) => state.sides[i].team.reduce((t, c) => t + c.hp / c.maxHp, 0) / Math.max(1, state.sides[i].team.length)
  const sick = (i) => aliveList(state, i).filter(hasAnyStatus).length * w.evalSick
  const aliveDiff = (aliveList(state, side).length - aliveList(state, enemy).length) / Math.max(1, state.sides[side].team.length)
  const mine = activeOf(state, side)
  const theirs = activeOf(state, enemy)
  const edge = (a, b) => {
    if (!a.length || !b.length) return 1
    let best = 0
    for (const x of a) {
      for (const y of b) {
        const moveEffs = (x.moves ?? [])
          .map((m) => MOVES[m.id])
          .filter((mv) => mv && !mv.unsupported && mv.cls !== 'status')
          .map((mv) => moveEffectiveness(state, mv, y))
        const mMax = moveEffs.length ? Math.max(...moveEffs) : Math.max(...x.types.map((t) => typeEffectiveness(t, y.types)))
        best = Math.max(best, mMax)
      }
    }
    return best
  }
  const offMine = edge(mine, theirs)
  const offTheirs = edge(theirs, mine)
  const immunePenalty = mine.length && theirs.length && offMine === 0 ? -18 : 0
  const typeScore = Math.max(-1, Math.min(1, offMine - offTheirs)) * w.evalType + immunePenalty
  const boosts = Math.max(-8, Math.min(8, (mine.reduce((n, c) => n + boostTotal(c), 0) - theirs.reduce((n, c) => n + boostTotal(c), 0)) * w.evalBoost))
  const scr = state.field?.screens?.[side] ?? {}
  const screensBonus = (scr.reflect > 0 ? w.evalScreen : 0) + (scr.lightscreen > 0 ? w.evalScreen : 0) + ((state.field?.tailwind?.[side] ?? 0) > 0 ? w.evalScreen : 0)

  let formationBonus = 0
  for (const c of mine) {
    const role = rolesForMember(cfg, c.uid, c).primary
    const hasMeleeOnly = !(c.moves ?? []).some((m) => {
      const mv = MOVES[m.id]
      return mv && mv.cls !== 'status' && mv.spatial !== 'melee'
    })
    if (hasMeleeOnly && theirs.some((f) => distance(c, f) <= MELEE_REACH)) formationBonus += w.evalFormation
    else if (!hasMeleeOnly && role === 'ranged' && c.pos.col === 2) formationBonus += w.evalFormation
    else if ((role === 'tank' || role === 'support') && c.pos.col === 0) formationBonus += w.evalFormation
  }

  return w.evalHp * (share(side) - share(enemy)) + w.evalAlive * aliveDiff + typeScore + boosts + screensBonus + formationBonus - (sick(side) - sick(enemy))
}

function cmdCellKey(c, cmd) {
  if (cmd.switch !== undefined) {
    const p = cmd.switchPos ?? c.pos
    return `${c.side}:${p.lane}:${p.col}`
  }
  return cellKey(c, cmd.move)
}

/** Fast 1-ply role-guided commands used inside rollout turns so lookahead respects tactical roles & bodyguard. */
function roleRolloutCommands(state, cfg, w, side = 0) {
  const team = state.sides[side]?.team ?? []
  const activeIds = state.sides[side]?.active ?? []
  const foes = activeOf(state, 1 - side).filter((f) => !f.fainted)
  const active = activeOf(state, side)
    .filter((c) => !c.fainted)
    .map((c) => ({ c, slot: team.findIndex((m) => m.uid === c.uid) + 1, activeSlot: activeIds.indexOf(c.uid) }))
    .sort((a, b) => ((b.c.stats?.spe ?? 0) - (a.c.stats?.spe ?? 0)) || (a.slot - b.slot))

  const claimed = new Set()
  const cmds = []
  for (const { c, activeSlot } of active) {
    const allies = active.filter((x) => x.c.uid !== c.uid).map((x) => x.c)
    const blocked = new Set(claimed)
    for (const o of active) if (o.c.uid !== c.uid) blocked.add(cellKey(o.c, 'stay'))
    const ranked = rankRoleCandidates(state, c, activeSlot, allies, foes, cfg, blocked, {}, 2, w, side)
    const nonSwitch = ranked.find((x) => !x.isSwitch) ?? ranked[0]
    claimed.add(cmdCellKey(c, nonSwitch.cmd))
    cmds.push(nonSwitch.cmd)
  }
  return cmds
}

/** Generate up to `cap` diverse legal joint replies for `enemySide` to avoid blind single-reply bias. */
function topFoeReplies(state, enemySide = 1, cap = 3) {
  const foes = activeOf(state, enemySide).filter((f) => !f.fainted)
  if (!foes.length) return [[]]
  const base = commandsForSide(state, enemySide)
  if (cap <= 1) return [base]

  const lists = foes.map((f) => rankCommands(state, f.uid).slice(0, 3))
  const out = [base]
  const seen = new Set([JSON.stringify(base)])
  if (foes.length === 1) {
    for (const a of lists[0]) {
      const k = JSON.stringify([a.cmd])
      if (!seen.has(k)) { seen.add(k); out.push([a.cmd]) }
      if (out.length >= cap) break
    }
    return out
  }
  const combos = []
  for (const a of lists[0]) {
    for (const b of lists[1]) {
      if (finalCell(foes[0], a.cmd.move) === finalCell(foes[1], b.cmd.move)) continue
      combos.push({ cmds: [a.cmd, b.cmd], s: a.score + b.score })
    }
  }
  combos.sort((x, y) => y.s - x.s)
  for (const c of combos) {
    const k = JSON.stringify(c.cmds)
    if (!seen.has(k)) { seen.add(k); out.push(c.cmds) }
    if (out.length >= cap) break
  }
  return out
}

/**
 * Pure deterministic Role-Driven Tactical Auto Battle evaluator for `ctx.side` (0 or 1).
 * Clock-free (bounded by deterministic `maxJoints` × `maxReplies`), safe in Web Worker and engine purity tests.
 */
export function decideAutoCommands(state, config = defaultAutoConfig(), ctx = {}) {
  const side = ctx?.side ?? 0
  const enemy = 1 - side
  const cfg = mergeConfig(state, config)
  const w = ctx?.weights ?? AUTO_WEIGHTS
  const maxJoints = ctx?.maxJoints ?? 12
  const maxReplies = ctx?.maxReplies ?? 3
  const team = state.sides[side]?.team ?? []
  const activeIds = state.sides[side]?.active ?? []
  const foes = activeOf(state, enemy).filter((f) => !f.fainted)
  const lastSwitched = ctx?.lastSwitched ?? {}

  const active = activeOf(state, side)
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
      const best = rankRoleCandidates(state, c, activeSlot, active.filter((x) => x.c.uid !== c.uid).map((x) => x.c), foes, cfg, blocked, lastSwitched, 1, w, side)[0]
      claimed.add(cmdCellKey(c, best.cmd))
      commands.push(best.cmd)
      trace.push({ uid: c.uid, role: best.role, mode: 'fixed' })
    }
    return { commands, trace }
  }

  const perAlly = active.map(({ c, activeSlot }) => {
    const allies = active.filter((x) => x.c.uid !== c.uid).map((x) => x.c)
    const blocked = new Set()
    for (const o of active) if (o.c.uid !== c.uid) blocked.add(cellKey(o.c, 'stay'))
    return rankRoleCandidates(state, c, activeSlot, allies, foes, cfg, blocked, lastSwitched, 4, w, side)
  })

  const joints = []
  if (perAlly.length === 1) {
    for (const opt of perAlly[0].slice(0, maxJoints)) joints.push({ cmds: [opt.cmd], h: opt.score, roles: [opt.role], hasSwitch: Boolean(opt.isSwitch) })
  } else if (perAlly.length >= 2) {
    const cA = active[0].c, cB = active[1].c
    const pairs = []
    for (const a of perAlly[0]) {
      for (const b of perAlly[1]) {
        if (a.cmd.switch && b.cmd.switch && a.cmd.switch === b.cmd.switch) continue
        if (cmdCellKey(cA, a.cmd) === cmdCellKey(cB, b.cmd)) continue
        if (a.cmd.switch && a.cmd.switchPos && a.cmd.switchPos.lane === cB.pos.lane && a.cmd.switchPos.col === cB.pos.col) continue
        if (b.cmd.switch && b.cmd.switchPos && b.cmd.switchPos.lane === cA.pos.lane && b.cmd.switchPos.col === cA.pos.col) continue
        pairs.push({ cmds: [a.cmd, b.cmd], h: a.score + b.score, roles: [a.role, b.role], hasSwitch: Boolean(a.isSwitch || b.isSwitch) })
      }
    }
    pairs.sort((x, y) => y.h - x.h)
    const topNoSwitch = pairs.filter((p) => !p.hasSwitch).slice(0, Math.max(4, maxJoints - 3))
    const topSwitch = pairs.filter((p) => p.hasSwitch).slice(0, 3)
    const seenJ = new Set(topNoSwitch.map((p) => JSON.stringify(p.cmds)))
    joints.push(...topNoSwitch)
    for (const swP of topSwitch) {
      const k = JSON.stringify(swP.cmds)
      if (!seenJ.has(k)) { seenJ.add(k); joints.push(swP) }
    }
  }

  if (!joints.length) {
    const claimed = new Set()
    const cmds = []
    const roles = []
    for (const { c, activeSlot } of active) {
      const blocked = new Set(claimed)
      for (const o of active) if (o.c.uid !== c.uid) blocked.add(cellKey(o.c, 'stay'))
      const best = rankRoleCandidates(state, c, activeSlot, active.filter((x) => x.c.uid !== c.uid).map((x) => x.c), foes, cfg, blocked, lastSwitched, 1, w, side)[0]
      claimed.add(cmdCellKey(c, best.cmd))
      cmds.push(best.cmd)
      roles.push(best.role)
    }
    return {
      commands: cmds,
      trace: cmds.map((cmd, idx) => ({ uid: cmd.uid, role: roles[idx], mode: 'fallback', move: cmd.use?.move ?? null })),
    }
  }

  const foeReplies = topFoeReplies(state, enemy, maxReplies)
  const seed = ((state.turn ?? 0) + 1) * 7919 + 17
  let best = joints[0]
  let bestVal = -Infinity

  for (let i = 0; i < Math.min(joints.length, maxJoints); i++) {
    const cand = joints[i]
    let worstVal = Infinity
    let sumVal = 0
    let okCount = 0

    for (const foeReply of foeReplies) {
      const s1 = simulate(state, [...cand.cmds, ...foeReply], seed)
      if (!s1) continue
      if (!s1.over && s1.phase === 'command') {
        try {
          stepMut(s1, [...roleRolloutCommands(s1, cfg, w, side), ...commandsForSide(s1, enemy)])
          for (let k = 0; k < 2 && s1.phase === 'replace' && !s1.over; k++) stepMut(s1, replacementCommands(s1))
        } catch {
          /* partial rollout stops cleanly */
        }
      }
      const v = evaluateTactical(s1, cfg, w, side) - (cand.hasSwitch ? w.evalSwitchPenalty : 0)
      worstVal = Math.min(worstVal, v)
      sumVal += v
      okCount++
    }
    if (!okCount) continue
    const avgVal = sumVal / okCount
    const val = w.minimaxWorst * worstVal + (1 - w.minimaxWorst) * avgVal + cand.h * 0.04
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

/**
 * Evaluate candidate KO replacements with real engine survival + 1-turn post-entry simulation
 * (explicitly honoring active partner bodyguard cover and speed-order KO checks).
 */
export function decideAutoReplacement(state, pendingSlots, config = defaultAutoConfig(), ctx = {}) {
  const side = ctx?.side ?? 0
  const enemy = 1 - side
  const cfg = mergeConfig(state, config)
  const w = ctx?.weights ?? AUTO_WEIGHTS
  const slots = pendingSlots ?? []
  const reserves = state.sides[side].team.filter((c) => !c.fainted && !state.sides[side].active.includes(c.uid))
  if (!slots.length || !reserves.length) return []

  const foes = activeOf(state, enemy).filter((f) => !f.fainted)
  const livingActive = activeOf(state, side).filter((c) => !c.fainted)

  const preScoreReserve = (r, partners) => {
    const rRole = rolesForMember(cfg, r.uid, r).primary
    const rFront = ['tank', 'support'].includes(rRole)
    const partnerHasFront = partners.some((a) => ['tank', 'support'].includes(rolesForMember(cfg, a.uid, a).primary))
    let s = (r.hp / r.maxHp) * 20
    if (partners.length) s += partnerHasFront !== rFront ? 35 : 0
    for (const f of foes) {
      const off = Math.max(0, ...(r.moves ?? []).map((m) => MOVES[m.id]).filter((mv) => mv && !mv.unsupported && mv.cls !== 'status').map((mv) => typeEffectiveness(mv.type, f.types ?? [])))
      const def = Math.max(1, ...(f.types ?? []).map((t) => typeEffectiveness(t, r.types ?? [])))
      s += off * 20 - def * 14
    }
    return s
  }

  const evalEntryPlan = (picks) => {
    const sim = structuredClone(state)
    sim.rng.s = (((state.turn ?? 0) + 1) * 4999 + 31) >>> 0
    if (sim.phase !== 'replace' || !(sim.pending ?? []).some((p) => p.side === side)) {
      sim.phase = 'replace'
      sim.pending = slots.map((p) => ({ side, slot: p.slot }))
    }
    const otherPending = (sim.pending ?? []).filter((p) => p.side === enemy)
    const otherReplaces = otherPending.length ? replacementCommands({ ...sim, pending: otherPending }) : []
    try {
      stepMut(sim, [...picks.map((pk) => ({ replace: { side, uid: pk.uid, pos: pk.pos } })), ...otherReplaces])
    } catch {
      return -Infinity
    }

    const simFoes = activeOf(sim, enemy).filter((f) => !f.fainted)
    let entryRisk = 0
    for (const pk of picks) {
      const mon = findCombatant(sim, pk.uid)
      if (!mon || mon.fainted) return -900
      const inc = incoming(sim, mon.uid, 'stay')
      const takeMax = inc.worst?.max ?? 0
      const fastestKo = simFoes.some((f) => {
        if (!actsBefore(sim, mon, f, 0)) return false
        return (mon.moves ?? []).some((m) => {
          const pv = previewMove(sim, mon.uid, { move: m.id, target: f.uid }, 'stay')
          return (pv.expected?.min ?? 0) >= f.hp && !pv.outOfReach
        })
      })
      if (takeMax >= mon.hp && !fastestKo) entryRisk -= 140
      else entryRisk -= (takeMax / Math.max(1, mon.maxHp)) * 45
    }

    if (!sim.over && sim.phase === 'command') {
      try {
        stepMut(sim, [...roleRolloutCommands(sim, cfg, w, side), ...commandsForSide(sim, enemy)])
        for (let k = 0; k < 2 && sim.phase === 'replace' && !sim.over; k++) stepMut(sim, replacementCommands(sim))
      } catch {
        /* partial turn stops cleanly */
      }
    }
    if (!sim.over) {
      for (const pk of picks) {
        const mon = findCombatant(sim, pk.uid)
        if (!mon || mon.fainted) { entryRisk -= 160; continue }
        const inc2 = incoming(sim, mon.uid, 'stay')
        if ((inc2.worst?.max ?? 0) >= mon.hp) entryRisk -= 90
      }
    }
    const partnerHasFront = livingActive.some((a) => ['tank', 'support'].includes(rolesForMember(cfg, a.uid, a).primary))
    const entryRoleBonus = livingActive.length && picks.some((pk) => partnerHasFront !== ['tank', 'support'].includes(rolesForMember(cfg, pk.uid, findCombatant(sim, pk.uid)).primary)) ? 22 : 0
    return evaluateTactical(sim, cfg, w, side) + entryRisk + entryRoleBonus
  }

  if (slots.length === 1 || reserves.length === 1) {
    let bestPicks = null, bestVal = -Infinity
    const sorted = [...reserves].sort((a, b) => preScoreReserve(b, livingActive) - preScoreReserve(a, livingActive)).slice(0, 6)
    for (const r of sorted) {
      const pos = planReplacementPlacement(state, r.uid, slots[0].slot, cfg, [], side)
      const picks = [{ uid: r.uid, pos }]
      const v = evalEntryPlan(picks)
      if (v > bestVal) { bestVal = v; bestPicks = picks }
    }
    return bestPicks ?? [{ uid: reserves[0].uid, pos: planReplacementPlacement(state, reserves[0].uid, slots[0].slot, cfg, [], side) }]
  }

  const sorted = [...reserves].sort((a, b) => preScoreReserve(b, livingActive) - preScoreReserve(a, livingActive)).slice(0, 4)
  let bestPicks = null, bestVal = -Infinity
  for (const r1 of sorted) {
    const pos1 = planReplacementPlacement(state, r1.uid, slots[0].slot, cfg, [], side)
    const withFirst = {
      ...state,
      sides: state.sides.map((sd, sIdx) => sIdx === side
        ? {
            ...sd,
            active: sd.active.map((u, i) => (i === slots[0].slot ? r1.uid : u)),
            team: sd.team.map((m) => (m.uid === r1.uid ? { ...m, pos: pos1 } : m)),
          }
        : sd),
    }
    for (const r2 of sorted) {
      if (r2.uid === r1.uid) continue
      const pos2 = planReplacementPlacement(withFirst, r2.uid, slots[1].slot, cfg, [pos1], side)
      if (pos1.lane === pos2.lane && pos1.col === pos2.col) continue
      const picks = [{ uid: r1.uid, pos: pos1 }, { uid: r2.uid, pos: pos2 }]
      const v = evalEntryPlan(picks)
      if (v > bestVal) { bestVal = v; bestPicks = picks }
    }
  }
  if (bestPicks) return bestPicks
  const p1 = planReplacementPlacement(state, reserves[0].uid, slots[0].slot, cfg, [], side)
  const p2 = planReplacementPlacement(state, reserves[1].uid, slots[1].slot, cfg, [p1], side)
  return [{ uid: reserves[0].uid, pos: p1 }, { uid: reserves[1].uid, pos: p2 }]
}
