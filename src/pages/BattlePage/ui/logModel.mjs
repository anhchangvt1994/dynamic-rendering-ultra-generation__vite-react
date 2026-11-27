import { MOVES } from '../data/battle-data.mjs'
import { actOf } from '../fx/acts.mjs'
import { sourceLabel } from '../fx/sourceLabel.mjs'
import { boostFactor } from '../engine/source.mjs'

export const LOG_MAX_TURNS = 200
const STAT = { atk: 'Công', def: 'Thủ', spa: 'Công ĐB', spd: 'Thủ ĐB', spe: 'Tốc độ', acc: 'Chính xác', eva: 'Né tránh' }
const STATUS = { brn: 'Bỏng', par: 'Tê liệt', psn: 'Độc', tox: 'Độc nặng', slp: 'Ngủ', frz: 'Đóng băng', confusion: 'Rối loạn', flinch: 'Choáng' }
const BLOCK = { slp: 'Ngủ', frz: 'Đóng băng', par: 'Tê liệt 50%', flinch: 'Choáng', trap: 'Bị trói 50%', recharge: 'Đang nạp lại sức', occupied: 'Đồng đội chắn ô' }
const MISS = { accuracy: 'Trượt', dodged: 'Bị né', outOfReach: 'Ngoài tầm', protect: 'Bị chặn', ohko: 'Không thể trúng', terrain: 'Sân chặn', noTarget: 'Không có mục tiêu' }
const ARROW = { up: 'tiến', down: 'lùi', left: 'sang trái', right: 'sang phải' }
const factorText = (f) => `×${Number.isInteger(f) ? f : f.toFixed(2).replace(/0$/, '')}`
const moveName = (id) => (id === 'struggle' ? 'Struggle' : MOVES[id]?.name ?? id)

/**
 * Battle-log entries for a turn's events, one per action (in the same split the beat timeline uses), plus one
 * "Cuối lượt" entry per Pokémon for the end-of-turn effects.
 */
