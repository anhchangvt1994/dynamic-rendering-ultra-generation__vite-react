import { MOVES } from '../data/battle-data.mjs'
import { STRUGGLE } from '../engine/move.mjs'
import { BOOST_FX, effectFor, HEAL_FX, ramp, STATUS_FX } from './moveFx.mjs'

export const MAX_TURN_SECONDS = 12

/** Events that carry no picture of their own. */
export const IGNORED = new Set(['turnEnd', 'energy', 'unsupported', 'needReplacement'])
/** Everything the engine can emit that choreo turns into beats. */
export const HANDLED = new Set([
  'turn', 'step', 'move', 'miss', 'damage', 'status', 'cure', 'boost', 'heal', 'faint', 'weather', 'weatherEnd', 'terrain', 'terrainEnd',
  'field', 'switchIn', 'over', 'noEnergy', 'immune', 'protect', 'charge', 'fail', 'cant', 'confusedHit', 'volatile', 'item',
])

const STAT = { atk: 'Công', def: 'Thủ', spa: 'Công đặc biệt', spd: 'Thủ đặc biệt', spe: 'Tốc độ', acc: 'Chính xác', eva: 'Né tránh' }
const STATUS = { brn: 'bị bỏng', par: 'bị tê liệt', psn: 'bị nhiễm độc', tox: 'bị nhiễm độc nặng', slp: 'ngủ thiếp đi', frz: 'bị đóng băng' }
const CURED = { brn: 'hết bỏng', par: 'hết tê liệt', psn: 'hết nhiễm độc', tox: 'hết nhiễm độc', slp: 'tỉnh dậy', frz: 'tan băng', confusion: 'hết rối loạn' }
const WEATHER = { sun: 'Nắng gắt', rain: 'Trời mưa', sand: 'Bão cát', snow: 'Tuyết rơi' }
const TERRAIN = { electric: 'Sân điện', grassy: 'Sân cỏ', misty: 'Sân sương mù', psychic: 'Sân tâm linh' }
const CANT = {
  sleep: 'đang ngủ say', frozen: 'đang bị đóng băng', flinch: 'chùn bước', paralysis: 'tê liệt, không cử động được', recharge: 'đang nạp lại sức',
}
const MISS = { accuracy: 'Trượt!', dodged: 'Trượt vì đã né sang bên!', outOfReach: 'Ngoài tầm — phải tiến lên trước!', protect: 'Bị chặn lại!', ohko: 'Không thể trúng!', terrain: 'Sân tâm linh chặn đòn ưu tiên!', noTarget: 'Không có mục tiêu!' }

const T = { cast: 0.5, text: 0.9, step: 0.35, impact: 0.55, faint: 0.8, status: 0.7, tick: 0.45, gap: 0.12 }

/** The Vietnamese line for one event (null when it needs no words). */
export function textFor(e, ctx = {}) {
  const name = (uid) => ctx.nameOf?.(uid) ?? uid
  const mv = (id) => (id === 'struggle' ? STRUGGLE.name : (ctx.moveName?.(id) ?? MOVES[id]?.name ?? id))
  switch (e.t) {
    case 'move': return `${name(e.uid)} dùng ${mv(e.move)}!`
    case 'miss': return MISS[e.reason] ?? 'Trượt!'
    case 'immune': return `Không có tác dụng với ${name(e.uid)}…`
    case 'protect': return `${name(e.uid)} được bảo vệ!`
    case 'noEnergy': return `${name(e.uid)} hết năng lượng — dùng Struggle!`
    case 'charge': return `${name(e.uid)} đang tích lực…`
    case 'fail': return 'Nhưng thất bại!'
    case 'cant': return `${name(e.uid)} ${CANT[e.reason] ?? 'không thể hành động'}!`
    case 'confusedHit': return `${name(e.uid)} rối loạn và tự đánh mình!`
    case 'status': return `${name(e.uid)} ${STATUS[e.status] ?? e.status}!`
    case 'cure': return `${name(e.uid)} ${CURED[e.status] ?? 'hồi phục'}!`
    case 'volatile': return e.name === 'confusion' ? `${name(e.uid)} bị rối loạn!` : e.name === 'leechseed' ? `${name(e.uid)} bị gieo hạt hút máu!` : null
    case 'boost': return `${STAT[e.stat] ?? e.stat} của ${name(e.uid)} ${e.stages > 0 ? 'tăng' : 'giảm'}${Math.abs(e.stages) > 1 ? ' mạnh' : ''}!`
    case 'heal': return `${name(e.uid)} hồi ${e.amount} HP!`
    case 'faint': return `${name(e.uid)} gục ngã!`
    case 'weather': return `${WEATHER[e.weather] ?? e.weather}!`
    case 'weatherEnd': return `${WEATHER[e.weather] ?? 'Thời tiết'} đã tan.`
    case 'terrain': return `${TERRAIN[e.terrain] ?? e.terrain}!`
    case 'terrainEnd': return `${TERRAIN[e.terrain] ?? 'Địa hình'} đã biến mất.`
    case 'field': return e.on ? `${e.name} bắt đầu có hiệu lực.` : `${e.name} đã hết.`
    case 'item': return e.consumed ? `${name(e.uid)} dùng hết vật phẩm!` : e.popped ? `Bóng bay của ${name(e.uid)} đã vỡ!` : null
    case 'over': return e.winner === 'draw' ? 'Trận hoà!' : e.winner === 0 ? 'Bạn thắng!' : 'Bạn thua…'
    default: return null
  }
}

