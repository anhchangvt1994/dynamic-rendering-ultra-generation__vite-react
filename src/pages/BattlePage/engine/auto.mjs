import { MOVES } from '../data/battle-data.mjs'
import { bestReplacement, finalCell, rankCommands } from '../ai/policy.mjs'
import { STEP_TO_DIR, defaultAutoConfig, resolveScript } from '../auto/schema.mjs'
import { cellPreviews } from '../ui/cellPreview.mjs'
import { cellAfterPath, distance, normalizePath } from './grid.mjs'
import { incoming, previewMove } from './preview.mjs'
import { activeOf, findCombatant } from './state.mjs'
import { isSelfTarget, legalCommands } from './turn.mjs'

const cellKey = (c, path) => {
  const p = cellAfterPath(c.pos, normalizePath(path))
  return `${c.side}:${p.lane}:${p.col}`
}

/** True when 1-indexed `nextTurn` satisfies a rule's TurnGate. */
export function turnGateMatches(gate, nextTurn) {
  if (!gate || gate.kind === 'always') return true
  if (gate.kind === 'at') return nextTurn === gate.turn
  if (gate.kind === 'from') return nextTurn >= gate.turn
  if (gate.kind === 'every') {
    const n = Math.max(1, gate.n ?? 1)
    const offset = gate.offset ?? 1
    if (offset === 0) return nextTurn >= n && nextTurn % n === 0
    return nextTurn >= offset && (nextTurn - offset) % n === 0
  }
  return true
}

const hasStatus = (c, which) => {
  if (!c) return false
  if (!which || which === 'any') {
    return Object.keys(c.statuses ?? {}).length > 0 || Boolean(c.volatile?.confusion)
  }
  if (which === 'confusion') return Boolean(c.volatile?.confusion)
  return Boolean(c.statuses?.[which])
}

const hpPct = (c) => (c?.maxHp > 0 ? (c.hp * 100) / c.maxHp : 0)

function isHealMove(m) {
  return Boolean(m && (m.heal || m.official?.category === 'heal'))
}

function isBuffMove(m) {
  if (!m || m.cls !== 'status' || isHealMove(m)) return false
  const e = m.effect ?? {}
  const o = m.official ?? {}
  if (e.weather || e.terrain || e.sideCondition || e.field || e.selfBoosts || e.volatile === 'protect') return true
  if (o.category === 'net-good-stats') return true
  if (e.boosts && Object.values(e.boosts).some((d) => d > 0) && isSelfTarget(m)) return true
  return false
}

function isStatusDisruptMove(m) {
  if (!m || m.cls !== 'status' || isHealMove(m) || isBuffMove(m)) return false
  const e = m.effect ?? {}
  const o = m.official ?? {}
  if (e.status || e.volatile || o.ailment) return true
  if (e.boosts && Object.values(e.boosts).some((d) => d < 0)) return true
  return !isSelfTarget(m)
}

function bestDamageOn(state, uid, moveId, foeUid, legal) {
  const direct = previewMove(state, uid, { move: moveId, target: foeUid }, 'stay')
  let best = direct?.expected?.avg ?? 0
  if (best === 0 && direct?.outOfReach) {
    for (const p of legal.paths) {
      if (!legal.stepUsesFor(p).some((u) => u.move === moveId && u.target === foeUid)) continue
      const pv = previewMove(state, uid, { move: moveId, target: foeUid }, p)
      if ((pv?.expected?.avg ?? 0) > best) best = pv.expected.avg
    }
  }
  return best
}