export function logEntries(events, { nameOf, sideOf, turn: lastTurn = 0 }) {
  const acts = actOf(events)
  const out = []
  const byAct = new Map()
  const ends = new Map()
  // a replacement batch has no turn event: it belongs to the turn that made it
  let turn = lastTurn
  let residual = false
  let first = { 0: true, 1: true }
  let selfHitPending = null
  const entry = (i, e, uid) => {
    if (residual) {
      if (!ends.has(uid)) { const x = { act: acts[i], turn, side: sideOf(uid), uid, title: 'Cuối lượt', first: false, kind: 'endOfTurn', lines: [] }; ends.set(uid, x); out.push(x) }
      return ends.get(uid)
    }
    let x = byAct.get(acts[i])
    if (!x) {
      const side = sideOf(uid)
      x = { act: acts[i], turn, side, uid, title: nameOf(uid), first: false, kind: 'action', lines: [] }
      byAct.set(acts[i], x)
      out.push(x)
    }
    return x
  }
  for (const [i, e] of events.entries()) {
    if (e.t === 'turn') { turn = e.n; residual = false; first = { 0: true, 1: true }; ends.clear(); continue }
    if (e.t === 'residual') { residual = true; continue }
    switch (e.t) {
      case 'step': entry(i, e, e.uid).lines.push({ icon: '🦶', text: `Đi ${ARROW[e.dir] ?? e.dir} 1 ô` }); break
      case 'guard': entry(i, e, e.uid).lines.push({ icon: '🛡️', text: `${nameOf(e.uid)} chắn đòn thay ${nameOf(e.target)}` }); break
      case 'move': {
        const x = entry(i, e, e.uid)
        x.title = `${nameOf(e.uid)} · ${moveName(e.move)}`
        // "đi trước" when it acted before every foe this turn
        const other = 1 - x.side
        x.first = first[other]
        first[x.side] = false
        break
      }
      case 'blocked': entry(i, e, e.uid).lines.push({ icon: e.what === 'step' ? '⛔' : '⏸️', text: e.what === 'turn' ? 'Mất lượt' : e.what === 'move' ? 'Không ra chiêu' : 'Không đi được', source: BLOCK[e.reason] ?? e.reason }); break
      case 'selfHit': {
        const x = entry(i, e, e.uid)
        x.lines.push({ icon: '💫', text: e.target === e.uid ? `${STATUS[e.reason] ?? e.reason} — tự đánh mình` : `${STATUS[e.reason] ?? e.reason} — đánh nhầm ${nameOf(e.target)}`, value: `−${e.amount}`, tone: 'dmg' })
        selfHitPending = e.target
        break
      }
      case 'miss': if (e.move) { const x = entry(i, e, e.uid); if (!x.lines.length && x.title === nameOf(e.uid)) x.title = `${nameOf(e.uid)} · ${moveName(e.move)}` }
        entry(i, e, e.uid).lines.push({ icon: '💨', text: `${e.target ? `${nameOf(e.target)}: ` : ''}${MISS[e.reason] ?? 'Trượt'}`, source: e.reason === 'accuracy' && e.chance != null ? `độ chính xác ${e.chance}%` : undefined }); break
      case 'damage': {
        if (selfHitPending === e.uid && e.cause) { selfHitPending = null; break }
        if (!e.amount && !e.blocked) break
        const who = e.by && !residual ? e.by : e.uid
        const x = entry(i, e, who)
        const text = e.reason === 'pierce' ? `↳ ${nameOf(e.uid)} (xuyên qua ${nameOf(e.shield)})` : e.by ? nameOf(e.uid) : 'Mất máu'
        x.lines.push({ icon: e.reason === 'pierce' ? '🎯' : '⚔️', text: `${text}${e.grazed ? ' · né sượt' : ''}${e.crit ? ' · chí mạng' : ''}${e.effectiveness > 1 ? ' · hiệu quả' : e.effectiveness > 0 && e.effectiveness < 1 ? ' · kém hiệu quả' : ''}`, value: `−${e.amount}`, tone: 'dmg', source: e.by ? undefined : sourceLabel(e.source) })
        break
      }
      case 'heal': { const x = entry(i, e, residual ? e.uid : (byAct.get(acts[i])?.uid ?? e.uid)); x.lines.push({ icon: '💚', text: x.uid !== e.uid ? `${nameOf(e.uid)} hồi phục` : 'Hồi phục', value: `+${e.amount}`, tone: 'heal', source: sourceLabel(e.source) }); break }
      case 'boost': {
        const actor = residual ? e.uid : (byAct.get(acts[i])?.uid ?? e.uid)
        const x = entry(i, e, actor)
        const who = e.uid === x.uid ? '' : `${nameOf(e.uid)}: `
        x.lines.push({ icon: e.stages > 0 ? '⬆️' : '⬇️', text: `${who}${STAT[e.stat] ?? e.stat} ${e.stages > 0 ? '+' : '−'}${Math.abs(e.stages)}`, value: factorText(e.factor ?? boostFactor(e.stat, e.stages)), tone: e.stages > 0 ? 'up' : 'down', source: e.source?.kind && e.source.kind !== 'move' ? sourceLabel(e.source) : undefined })
        break
      }
      case 'status': entry(i, e, residual ? e.uid : (byAct.get(acts[i])?.uid ?? e.uid)).lines.push({ icon: '☠️', text: `${nameOf(e.uid)} bị ${STATUS[e.status] ?? e.status}`, tone: 'down' }); break
      case 'cure': { const x = entry(i, e, residual ? e.uid : (byAct.get(acts[i])?.uid ?? e.uid)); x.lines.push({ icon: '✨', text: `${x.uid !== e.uid ? `${nameOf(e.uid)}: ` : ''}Hết ${STATUS[e.status] ?? e.status}`, tone: 'up', source: e.source?.kind === 'move' || e.source?.kind === 'item' ? sourceLabel(e.source) : undefined }); break }
      case 'faint': entry(i, e, residual ? e.uid : (byAct.get(acts[i])?.uid ?? e.uid)).lines.push({ icon: '💀', text: `${nameOf(e.uid)} gục ngã`, tone: 'dmg' }); break
      case 'switchIn': {
        if (turn <= 0) break
        // a Pokémon coming in after the end of turn is its own action, not part of "Cuối lượt"
        const was = residual
        residual = false
        entry(i, e, e.uid).lines.push({ icon: '🔄', text: `${nameOf(e.uid)} vào sân` })
        residual = was
        break
      }
      default: break
    }
  }
  return out.filter((x) => x.lines.length || x.kind === 'action')
}

/** Older entries first; turns beyond the last LOG_MAX_TURNS are dropped. */
export function appendLog(log, entries) {
  const all = [...log, ...entries]
  const turns = [...new Set(all.map((x) => x.turn))]
  if (turns.length <= LOG_MAX_TURNS) return all
  const keep = new Set(turns.slice(-LOG_MAX_TURNS))
  return all.filter((x) => keep.has(x.turn))
}

export const filterEntries = (entries, which) => (which === 'mine' ? entries.filter((x) => x.side === 0) : which === 'foe' ? entries.filter((x) => x.side === 1) : entries)

/** Battle-log entry for an inline temporary emergency move replacement (no turn spent). */
export function emergencyMoveEntry({ turn, uid, nameOf, from, to }) {
  return {
    act: -1,
    turn,
    side: 0,
    uid,
    title: `${nameOf(uid)} · Đổi chiêu tạm thời`,
    first: false,
    kind: 'action',
    lines: [{ icon: '🔄', text: `${moveName(from)} → ${moveName(to)}`, source: 'Tạm thời' }],
  }
}
