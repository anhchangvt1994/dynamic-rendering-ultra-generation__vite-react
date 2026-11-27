import { MOVES } from '../data/battle-data.mjs'
import { hitChance } from './accuracy.mjs'
import { DODGE_GRAZE_MAX_PCT, DODGE_STREAK_LIMIT, energyCost } from './constants.mjs'
import { GATE } from './gate.mjs'
import { pathCost, speedTier } from './mobility.mjs'
import { hasStatus } from './statuses.mjs'
import { moveEffectiveness } from './conditions.mjs'
import { cellAfterPath, distance, lineTarget, normalizePath, spatialFactors } from './grid.mjs'
import { calcDamage, getMove, movePriority } from './move.mjs'
import { actsBefore, effectiveSpeed } from './order.mjs'
import { behindInLane, pierceFactor } from './pierce.mjs'
import { guardFor } from './bodyguard.mjs'
import { boostFactor } from './source.mjs'
import { isSelfTarget } from './turn.mjs'
import { SPECIAL } from './special.mjs'
import { activeOf, allActive, findCombatant } from './state.mjs'
import { legalCommands } from './turn.mjs'

const cellAfter = (c, path) => cellAfterPath(c.pos, normalizePath(path))
export { speedTier }

const STAT = { atk: 'Công', def: 'Thủ', spa: 'Công đặc biệt', spd: 'Thủ đặc biệt', spe: 'Tốc độ', acc: 'Chính xác', eva: 'Né tránh' }
const STATUS = { brn: 'Bỏng', par: 'Tê liệt', psn: 'Độc', tox: 'Độc nặng', slp: 'Ngủ', frz: 'Đóng băng' }

/**
 * What using `use` after stepping `dir` would do, worked out with the engine's own damage code.
 * Nothing is rolled: `expected` is the range over the 16 damage rolls (no crit), times the hits for multi-hit moves.
 */
