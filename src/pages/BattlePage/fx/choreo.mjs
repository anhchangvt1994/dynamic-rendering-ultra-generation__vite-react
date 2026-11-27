import { MOVES } from '../data/battle-data.mjs'
import { STRUGGLE } from '../engine/move.mjs'
import { effectFor, ramp } from './moveFx.mjs'
import { actOf } from './acts.mjs'
import { sourceLabel } from './sourceLabel.mjs'

export const MAX_TURN_SECONDS = 12

/** Events that carry no picture of their own. */
export const IGNORED = new Set(['turnEnd', 'energy', 'unsupported', 'needReplacement', 'residual', 'statShare'])
/** Everything the engine can emit that choreo turns into beats. */
export const HANDLED = new Set([
  'turn', 'step', 'move', 'miss', 'damage', 'status', 'cure', 'boost', 'heal', 'faint', 'weather', 'weatherEnd', 'terrain', 'terrainEnd',
  'field', 'switchIn', 'over', 'noEnergy', 'immune', 'protect', 'charge', 'fail', 'cant', 'confusedHit', 'volatile', 'item', 'blocked', 'selfHit', 'volatileEnd', 'fieldEnd', 'guard',
])

const STAT = { atk: 'Công', def: 'Thủ', spa: 'Công đặc biệt', spd: 'Thủ đặc biệt', spe: 'Tốc độ', acc: 'Chính xác', eva: 'Né tránh' }
const STATUS = { brn: 'bị bỏng', par: 'bị tê liệt', psn: 'bị nhiễm độc', tox: 'bị nhiễm độc nặng', slp: 'ngủ thiếp đi', frz: 'bị đóng băng' }
const CURED = { brn: 'hết bỏng', par: 'hết tê liệt', psn: 'hết nhiễm độc', tox: 'hết nhiễm độc', slp: 'tỉnh dậy', frz: 'tan băng', confusion: 'hết rối loạn' }
const WEATHER = { sun: 'Nắng gắt', rain: 'Trời mưa', sand: 'Bão cát', snow: 'Tuyết rơi' }
const TERRAIN = { electric: 'Sân điện', grassy: 'Sân cỏ', misty: 'Sân sương mù', psychic: 'Sân tâm linh' }
const CANT = {
  sleep: 'đang ngủ say', frozen: 'đang bị đóng băng', flinch: 'chùn bước', paralysis: 'tê liệt, không cử động được', recharge: 'đang nạp lại sức',
}
// why a Pokémon lost its turn, its step or its move (engine `blocked` event)
const BLOCKED = {
  occupied: 'bị đồng đội chắn đường, đứng lại',
  slp: 'đang ngủ say, mất lượt', frz: 'bị đóng băng, mất lượt', par: 'tê liệt, mất lượt',
  flinch: 'choáng, mất lượt', trap: 'bị trói, mất lượt', recharge: 'đang nạp lại sức, không ra chiêu',
}
const SELF_HIT = { confusion: 'rối loạn', flinch: 'choáng' }
const MISS = { accuracy: 'Trượt!', dodged: 'Trượt vì đã né sang bên!', outOfReach: 'Ngoài tầm từ đầu lượt — phải tiến lên trước!', protect: 'Bị chặn lại!', ohko: 'Không thể trúng!', terrain: 'Sân tâm linh chặn đòn ưu tiên!', noTarget: 'Không có mục tiêu!' }

const T = { cast: 0.6, text: 1.1, step: 0.35, lead: 0.16, impact: 0.75, faint: 0.8, status: 1.1, tick: 0.6, gap: 0.12 }