function pickTarget(state, c, foes, rule, moveId, legal) {
  if (!foes.length) return null
  if (foes.length === 1) return foes[0]
  if (rule === 'lowestHp') return foes.slice().sort((a, b) => hpPct(a) - hpPct(b))[0]
  if (rule === 'maxDmg') {
    const inc = incoming(state, c.uid, 'stay')
    const byFoe = new Map()
    for (const th of inc.threats ?? []) byFoe.set(th.foe, Math.max(byFoe.get(th.foe) ?? 0, th.max ?? 0))
    return foes.slice().sort((a, b) => (byFoe.get(b.uid) ?? 0) - (byFoe.get(a.uid) ?? 0))[0]
  }
  const dmgOf = (foe) => {
    if (moveId) return bestDamageOn(state, c.uid, moveId, foe.uid, legal)
    let best = 0
    for (const u of legal.uses) {
      if (u.target !== foe.uid) continue
      const d = bestDamageOn(state, c.uid, u.move, foe.uid, legal)
      if (d > best) best = d
    }
    return best
  }
  if (rule === 'weakest') return foes.slice().sort((a, b) => dmgOf(b) - dmgOf(a))[0]
  // 'auto': prefer a 1-hit KO, else highest expected damage
  return foes.slice().sort((a, b) => {
    const da = dmgOf(a), db = dmgOf(b)
    const koA = da >= a.hp ? 1 : 0, koB = db >= b.hp ? 1 : 0
    if (koA !== koB) return koB - koA
    return db - da
  })[0]
}

function conditionMatches(cond, state, c, foe, foesAlive) {
  switch (cond.kind) {
    case 'selfHpLt': return hpPct(c) < cond.pct
    case 'selfHpGt': return hpPct(c) > cond.pct
    case 'foeHpLt': return foe ? hpPct(foe) < cond.pct : false
    case 'foeHpGt': return foe ? hpPct(foe) > cond.pct : false
    case 'selfEnergyGe': return (c.energy ?? 0) >= cond.n
    case 'selfStatus': return hasStatus(c, cond.status) === cond.has
    case 'foeStatus': return foe ? hasStatus(foe, cond.status) === cond.has : false
    case 'selfBoostLt': return (c.boosts?.[cond.stat] ?? 0) < cond.stages
    case 'foeBoostGt': return foe ? (foe.boosts?.[cond.stat] ?? 0) > cond.stages : false
    case 'range': return foe ? (cond.value === 'melee' ? distance(c, foe) <= 1 : distance(c, foe) > 1) : false
    case 'foesAlive': return cond.op === 'eq' ? foesAlive === cond.n : foesAlive >= cond.n
    default: return false
  }
}

function resolveUse(state, c, action, foe, legal) {
  const pickMove = (moveId) => {
    const m = MOVES[moveId]
    if (!m) return null
    if (isSelfTarget(m)) return legal.uses.find((u) => u.move === moveId && u.target == null) ?? null
    if (foe) {
      const exact = legal.uses.find((u) => u.move === moveId && u.target === foe.uid)
      if (exact) return exact
    }
    return legal.uses.find((u) => u.move === moveId) ?? null
  }
  if (action.kind === 'move') return pickMove(action.moveId)
  if (action.kind === 'slotMove') {
    const id = c.moves?.[action.index]?.id
    return id ? pickMove(id) : null
  }
  if (action.kind === 'role') {
    const seen = new Set()
    const candidates = []
    for (const u of legal.uses) {
      if (seen.has(u.move)) continue
      seen.add(u.move)
      const m = MOVES[u.move]
      if (!m) continue
      if (action.role === 'heal' && isHealMove(m)) candidates.push(u)
      else if (action.role === 'buff' && isBuffMove(m)) candidates.push(u)
      else if (action.role === 'status' && isStatusDisruptMove(m)) candidates.push(u)
      else if (action.role === 'area' && m.cls !== 'status' && m.spatial === 'area') candidates.push(u)
      else if (action.role === 'strongest' && m.cls !== 'status') candidates.push(u)
    }
    if (!candidates.length) return null
    if (action.role === 'strongest' || action.role === 'area') {
      let best = null, bestScore = -1
      for (const u of candidates) {
        const picked = pickMove(u.move)
        if (!picked) continue
        const score = picked.target ? bestDamageOn(state, c.uid, picked.move, picked.target, legal) : 0
        if (score > bestScore) { bestScore = score; best = picked }
      }
      return best
    }
    return pickMove(candidates[0].move)
  }
  return null
}