export function previewMove(state, uid, use, dir = 'stay') {
  const c = findCombatant(state, uid)
  const move = getMove(use.move)
  const target = use.target ? findCombatant(state, use.target) : null
  const moved = { ...c, pos: cellAfter(c, dir) }
  const known = c.moves.find((m) => m.id === move.id)
  const cost = move.struggle ? 0 : (known?.energyCost ?? energyCost(move.pp))
  const stepCost = pathCost(state, c, normalizePath(dir))
  const out = {
    move: move.id,
    power: move.power || null,
    accuracy: move.acc,
    effectiveness: 1,
    stab: !move.struggle && c.types.includes(move.type),
    dmgFactor: 1,
    accFactor: 1,
    dodgeable: move.spatial === 'line' || move.spatial === 'long',
    outOfReach: false,
    energyCost: cost,
    energyAfter: c.energy - cost - stepCost,
    affordable: move.struggle || c.energy - stepCost >= cost,
    expected: null,
    hits: move.multihit,
    unsupported: Boolean(move.unsupported),
    note: null,
    tier: speedTier(state, c),
    effects: effectsOf(move, c),
    others: [],
    pierced: false,
  }
  if (move.unsupported) {
    out.note = 'Chưa hỗ trợ'
    return out
  }
  if (target && move.cls !== 'status') {
    const sp = spatialFactors(move, moved, target, { aim: target.pos, from: c.pos })
    out.dmgFactor = sp.dmg / 4096
    out.accFactor = sp.acc / 4096
    out.outOfReach = sp.outOfReach
    out.effectiveness = moveEffectiveness(state, move, target)
    out.accuracy = move.ohko ? Math.max(0, 30 + c.level - target.level) : hitChance(move, moved, target, sp.acc, state)
    if (move.ohko) out.expected = { min: target.hp, max: target.hp }
    else if (move.fixed != null) {
      const v = move.fixed === 'level' ? c.level : move.fixed
      out.expected = { min: v, max: v }
    } else if (out.effectiveness > 0) {
      // a spread move hitting two or more is weakened ×0.75, exactly as the engine decides it
      const spread = SPREAD_TARGETS.has(move.target) && spreadCount(state, c, move) >= 2
      const at = (rand) => calcDamage(state, moved, move, target, sp, { crit: false, rand, spread })
      const [lo, hi] = move.multihit ?? [1, 1]
      out.expected = { min: at(15) * lo, max: at(0) * hi }
    } else out.expected = { min: 0, max: 0 }
    if (out.effectiveness === 0) out.note = 'Vô hiệu'
    else if (out.outOfReach) out.note = 'Ngoài tầm từ đầu lượt — tiến lên lượt này, đánh lượt sau'
    else if (out.effectiveness > 1) out.note = out.dmgFactor < 1 ? `Gấp đôi · ×${out.dmgFactor.toFixed(2)} vì xa` : 'Gấp đôi'
    else if (out.effectiveness < 1) out.note = 'Yếu'
    else if (out.dmgFactor !== 1) out.note = `×${out.dmgFactor.toFixed(2)} ${out.dmgFactor < 1 ? 'vì xa' : 'vì gần'}`
  } else if (target && move.acc !== true) out.accuracy = hitChance(move, moved, target, 4096, state)
  if (target && move.cls !== 'status' && out.expected && !out.outOfReach) {
    out.others = othersHit(state, moved, move, target, c.pos)
    const bodyguard = guardFor(state, moved, target, move)
    const front = bodyguard ?? ((move.spatial === 'line' || move.spatial === 'long') ? lineTarget(state, c, target.pos.lane) : null)
    if (front && front.uid !== target.uid) {
      const spread = SPREAD_TARGETS.has(move.target) && spreadCount(state, c, move) >= 2
      const frontImmune = moveEffectiveness(state, move, front) === 0
      const spFront = spatialFactors(move, moved, front, { aim: front.pos, from: c.pos })
      if (frontImmune) {
        out.others = out.others.filter((o) => o.uid !== front.uid)
        out.expected = { min: 0, max: 0 }
        out.pierced = false
      } else {
        const share = pierceFactor(state, moved, move, front, false)
        const atFront = (rand) => calcDamage(state, moved, move, front, spFront, { crit: false, rand, spread })
        const [lo, hi] = move.multihit ?? [1, 1]
        if (!spFront.outOfReach) {
          const gMin = move.ohko ? front.hp : move.fixed != null ? (move.fixed === 'level' ? moved.level : move.fixed) : atFront(15) * lo
          const gMax = move.ohko ? front.hp : move.fixed != null ? (move.fixed === 'level' ? moved.level : move.fixed) : atFront(0) * hi
          if (bodyguard) {
            const prev = out.others.find((o) => o.uid === front.uid)
            const sum = prev ? { uid: front.uid, min: prev.min + gMin, max: prev.max + gMax, pierce: false } : { uid: front.uid, min: gMin, max: gMax, pierce: false }
            out.others = [sum, ...out.others.filter((o) => o.uid !== front.uid)]
          } else {
            out.others = [{ uid: front.uid, min: gMin, max: gMax, pierce: false }, ...out.others.filter((o) => o.uid !== front.uid)]
          }
        }
        if (move.ohko || move.fixed != null) out.expected = { min: 0, max: 0 }
        else out.expected = { min: Math.floor(out.expected.min * share), max: Math.floor(out.expected.max * share) }
        out.pierced = true
      }
    }
  }
  if (!out.affordable) out.note = 'Thiếu năng lượng'
  return out
}