/** The Vietnamese line for one event (null when it needs no words). */
// Effects as Bulbapedia / the games state them (Gen 9)
const FIELD = { reflect: 'Reflect (5 lượt: sát thương vật lý vào phe mình giảm ½)', lightscreen: 'Light Screen (5 lượt: sát thương đặc biệt vào phe mình giảm ½)', auroraveil: 'Aurora Veil (5 lượt: mọi sát thương vào phe mình giảm ½)', tailwind: 'Tailwind (4 lượt: Tốc độ phe mình ×2)', trickroom: 'Trick Room (5 lượt: Pokémon chậm hơn ra đòn trước)', stealthrock: 'Stealth Rock (đá sắc gây sát thương khi đối thủ vào sân)', spikes: 'Spikes (gai gây sát thương khi đối thủ vào sân)', toxicspikes: 'Toxic Spikes (đối thủ vào sân bị nhiễm độc)', mist: 'Mist (5 lượt: chỉ số phe mình không bị đối thủ hạ)', safeguard: 'Safeguard (5 lượt: phe mình không bị trạng thái bất lợi)', courtchange: 'Court Change (hai phe đổi hiệu ứng sân cho nhau)' }
const VOLATILE = {
  // moves that rewrite stats, types, abilities or boosts: named after the move that did it
  confusion: (n) => `${n} bị rối loạn!`,
  leechseed: (n) => `${n} bị gieo hạt hút máu (mất ⅛ HP mỗi lượt)!`,
  focusenergy: (n) => `${n} tập trung: dễ chí mạng hơn!`,
  haze: (n) => `Mọi thay đổi chỉ số của ${n} bị xoá!`,
  aquaRing: (n) => `${n} được vòng nước bao quanh (hồi 1/16 HP mỗi lượt)!`,
  wish: (n) => `${n} cầu nguyện (lượt sau hồi ½ HP)!`,
  substitute: (n) => `${n} tạo hình nhân thế mạng!`,
  destinybond: (n) => `${n} muốn kéo đối thủ gục ngã cùng!`,
  taunt: (n) => `${n} bị khiêu khích: chỉ dùng được chiêu tấn công!`,
  magnetrise: (n) => `${n} bay lên nhờ từ trường (miễn chiêu hệ Đất)!`,
  lockon: (n) => `${n} đã khoá mục tiêu: đòn sau chắc trúng!`,
  redirect: (n) => `${n} thu hút mọi đòn về phía mình!`,
  imprison: (n) => `${n} phong ấn các chiêu nó biết!`,
  transform: (n) => `${n} biến hình!`,
}
const SELF_LIKE = new Set(['self', 'allySide', 'allyTeam', 'adjacentAllyOrSelf', 'all', 'foeSide', 'allies', 'adjacentAlly'])
const VOLATILE_AURA = { aquaRing: 'heal', wish: 'heal', substitute: 'shield', magnetrise: 'up', focusenergy: 'up', haze: 'field', lockon: 'up', redirect: 'shield' }
const FIELD_AURA = { reflect: 'reflect', lightscreen: 'lightscreen', auroraveil: 'auroraveil', mist: 'shield', safeguard: 'shield', tailwind: 'tailwind', stealthrock: 'hazard', spikes: 'hazard', toxicspikes: 'hazard' }