function pickOptimalStep(state, c, use, legal, blockedCells) {
  const m = MOVES[use.move]
  const self = !m || m.cls === 'status' || isSelfTarget(m)
  const previews = cellPreviews(state, c.uid, { move: use.move, target: use.target })
  let bestPath = 'stay'
  let bestScore = -Infinity
  for (const cell of previews.values()) {
    const dest = cellKey(c, cell.path)
    if (cell.allyHere || blockedCells.has(dest)) continue
    if (!cell.affordable) continue
    if (!legal.stepUsesFor(cell.path).some((u) => u.move === use.move && u.target === use.target)) continue
    const take = cell.take?.max ?? 0
    const survive = take < c.hp ? 1 : 0
    let score
    if (self) {
      score = survive * 1e5 - take * 10 - (cell.steps > 0 ? 1 : 0)
    } else {
      const avg = cell.deal ? (cell.deal.min + cell.deal.max) * 0.5 : 0
      const canHit = !cell.outOfReach && avg > 0 ? 1 : 0
      score = canHit * 1e6 + survive * 1e4 + (avg - 0.65 * take) - cell.steps * 0.5
    }
    if (score > bestScore) {
      bestScore = score
      bestPath = cell.path.length === 0 ? 'stay' : cell.path.length === 1 ? cell.path[0] : cell.path
    }
  }
  return bestPath
}

function pickStep(state, c, stepChoice, moveMode, use, legal, blockedCells) {
  const mode = stepChoice === 'default' ? moveMode : stepChoice
  if (mode === 'stay') return 'stay'
  if (STEP_TO_DIR[mode]) {
    const dir = STEP_TO_DIR[mode]
    const dest = cellKey(c, [dir])
    if (
      legal.moves.includes(dir)
      && !blockedCells.has(dest)
      && legal.stepUsesFor([dir]).some((u) => u.move === use.move && u.target === use.target)
    ) return dir
    return 'stay'
  }
  return pickOptimalStep(state, c, use, legal, blockedCells)
}

/**
 * Pure deterministic Auto Battle evaluator for side 0.
 * Never mutates `state`, never touches `state.rng`, and always returns legal commands.
 */