const SPREAD_TARGETS = new Set(['allAdjacentFoes', 'allAdjacent', 'all', 'foeSide'])
// how many the engine strikes with a spread move (pickTargets): every foe, plus the user's partners for allAdjacent
const spreadCount = (state, user, move) => activeOf(state, 1 - user.side).filter((f) => !f.fainted).length + (move.target === 'allAdjacent' ? activeOf(state, user.side).filter((a) => a.uid !== user.uid && !a.fainted).length : 0)
/** Foes other than the target that the move also reaches: everyone for a spread move, the ones behind for a straight shot (pierce). */
function othersHit(state, user, move, target, from) {
  const range = (t, mul = 1) => {
    const sp = spatialFactors(move, user, t, { aim: t.pos, from })
    if (sp.outOfReach || moveEffectiveness(state, move, t) === 0) return null
    const spread = SPREAD_TARGETS.has(move.target) && spreadCount(state, user, move) >= 2
    const at = (rand) => Math.floor(calcDamage(state, user, move, t, sp, { crit: false, rand, spread }) * mul)
    const [lo, hi] = move.multihit ?? [1, 1]
    return { min: at(15) * lo, max: at(0) * hi }
  }
  const out = []
  const pushShare = (uid, min, max, pierce, ally = false) => {
    const existing = out.find((x) => x.uid === uid && x.pierce === pierce)
    if (existing) { existing.min += min; existing.max += max }
    else out.push({ uid, min, max, pierce, ...(ally ? { ally: true } : {}) })
  }
  if (SPREAD_TARGETS.has(move.target)) {
    for (const t of activeOf(state, target.side)) if (t.uid !== target.uid && !t.fainted) {
      const g = guardFor(state, user, t, move)
      const hit = g ?? t
      const r = range(hit)
      if (r) {
        pushShare(hit.uid, r.min, r.max, false)
        if (g) {
          const share = pierceFactor(state, user, move, g, false)
          const pr = share > 0 ? range(t, share) : null
          if (pr && pr.max > 0) pushShare(t.uid, pr.min, pr.max, true)
        }
      }
    }
    if (move.target === 'allAdjacent') for (const t of activeOf(state, user.side)) if (t.uid !== user.uid && !t.fainted) { const r = range(t); if (r) pushShare(t.uid, r.min, r.max, false, true) }
  } else if ((move.spatial === 'line' || move.spatial === 'long') && !guardFor(state, user, target, move)) {
    const share = pierceFactor(state, user, move, target, false)
    if (share > 0) for (const t of behindInLane(state, target)) { const r = range(t, share); if (r && r.max > 0) pushShare(t.uid, r.min, r.max, true) }
  }
  return out
}

const KEY = { atk: 'atk', def: 'def', spa: 'spa', spd: 'spd', spe: 'spe', accuracy: 'acc', evasion: 'eva' }
/** What a move does besides damage, read from its data (the screen labels it, never recomputes it). */
function effectsOf(move, c) {
  const e = move.effect ?? {}
  const self = isSelfTarget(move)
  const out = []
  for (const [k, n] of Object.entries(e.boosts ?? {})) { const stat = KEY[k] ?? k; out.push({ kind: 'boost', stat, stages: n, factor: boostFactor(stat, n), self }) }
  for (const [k, n] of Object.entries(e.selfBoosts ?? {})) { const stat = KEY[k] ?? k; out.push({ kind: 'boost', stat, stages: n, factor: boostFactor(stat, n), self: true }) }
  if (e.status) out.push({ kind: 'status', status: e.status, self })
  if (e.volatile) out.push({ kind: 'volatile', id: e.volatile, self })
  if (e.weather) out.push({ kind: 'weather', id: e.weather, self: true })
  if (e.terrain) out.push({ kind: 'terrain', id: e.terrain, self: true })
  if (e.pseudoWeather) out.push({ kind: 'field', id: e.pseudoWeather, self: true })
  if (e.sideCondition) out.push({ kind: 'field', id: e.sideCondition, self: true })
  if (e.copyBoosts) out.push({ kind: 'volatile', id: 'copyboosts', self: true })
  if (move.heal) out.push({ kind: 'heal', id: `${move.heal[0]}/${move.heal[1]}`, self })
  if (!out.length && move.cls === 'status' && SPECIAL[move.id]) out.push({ kind: 'volatile', id: move.id, self })
  void c
  return out
}

