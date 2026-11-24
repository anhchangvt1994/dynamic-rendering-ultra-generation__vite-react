import { MOVES } from '../data/battle-data.mjs'
import { cellAfterPath, legalPaths } from '../engine/grid.mjs'
import { pathCost } from '../engine/mobility.mjs'
import { incoming, previewMove } from '../engine/preview.mjs'
import { activeOf, findCombatant } from '../engine/state.mjs'
import { isSelfTarget, legalCommands } from '../engine/turn.mjs'
import { pathTo } from './fieldView.mjs'

/** One sentence per cell; `{x}` slots are filled by the screen with names. */
export const REASON_TEXT = {
  stuck: '{status}: {chance}% mất cả lượt',
  dodge: 'Bạn nhanh hơn → rời làn kịp, né {move}',
  noDodge: '{foe} nhanh hơn → không kịp né',
  shield: 'Được {ally} che, chỉ nhận phần xuyên',
  outOfReach: 'Ngoài tầm cận chiến từ đầu lượt',
  energy: '⚡ Thiếu năng lượng cho {move}',
  none: '',
}
export const STUCK_LABEL = { slp: 'Ngủ', frz: 'Đóng băng', par: 'Tê liệt', flinch: 'Choáng', trap: 'Bị trói' }

const pct = (n, hp) => (hp > 0 ? Math.max(0, Math.min(100, Math.round((100 * n) / hp))) : 0)
const key = (p) => `${p.lane}:${p.col}`

function reasonOf(cell) {
  if (cell.stuck) return { code: 'stuck', status: STUCK_LABEL[cell.stuck.reason] ?? cell.stuck.reason, chance: cell.stuck.chance }
  if (!cell.affordable) return { code: 'energy', move: cell.moveName }
  if (cell.take.shield) return { code: 'shield', ally: cell.take.shield }
  if (cell.outOfReach) return { code: 'outOfReach' }
  if (cell.threats.length && cell.steps > 0) {
    if (cell.dodged) return { code: 'dodge', move: cell.threats[0].move }
    if (cell.leftLane && !cell.actsFirst) return { code: 'noDodge', foe: cell.threats[0].foe }
  }
  return { code: 'none' }
}

/**
 * Numbers for every cell this Pokémon can end on this turn (the current one included), keyed "lane:col".
 * Everything comes from the engine previews; nothing is recomputed here.
 */
export function cellPreviews(state, uid, { move = null, target = null } = {}) {
  const c = findCombatant(state, uid)
  const out = new Map()
  if (!c) return out
  const foes = activeOf(state, 1 - c.side).filter((f) => !f.fainted)
  const aim = foes.find((f) => f.uid === target) ?? foes[0] ?? null
  const data = move ? MOVES[move] : null
  const self = data ? isSelfTarget(data) : false
  const ends = new Map([[key(c.pos), []]])
  const stuckAll = incoming(state, uid, []).stuck?.chance === 100
  const legal = legalCommands(state, uid)
  if (!stuckAll) for (const p of legalPaths(state, c)) {
    const k = key(cellAfterPath(c.pos, p))
    if (!ends.has(k)) ends.set(k, pathTo(state, uid, cellAfterPath(c.pos, p)))
  }
  for (const [k, path] of ends) {
    const inc = incoming(state, uid, path)
    const pv = move && (aim || self) ? previewMove(state, uid, { move, target: self ? null : aim.uid }, path) : null
    const end = cellAfterPath(c.pos, path)
    const cell = {
      path, steps: path.length, energy: pathCost(state, c, path),
      // a fixed move (charging, locked, recharge) is free: only the walk costs
      affordable: legal.fixed ? c.energy >= pathCost(state, c, path) : pv ? pv.affordable : c.energy >= pathCost(state, c, path),
      target: aim?.uid ?? null,
      deal: !stuckAll && pv?.expected && data?.cls !== 'status' && aim ? { min: pv.expected.min, max: pv.expected.max, pct: pct(pv.expected.max, aim.hp) } : null,
      effects: stuckAll ? [] : pv?.effects ?? [], others: pv?.others ?? [], note: pv?.note ?? null,
      take: { max: inc.worst.max, pct: pct(inc.worst.max, c.hp), move: inc.worst.move, foe: inc.worst.foe, shield: inc.worst.shield ?? null },
      stuck: inc.stuck, blockedAll: stuckAll, allyHere: activeOf(state, c.side).some((m) => m.uid !== uid && m.pos.lane === end.lane && m.pos.col === end.col),
      outOfReach: Boolean(pv?.outOfReach), threats: inc.threats, dodged: inc.dodged, actsFirst: inc.actsFirst, leftLane: end.lane !== c.pos.lane,
      moveName: data?.name ?? move,
    }
    cell.reason = reasonOf(cell)
    out.set(k, cell)
  }
  return out
}