export function decideAutoCommands(state, config = defaultAutoConfig(), ctx = {}) {
  const cfg = config ?? defaultAutoConfig()
  const team = state.sides[0]?.team ?? []
  const activeIds = state.sides[0]?.active ?? []
  const foes = activeOf(state, 1).filter((f) => !f.fainted)
  const nextTurn = (state.turn ?? 0) + 1
  const lastSwitched = ctx?.lastSwitched ?? {}

  // Order active allies by Speed descending so the faster Pokémon gets first claim on optimal tiles (S1 parity).
  const active = activeOf(state, 0)
    .filter((c) => !c.fainted)
    .map((c) => ({ c, slot: team.findIndex((m) => m.uid === c.uid) + 1, activeSlot: activeIds.indexOf(c.uid) }))
    .sort((a, b) => ((b.c.stats?.spe ?? 0) - (a.c.stats?.spe ?? 0)) || (a.slot - b.slot))

  const claimedCells = new Set()
  const takenReserves = []
  const commands = []
  const trace = []

  for (const { c, slot, activeSlot } of active) {
    const script = resolveScript(cfg, c.uid, slot)
    const legal = legalCommands(state, c.uid)
    // Exclude cells already claimed by an earlier-decided ally AND cells currently occupied by any other living ally.
    const blockedCells = new Set(claimedCells)
    for (const other of active) if (other.c.uid !== c.uid) blockedCells.add(cellKey(other.c, 'stay'))

    // Fixed move (charging, locked, recharge): only movement is free to pick.
    if (legal.fixed && legal.uses.length > 0) {
      const use = legal.uses[0]
      const move = pickStep(state, c, 'default', script.moveMode, use, legal, blockedCells)
      claimedCells.add(cellKey(c, move))
      commands.push({ uid: c.uid, move, use })
      trace.push({ uid: c.uid, ruleId: null, matched: false, fallback: 'fixed' })
      continue
    }

    let decided = null
    for (const rule of script.rules ?? []) {
      if (rule.enabled === false) continue
      if (!turnGateMatches(rule.turn, nextTurn)) continue

      const actionMoveId = rule.action.kind === 'move'
        ? rule.action.moveId
        : rule.action.kind === 'slotMove'
          ? c.moves?.[rule.action.index]?.id ?? null
          : null
      const foe = pickTarget(state, c, foes, rule.action.target ?? 'auto', actionMoveId, legal)
      if (!(rule.when ?? []).every((cond) => conditionMatches(cond, state, c, foe, foes.length))) continue

      if (rule.action.kind === 'switch') {
        if (lastSwitched[activeSlot] === state.turn) continue // anti-ping-pong across active slot (blocks incoming mon too)
        const avail = legal.switches.filter((u) => !takenReserves.includes(u))
        if (!avail.length) continue
        const pick = rule.action.mode === 'next'
          ? avail[0]
          : (bestReplacement(state, 0, takenReserves) ?? avail[0])
        if (!pick || !avail.includes(pick)) continue
        takenReserves.push(pick)
        claimedCells.add(cellKey(c, 'stay'))
        decided = { cmd: { uid: c.uid, move: 'stay', switch: pick }, ruleId: rule.id }
        break
      }

      const use = resolveUse(state, c, rule.action, foe, legal)
      if (!use) continue
      const move = pickStep(state, c, rule.step ?? 'default', script.moveMode, use, legal, blockedCells)
      claimedCells.add(cellKey(c, move))
      decided = { cmd: { uid: c.uid, move, use }, ruleId: rule.id }
      break
    }

    if (decided) {
      commands.push(decided.cmd)
      trace.push({ uid: c.uid, ruleId: decided.ruleId, matched: true })
      continue
    }

    // Fallback: never stall; respect stay vs optimal and avoid ally cell collisions.
    const ranked = rankCommands(state, c.uid)
    const chosen = script.moveMode === 'stay'
      ? (ranked.find((r) => r.cmd.move === 'stay' && !r.cmd.switch)?.cmd ?? { uid: c.uid, move: 'stay', use: legal.uses[0] })
      : (ranked.find((r) => !r.cmd.switch && !blockedCells.has(finalCell(c, r.cmd.move)))?.cmd ?? { uid: c.uid, move: 'stay', use: legal.uses[0] })
    claimedCells.add(cellKey(c, chosen.move))
    commands.push(chosen)
    trace.push({ uid: c.uid, ruleId: null, matched: false, fallback: script.moveMode })
  }

  return { commands, trace }
}

/** Choose replacement Pokémon for every fainted empty slot on side 0 without duplicates. */
export function decideAutoReplacement(state, pendingSlots, config = defaultAutoConfig()) {
  const mode = config?.replace === 'order' ? 'order' : 'best'
  const activeUids = new Set(state.sides[0]?.active ?? [])
  const reserves = (state.sides[0]?.team ?? []).filter((c) => !c.fainted && !activeUids.has(c.uid)).map((c) => c.uid)
  const picks = []
  const count = Array.isArray(pendingSlots) ? pendingSlots.length : 1
  for (let i = 0; i < count; i++) {
    const avail = reserves.filter((u) => !picks.includes(u))
    if (!avail.length) break
    const chosen = mode === 'order' ? avail[0] : (bestReplacement(state, 0, picks) ?? avail[0])
    if (chosen && avail.includes(chosen)) picks.push(chosen)
    else picks.push(avail[0])
  }
  return picks
}