/** Chance (%) that this Pokémon's walk does not happen this turn, and why; null when nothing holds it. */
function stuckChance(c) {
  if (hasStatus(c, 'slp')) return { chance: 100, reason: 'slp' }
  if (hasStatus(c, 'frz')) return { chance: 100, reason: 'frz' }
  if (hasStatus(c, 'par')) return { chance: GATE.par, reason: 'par' }
  if (c.volatile.flinch) return { chance: GATE.flinchLose, reason: 'flinch' }
  if (c.volatile.trap > 0) return { chance: GATE.trapStep, reason: 'trap' }
  return null
}

/**
 * What the foes can do to this Pokémon if it walks `path`:
 * - threats: straight shots aimed down its lane; dodged: it acts before every one of them and leaves the lane;
 * - worst: the hardest hit any foe move could land in the destination cell (no crit, top roll, every hit of a multi-hit);
 * - stuck: the chance the walk does not happen.
 */
export function incoming(state, uid, path = 'stay') {
  const c = findCombatant(state, uid)
  const after = cellAfter(c, path)
  const moved = { ...c, pos: after, energy: Math.max(0, c.energy - pathCost(state, c, normalizePath(path))) }
  // the shot flies down the lane we stand in now; anyone left in it (an ally) still takes it
  const canDodge = (state.streak?.[c.uid] ?? 0) < DODGE_STREAK_LIMIT
  const lanesLeft = after.lane !== c.pos.lane && !activeOf(state, c.side).some((m) => m.uid !== uid && m.pos.lane === c.pos.lane)
  const threats = []
  let actsFirst = true
  let worst = { foe: null, move: null, max: 0, shield: null }
  for (const foe of activeOf(state, 1 - c.side)) {
    for (const u of legalCommands(state, foe.uid).uses) {
      const m = getMove(u.move)
      if (!m || m.unsupported || m.cls === 'status') continue
      const line = m.spatial === 'line' || m.spatial === 'long'
      const first = actsBefore(state, c, foe, movePriority(state, foe, m))
      const g = guardFor(state, foe, moved, m)
      let grazed = false
      if (line) {
        threats.push({ foe: foe.uid, move: m.id, lane: c.pos.lane })
        if (!first) actsFirst = false
        if (!g && lanesLeft && first && canDodge) grazed = true
      }
      const sp = spatialFactors(m, foe, line && first ? moved : c, { aim: c.pos, from: foe.pos })
      if (sp.outOfReach || m.ohko || moveEffectiveness(state, m, c) === 0) continue
      const lane = line && first ? after.lane : c.pos.lane
      const front = g ?? (!grazed && line ? activeOf(state, c.side).filter((x) => x.uid !== uid && !x.fainted && x.pos.lane === lane && x.pos.col < (line && first ? after.col : c.pos.col)).sort((x, y) => x.pos.col - y.pos.col)[0] ?? null : null)
      let max = m.fixed != null ? (m.fixed === 'level' ? foe.level : m.fixed) : calcDamage(state, foe, m, moved, sp, { crit: false, rand: 0 }) * (m.multihit?.[1] ?? 1)
      if (front) {
        max = m.fixed != null || moveEffectiveness(state, m, front) === 0 ? 0 : Math.floor(max * pierceFactor(state, foe, m, front, false))
      } else if (grazed) {
        max = Math.floor((max * DODGE_GRAZE_MAX_PCT) / 100)
      }
      if (max > worst.max || (!worst.move && max === 0 && front)) worst = { foe: foe.uid, move: m.id, max, shield: front?.uid ?? null }
    }
  }
  worst.max = Math.min(c.hp, worst.max)
  return { threats, dodged: threats.length > 0 && lanesLeft && actsFirst && canDodge, actsFirst, worst, stuck: stuckChance(c) }
}

/** Lanes of `side` that an opposing straight shot could be aimed at (for the red hatching on the field). */
export function threatLanes(state, side) {
  const lanes = new Set()
  for (const c of activeOf(state, side)) if (incoming(state, c.uid, 'stay').threats.length) lanes.add(c.pos.lane)
  return [...lanes].sort()
}