function effectivenessText(x) {
  if (x === 0) return 'Không có tác dụng…'
  if (x >= 2) return x >= 4 ? 'Cực kỳ hiệu quả! ×4' : 'Rất hiệu quả! ×2'
  if (x < 1) return x <= 0.25 ? 'Rất yếu… ×¼' : 'Không hiệu quả lắm… ×½'
  return null
}

/**
 * Turns an engine event list into a timeline. `ctx = { positions: {uid:{side,lane,col}}, nameOf?, moveName?, moves? }`.
 * A beat is { at, dur, kind, ... } in seconds; the same events always give the same beats.
 */
export function beatsFromEvents(events, ctx = {}) {
  const moves = ctx.moves ?? MOVES
  const pos = Object.fromEntries(Object.entries(ctx.positions ?? {}).map(([k, v]) => [k, { ...v }]))
  const beats = []
  let t = 0
  let cur = null // the move being played: { uid, fx, travelPending, move }
  const at = (uid) => pos[uid] ?? null
  const push = (b) => beats.push({ dur: 0, ...b })
  let pendingSteps = []

  const flushSteps = () => {
    if (!pendingSteps.length) return
    for (const s of pendingSteps) push({ at: t, dur: T.step, kind: 'step', uid: s.uid, dir: s.dir, from: s.from, to: s.to, side: pos[s.uid]?.side })
    t += T.step + T.gap
    pendingSteps = []
  }
  const say = (e, extra = {}) => {
    const text = textFor(e, ctx)
    if (text) push({ at: t, dur: T.text, kind: 'text', text, ...extra })
  }
  const travel = (target) => {
    if (!cur?.travelPending) return
    cur.travelPending = false
    const tr = cur.fx.travel
    if (!tr) return
    push({ at: t, dur: tr.dur, kind: 'travel', uid: cur.uid, target, fx: tr, palette: cur.fx.palette, from: at(cur.uid), to: at(target), type: cur.fx.type })
    t += tr.dur
  }

  for (const e of events) {
    if (e.t === 'step') {
      pendingSteps.push(e)
      if (pos[e.uid]) pos[e.uid] = { ...pos[e.uid], lane: e.to.lane, col: e.to.col }
      continue
    }
    flushSteps()
    switch (e.t) {
      case 'turn':
        cur = null
        push({ at: t, dur: 0.6, kind: 'text', text: `Lượt ${e.n}`, banner: true })
        t += 0.6
        break
      case 'switchIn':
        pos[e.uid] = { side: e.side, lane: e.pos.lane, col: e.pos.col }
        push({ at: t, dur: 0.5, kind: 'switchIn', uid: e.uid, side: e.side, pos: e.pos })
        t += 0.5
        break
      case 'move': {
        const move = e.move === 'struggle' ? STRUGGLE : moves[e.move]
        const fx = effectFor(move ?? STRUGGLE)
        cur = { uid: e.uid, fx, move, travelPending: true, targets: e.targets }
        say(e)
        push({ at: t, dur: T.cast, kind: 'cast', uid: e.uid, fx: fx.cast, palette: fx.palette, cell: at(e.uid), type: fx.type, move: e.move })
        t += T.cast
        break
      }
      case 'damage': {
        if (e.cause) {
          push({ at: t, dur: T.tick, kind: 'tick', uid: e.uid, hp: { uid: e.uid, delta: -e.amount }, cause: e.cause, shake: 1 })
          t += T.tick
          break
        }
        travel(e.uid)
        const fx = cur?.fx
        const crit = Boolean(e.crit)
        push({
          at: t, dur: T.impact, kind: 'impact', uid: e.by, target: e.uid, fx: fx?.impact ?? null, palette: fx?.palette ?? ramp('#ffffff'), type: fx?.type,
          cell: at(e.uid), hp: { uid: e.uid, delta: -e.amount }, crit, effectiveness: e.effectiveness,
          shake: crit ? 5 : e.effectiveness >= 2 ? 3 : 2, hitStop: crit ? 0.14 : 0.08, flash: crit ? 1 : 0.6,
        })
        t += T.impact
        if (crit) push({ at: t - T.impact, dur: T.text, kind: 'text', text: 'Chí mạng!' })
        const eff = effectivenessText(e.effectiveness)
        if (eff) push({ at: t - T.impact, dur: T.text, kind: 'text', text: eff })
        break
      }
      case 'miss':
        if (cur && cur.uid === e.uid && e.reason !== 'outOfReach' && e.reason !== 'noTarget') travel(e.target)
        push({ at: t, dur: T.text, kind: 'miss', uid: e.uid, target: e.target, reason: e.reason, text: textFor(e, ctx), dir: e.reason === 'dodged' ? 'side' : null })
        t += 0.5
        break
      case 'heal':
        push({ at: t, dur: T.status, kind: 'heal', uid: e.uid, fx: { id: HEAL_FX, dur: 0.9, anchor: 'self' }, hp: { uid: e.uid, delta: e.amount }, cell: at(e.uid) })
        t += T.status
        break
      case 'status':
        push({ at: t, dur: T.status, kind: 'status', uid: e.uid, status: e.status, fx: { id: STATUS_FX[e.status], dur: 1.1, anchor: 'self' }, palette: null, cell: at(e.uid) })
        say(e)
        t += T.status
        break
      case 'cure':
        push({ at: t, dur: T.tick, kind: 'cure', uid: e.uid, status: e.status })
        say(e)
        t += T.tick
        break
      case 'boost':
        travel(e.uid)
        push({ at: t, dur: T.status, kind: 'boost', uid: e.uid, stat: e.stat, stages: e.stages, fx: { id: e.stages > 0 ? BOOST_FX.up : BOOST_FX.down, dur: 0.9, anchor: 'self' }, cell: at(e.uid) })
        say(e)
        t += T.status
        break
      case 'volatile':
        push({ at: t, dur: T.status, kind: 'status', uid: e.uid, status: e.name, fx: STATUS_FX[e.name] ? { id: STATUS_FX[e.name], dur: 1.1, anchor: 'self' } : null, cell: at(e.uid) })
        say(e)
        t += T.status
        break
      case 'faint':
        push({ at: t, dur: T.faint, kind: 'faint', uid: e.uid })
        say(e)
        t += T.faint
        break
      case 'weather':
        push({ at: t, dur: T.status, kind: 'weather', weather: e.weather })
        say(e)
        t += T.status
        break
      case 'weatherEnd':
        push({ at: t, dur: T.tick, kind: 'weather', weather: null })
        say(e)
        t += T.tick
        break
      case 'terrain':
      case 'terrainEnd':
        push({ at: t, dur: T.status, kind: 'terrain', terrain: e.t === 'terrain' ? e.terrain : null })
        say(e)
        t += T.status
        break
      case 'confusedHit':
        say(e)
        push({ at: t, dur: T.tick, kind: 'tick', uid: e.uid, cause: 'confusion', shake: 2 })
        t += T.tick
        break
      case 'over':
        say(e)
        push({ at: t, dur: 1, kind: 'over', winner: e.winner })
        t += 1
        break
      default:
        if (HANDLED.has(e.t)) {
          say(e)
          if (textFor(e, ctx)) t += 0.45
        }
        break
    }
  }
  flushSteps()
  beats.sort((a, b) => a.at - b.at)
  const total = totalDuration(beats)
  if (total > MAX_TURN_SECONDS) {
    const k = MAX_TURN_SECONDS / total
    for (const b of beats) {
      b.at *= k
      b.dur *= k
    }
  }
  return beats
}

export const totalDuration = (beats) => beats.reduce((m, b) => Math.max(m, b.at + b.dur), 0)

/** The beats still to run after time `t`; everything up to then is considered done. */
export const skipTo = (beats, t) => beats.filter((b) => b.at + b.dur > t)