export function textFor(e, ctx = {}) {
  const name = (uid) => ctx.nameOf?.(uid) ?? uid
  const mv = (id) => (id === 'struggle' ? STRUGGLE.name : (ctx.moveName?.(id) ?? MOVES[id]?.name ?? id))
  switch (e.t) {
    case 'move': return `${name(e.uid)} dùng ${mv(e.move)}!`
    case 'miss': return e.reason === 'accuracy' && e.chance != null ? `Trượt! (độ chính xác ${e.chance}%)` : MISS[e.reason] ?? 'Trượt!'
    case 'immune': return `Không có tác dụng với ${name(e.uid)}…`
    case 'protect': return `${name(e.uid)} được bảo vệ!`
    case 'noEnergy': return `${name(e.uid)} hết năng lượng — dùng Struggle!`
    case 'charge': return `${name(e.uid)} đang tích lực…`
    case 'fail': return 'Nhưng thất bại!'
    case 'selfHit': return e.target === e.uid ? `${name(e.uid)} ${SELF_HIT[e.reason] ?? ''} và tự đánh mình!` : `${name(e.uid)} ${SELF_HIT[e.reason] ?? ''} và đánh nhầm ${name(e.target)}!`
    case 'blocked': return `${name(e.uid)} ${BLOCKED[e.reason] ?? CANT[e.reason] ?? 'không thể hành động'}!`
    case 'guard': return `${name(e.uid)} chắn đòn thay ${name(e.target)}!`
    case 'cant': return `${name(e.uid)} ${CANT[e.reason] ?? 'không thể hành động'}!`
    case 'confusedHit': return `${name(e.uid)} rối loạn và tự đánh mình!`
    case 'status': return `${name(e.uid)} ${STATUS[e.status] ?? e.status}!`
    case 'cure': return `${name(e.uid)} ${CURED[e.status] ?? 'hồi phục'}!`
    case 'volatile': return VOLATILE[e.name] ? VOLATILE[e.name](name(e.uid)) : null
    case 'boost': return `${STAT[e.stat] ?? e.stat} của ${name(e.uid)} ${e.stages > 0 ? 'tăng' : 'giảm'}${Math.abs(e.stages) > 1 ? ' mạnh' : ''}${e.factor ? ` · ×${+e.factor.toFixed(2)}` : ''}${e.source ? ` · ${sourceLabel(e.source)}` : ''}!`
    case 'heal': return `${name(e.uid)} hồi ${e.amount} HP!${e.source && e.source.kind !== 'move' ? ` · ${sourceLabel(e.source)}` : ''}`
    case 'faint': return `${name(e.uid)} gục ngã!`
    case 'weather': return `${WEATHER[e.weather] ?? e.weather}!`
    case 'weatherEnd': return `${WEATHER[e.weather] ?? 'Thời tiết'} đã tan.`
    case 'terrain': return `${TERRAIN[e.terrain] ?? e.terrain}!`
    case 'terrainEnd': return `${TERRAIN[e.terrain] ?? 'Địa hình'} đã biến mất.`
    case 'field': return e.on ? `${FIELD[e.name] ?? e.name} bắt đầu có hiệu lực!` : `${FIELD[e.name] ?? e.name} đã hết.`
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
  const acts = actOf(events)
  let act = 0
  const push = (b) => beats.push({ dur: 0, act, ...b })
  let pendingSteps = []
  let opened = false // before the first turn: the line-up already stands on the field, so its entrance never holds the turn

  const flushSteps = () => {
    if (!pendingSteps.length) return
    const moved = pendingSteps.filter((s) => s.from && s.to && (s.from.lane !== s.to.lane || s.from.col !== s.to.col))
    // a two-cell walk plays its hops one after the other
    const hops = {}
    for (const s of moved) {
      const k = hops[s.uid] ?? 0
      hops[s.uid] = k + 1
      push({ at: t + k * T.step, dur: T.step, act: s.act, kind: 'step', uid: s.uid, dir: s.dir, from: s.from, to: s.to, side: pos[s.uid]?.side })
    }
    // the cast starts while the last hop settles (its CSS tween is ~0.15 s): no idle wait after a step
    if (moved.length) t += (Math.max(...Object.values(hops)) - 1) * T.step + T.lead
    pendingSteps = []
  }
  const say = (e, extra = {}) => {
    const text = textFor(e, ctx)
    if (text) push({ at: t, dur: T.text, kind: 'text', text, ...extra })
  }
  const aura = (uid, key, extra = {}) => {
    if (cur) cur.shown = true
    push({ at: t, dur: T.status, kind: 'aura', uid, aura: key, cell: at(uid), ...extra })
  }
  // a support move that changed something the engine has no event for still shows on who it worked on
  const settle = () => {
    if (!cur || cur.shown || cur.failed || cur.move?.cls !== 'status') return
    const self = SELF_LIKE.has(cur.move.target)
    const on = self ? cur.uid : cur.targets?.[0]
    if (!on || !at(on)) return
    aura(on, 'effect')
    t += T.status
  }
  const travel = (target, missed = false) => {
    if (!cur?.travelPending) return
    cur.travelPending = false
    const tr = cur.fx.travel
    if (!tr) return
    push({ at: t, dur: tr.dur, kind: 'travel', uid: cur.uid, target, fx: tr, palette: cur.fx.palette, from: at(cur.uid), to: at(target), type: cur.fx.type, ...(missed ? { missed: true } : {}) })
    t += tr.dur
  }

  for (const [i, e] of events.entries()) {
    if (e.t === 'step') {
      // a step waits to be flushed with the next beat: it keeps the action it belongs to
      pendingSteps.push({ ...e, act: acts[i] })
      if (pos[e.uid]) pos[e.uid] = { ...pos[e.uid], lane: e.to.lane, col: e.to.col }
      continue
    }
    flushSteps()
    act = acts[i]
    switch (e.t) {
      case 'turn':
        settle()
        cur = null
        // the banner overlays the turn: the first action starts at once
        push({ at: t, dur: 0.6, kind: 'text', text: `Lượt ${e.n}`, banner: true })
        opened = true
        break
      case 'switchIn':
        pos[e.uid] = { side: e.side, lane: e.pos.lane, col: e.pos.col }
        push({ at: t, dur: 0.5, kind: 'switchIn', uid: e.uid, side: e.side, pos: e.pos, ...(e.out ? { out: e.out } : {}) })
        if (opened) t += 0.5
        break
      case 'move': {
        settle()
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
          push({ at: t, dur: T.tick, kind: 'tick', uid: e.uid, hp: { uid: e.uid, delta: -e.amount }, cause: e.cause, source: e.source ?? null, shake: 1 })
          t += T.tick
          break
        }
        travel(e.uid)
        const fx = cur?.fx
        const crit = Boolean(e.crit)
        const maxHp = ctx.maxHp?.[e.uid] ?? 100
        const pct = Math.min(100, Math.round((100 * e.amount) / Math.max(1, maxHp)))
        const superEffective = (e.effectiveness ?? 1) >= 2
        const resisted = (e.effectiveness ?? 1) > 0 && (e.effectiveness ?? 1) < 1
        push({
          at: t, dur: T.impact, kind: 'impact', uid: e.by, target: e.uid, move: cur?.move?.id ?? null, fx: fx?.impact ?? null, palette: fx?.palette ?? ramp('#ffffff'), type: fx?.type,
          cell: at(e.uid), hp: { uid: e.uid, delta: -e.amount }, pct, crit, effectiveness: e.effectiveness, superEffective, resisted,
          pierce: e.reason === 'pierce', shield: e.shield ?? null, source: e.source ?? null,
          shake: crit ? 5 : superEffective ? 3 : 2, hitStop: crit ? 0.14 : superEffective ? 0.1 : 0.08, flash: crit ? 1 : 0.6,
        })
        t += T.impact
        if (crit) push({ at: t - T.impact, dur: T.text, kind: 'text', text: 'Chí mạng!' })
        if (e.grazed) push({ at: t - T.impact, dur: T.text, kind: 'text', text: 'Né sượt!' })
        const eff = effectivenessText(e.effectiveness)
        if (eff) push({ at: t - T.impact, dur: T.text, kind: 'text', text: eff })
        break
      }
      case 'miss':
        // a move that never started (out of reach, nobody to hit) still shows its cast, so the player sees it was tried
        if (e.move && !(cur && cur.uid === e.uid)) {
          settle()
          const move = e.move === 'struggle' ? STRUGGLE : moves[e.move]
          const fx = effectFor(move ?? STRUGGLE)
          cur = { uid: e.uid, fx, move, travelPending: false, targets: [] }
          push({ at: t, dur: T.cast, kind: 'cast', uid: e.uid, fx: fx.cast, palette: fx.palette, cell: at(e.uid), type: fx.type, move: e.move })
          t += T.cast
        }
        if (cur) cur.failed = true
        if (cur && cur.uid === e.uid && e.reason !== 'outOfReach' && e.reason !== 'noTarget') travel(e.target, ['accuracy', 'dodged', 'ohko'].includes(e.reason))
        push({ at: t, dur: T.text, kind: 'miss', uid: e.uid, target: e.target, reason: e.reason, chance: e.chance ?? null, text: textFor(e, ctx), dir: e.reason === 'dodged' ? 'side' : null })
        t += 0.5
        break
      case 'heal':
        if (cur) cur.shown = true
        push({ at: t, dur: T.status, kind: 'heal', uid: e.uid, fx: { id: 'heal', dur: 0.9, anchor: 'self' }, hp: { uid: e.uid, delta: e.amount }, source: e.source ?? null, cell: at(e.uid) })
        say(e)
        t += T.status
        break
      case 'status':
        if (cur) cur.shown = true
        push({ at: t, dur: T.status, kind: 'status', uid: e.uid, status: e.status, fx: { id: e.status, dur: 1.1, anchor: 'self' }, palette: null, cell: at(e.uid) })
        say(e)
        t += T.status
        break
      case 'cure':
        push({ at: t, dur: T.tick, kind: 'cure', uid: e.uid, status: e.status })
        say(e)
        t += T.tick
        break
      case 'volatileEnd':
        push({ at: t, dur: T.tick, kind: 'cure', uid: e.uid, status: e.name, silent: true })
        t += 0.2
        break
      case 'fieldEnd':
        if (e.side != null) push({ at: t, dur: 0, kind: 'field', name: e.name, side: e.side, on: false, silent: true })
        break
      case 'boost':
        if (cur) cur.shown = true
        travel(e.uid)
        push({ at: t, dur: T.status, kind: 'boost', uid: e.uid, stat: e.stat, stages: e.stages, factor: e.factor ?? null, source: e.source ?? null, fx: { id: e.stages > 0 ? 'boostUp' : 'boostDown', dur: 0.9, anchor: 'self' }, cell: at(e.uid) })
        say(e)
        t += T.status
        break
      case 'volatile':
        if (cur) cur.shown = true
        if (e.name?.startsWith('fx:')) {
          const mv = moves[e.name.slice(3)]
          push({ at: t, dur: T.text, kind: 'text', text: `${mv?.name ?? e.name.slice(3)} có hiệu lực!` })
          push({ at: t, dur: T.status, kind: 'aura', uid: e.uid, aura: 'effect', cell: at(e.uid) })
        } else if (VOLATILE_AURA[e.name]) push({ at: t, dur: T.status, kind: 'aura', uid: e.uid, aura: VOLATILE_AURA[e.name], cell: at(e.uid) })
        else push({ at: t, dur: T.status, kind: 'status', uid: e.uid, status: e.name, fx: { id: e.name, dur: 1.1, anchor: 'self' }, cell: at(e.uid) })
        say(e)
        t += T.status
        break
      case 'protect':
        aura(e.uid, 'shield')
        say(e)
        t += T.status
        break
      case 'field': {
        if (e.side != null) push({ at: t, dur: 0, kind: 'field', name: e.name, side: e.side, on: e.on })
        const key = FIELD_AURA[e.name] ?? 'field'
        if (e.on) {
          // a screen or tailwind covers the user's whole side; hazards land on the other side
          const on = Object.entries(pos).filter(([, p]) => p.side === e.side).map(([uid]) => uid)
          for (const uid of on.length ? on : cur ? [cur.uid] : []) aura(uid, key)
          say(e)
          t += T.status
        } else {
          say(e)
          t += 0.45
        }
        break
      }
      case 'fail':
      case 'immune':
        if (cur) cur.failed = true
        say(e)
        t += 0.45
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
      case 'blocked':
        say(e)
        push({ at: t, dur: T.tick, kind: 'blocked', uid: e.uid, what: e.what, reason: e.reason, cell: at(e.uid) })
        t += T.tick
        break
      case 'selfHit':
        say(e)
        push({ at: t, dur: T.tick, kind: 'tick', uid: e.target, cause: e.reason, shake: 2 })
        t += T.tick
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
  settle()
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