/** Who acts first right now. `moves` ({uid: moveId}) adds priority once the moves are chosen. */
export function initiative(state, moves = {}) {
  const list = allActive(state).map((c) => {
    const move = moves[c.uid] ? getMove(moves[c.uid]) : null
    return { uid: c.uid, priority: move ? movePriority(state, c, move) : 0, speed: effectiveSpeed(state, c) }
  })
  const tr = state.field.trickRoom > 0
  list.sort((a, b) => b.priority - a.priority || (tr ? a.speed - b.speed : b.speed - a.speed) || (a.uid < b.uid ? -1 : 1))
  const reasons = {}
  list.forEach((x, i) => {
    const next = list[i + 1]
    const prev = list[i - 1]
    const other = next ?? prev
    if (!other) return reasons[x.uid] = ''
    if (x.priority !== other.priority) reasons[x.uid] = x.priority > other.priority ? `Ưu tiên ${x.priority > 0 ? '+' : ''}${Math.round(x.priority)}` : 'Ưu tiên thấp hơn'
    else if (x.speed === other.speed) reasons[x.uid] = 'Tốc độ bằng nhau — may rủi'
    else if (tr) reasons[x.uid] = x.speed < other.speed ? 'Trick Room: chậm đánh trước' : 'Trick Room: nhanh đánh sau'
    else reasons[x.uid] = x.speed > other.speed ? `Nhanh hơn ${x.speed - other.speed}` : `Chậm hơn ${other.speed - x.speed}`
  })
  return { order: list.map((x) => x.uid), reasons }
}

/** Small badges for the stat panel: stat stages, major status and volatile conditions. */
const SIDE_CHIP = {
  reflect: ['Reflect', 'Sát thương vật lý vào phe mình giảm ½'],
  lightscreen: ['Light Screen', 'Sát thương đặc biệt vào phe mình giảm ½'],
  auroraveil: ['Aurora Veil', 'Mọi sát thương vào phe mình giảm ½'],
  tailwind: ['Tailwind', 'Tốc độ phe mình ×2'],
  mist: ['Mist', 'Chỉ số không bị đối thủ hạ'],
  safeguard: ['Safeguard', 'Không bị trạng thái bất lợi'],
}
/** Small badges for the stat panel: side conditions (`side`: {reflect: turnsLeft…}), stat stages, statuses and volatiles. */
export function statusChips(c, side = null) {
  const chips = []
  for (const [k, left] of Object.entries(side ?? {})) {
    if (!(left > 0) || !SIDE_CHIP[k]) continue
    chips.push({ kind: 'buff', label: SIDE_CHIP[k][0], detail: `${SIDE_CHIP[k][1]} · còn ${left} lượt` })
  }
  for (const [stat, n] of Object.entries(c.boosts)) {
    if (!n) continue
    const f = +boostFactor(stat, n).toFixed(2)
    chips.push({ kind: n > 0 ? 'buff' : 'debuff', label: `${STAT[stat] ?? stat} ${n > 0 ? '+' : '−'}${Math.abs(n)}`, factor: `×${f}`, detail: `${n > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(n)} bậc · ×${f}` })
  }
  for (const [id, left] of Object.entries(c.statuses ?? {})) chips.push({ kind: 'status', label: STATUS[id] ?? id, detail: left > 1 && left < 9 ? `${STATUS[id] ?? id} · còn ${left - 1} lượt` : STATUS[id] ?? id })
  if (c.volatile.confusion) chips.push({ kind: 'status', label: 'Rối loạn', detail: `Còn ${c.volatile.confusion} lượt` })
  if (c.volatile.leechSeed) chips.push({ kind: 'status', label: 'Bị gieo hạt', detail: 'Mất 1/8 HP mỗi lượt' })
  if (c.volatile.trap) chips.push({ kind: 'status', label: 'Bị trói', detail: `Còn ${c.volatile.trap} lượt` })
  if (c.volatile.protect) chips.push({ kind: 'buff', label: 'Đang bảo vệ', detail: 'Chặn đòn lượt này' })
  if (c.volatile.focusEnergy) chips.push({ kind: 'buff', label: 'Tập trung', detail: 'Dễ chí mạng hơn' })
  return chips
}

export { MOVES, distance, lineTarget }
