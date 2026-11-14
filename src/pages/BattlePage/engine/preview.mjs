import { MOVES } from '../data/battle-data.mjs'
import { hitChance } from './accuracy.mjs'
import { STEP_COST, energyCost } from './constants.mjs'
import { typeEffectiveness } from './damage.mjs'
import { distance, lineTarget, spatialFactors } from './grid.mjs'
import { calcDamage, getMove, movePriority } from './move.mjs'
import { effectiveSpeed } from './order.mjs'
import { activeOf, allActive, findCombatant } from './state.mjs'
import { legalCommands } from './turn.mjs'

const DIRS = { stay: [0, 0], up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const cellAfter = (c, dir) => ({ lane: c.pos.lane + DIRS[dir][0], col: c.pos.col + DIRS[dir][1] })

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
  const stepCost = dir === 'stay' ? 0 : STEP_COST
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
  }
  if (move.unsupported) {
    out.note = 'Chưa hỗ trợ'
    return out
  }
  if (target && move.cls !== 'status') {
    const sp = spatialFactors(move, moved, target, { aim: target.pos })
    out.dmgFactor = sp.dmg / 4096
    out.accFactor = sp.acc / 4096
    out.outOfReach = sp.outOfReach
    out.effectiveness = move.struggle ? 1 : typeEffectiveness(move.type, target.types)
    out.accuracy = move.ohko ? Math.max(0, 30 + c.level - target.level) : hitChance(move, moved, target, sp.acc, state)
    if (move.ohko) out.expected = { min: target.hp, max: target.hp }
    else if (move.fixed != null) {
      const v = move.fixed === 'level' ? c.level : move.fixed
      out.expected = { min: v, max: v }
    } else if (out.effectiveness > 0) {
      const at = (rand) => calcDamage(state, moved, move, target, sp, { crit: false, rand })
      const [lo, hi] = move.multihit ?? [1, 1]
      out.expected = { min: at(15) * lo, max: at(0) * hi }
    } else out.expected = { min: 0, max: 0 }
    if (out.effectiveness === 0) out.note = 'Vô hiệu'
    else if (out.outOfReach) out.note = 'Ngoài tầm — cần tiến'
    else if (out.effectiveness > 1) out.note = out.dmgFactor < 1 ? `Gấp đôi · ×${out.dmgFactor.toFixed(2)} vì xa` : 'Gấp đôi'
    else if (out.effectiveness < 1) out.note = 'Yếu'
    else if (out.dmgFactor !== 1) out.note = `×${out.dmgFactor.toFixed(2)} ${out.dmgFactor < 1 ? 'vì xa' : 'vì gần'}`
  } else if (target && move.acc !== true) out.accuracy = hitChance(move, moved, target, 4096, state)
  if (!out.affordable) out.note = 'Thiếu năng lượng'
  return out
}

/** Straight shots the foes could aim down this Pokémon's lane, and whether stepping `dir` takes it out of their way. */
export function incoming(state, uid, dir = 'stay') {
  const c = findCombatant(state, uid)
  const threats = []
  for (const foe of activeOf(state, 1 - c.side)) {
    for (const u of legalCommands(state, foe.uid).uses) {
      const m = getMove(u.move)
      if (m && !m.unsupported && m.cls !== 'status' && (m.spatial === 'line' || m.spatial === 'long')) threats.push({ foe: foe.uid, move: m.id, lane: c.pos.lane })
    }
  }
  const after = cellAfter(c, dir)
  // the shot flies down the lane we stand in now; anyone left in it (an ally) still takes it
  const stays = after.lane === c.pos.lane || activeOf(state, c.side).some((m) => m.uid !== uid && m.pos.lane === c.pos.lane)
  return { threats, dodged: threats.length > 0 && !stays }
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
export function statusChips(c) {
  const chips = []
  for (const [stat, n] of Object.entries(c.boosts)) {
    if (!n) continue
    chips.push({ kind: n > 0 ? 'buff' : 'debuff', label: `${STAT[stat] ?? stat} ${n > 0 ? '+' : '−'}${Math.abs(n)}`, detail: `${n > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(n)} bậc` })
  }
  if (c.status) chips.push({ kind: 'status', label: STATUS[c.status] ?? c.status, detail: STATUS[c.status] ?? c.status })
  if (c.volatile.confusion) chips.push({ kind: 'status', label: 'Rối loạn', detail: `Còn ${c.volatile.confusion} lượt` })
  if (c.volatile.leechSeed) chips.push({ kind: 'status', label: 'Bị gieo hạt', detail: 'Mất 1/8 HP mỗi lượt' })
  if (c.volatile.trap) chips.push({ kind: 'status', label: 'Bị trói', detail: `Còn ${c.volatile.trap} lượt` })
  if (c.volatile.protect) chips.push({ kind: 'buff', label: 'Đang bảo vệ', detail: 'Chặn đòn lượt này' })
  if (c.volatile.focusEnergy) chips.push({ kind: 'buff', label: 'Tập trung', detail: 'Dễ chí mạng hơn' })
  return chips
}

export { MOVES, distance, lineTarget }
