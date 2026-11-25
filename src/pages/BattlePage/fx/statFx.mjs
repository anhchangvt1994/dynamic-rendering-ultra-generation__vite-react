import { STAT_STYLE } from './stats.mjs'
import { numberSize } from './timing.mjs'
import { sourceLabel } from './sourceLabel.mjs'

const SWAP_MOVES = new Set(['power-swap', 'guard-swap', 'heart-swap', 'speed-swap', 'spectral-thief', 'psych-up'])
const CLEAR_MOVES = new Set(['haze', 'clear-smog'])
const STAT_LABEL = { atk: 'Công', def: 'Thủ', spa: 'Công ĐB', spd: 'Thủ ĐB', spe: 'Tốc độ', acc: 'Chính xác', eva: 'Né tránh' }
const STEP_DOWN = { lg: 'md', md: 'sm', sm: 'sm' }

const pointOf = (ctx, uid, cell) => ctx.locate?.(cell ?? ctx.positions?.[uid] ?? null) ?? { x: 320, y: 180, w: 68, h: 68 }

/** Visual jobs for one stat stage change: rising chevrons + stamped emblem on boost; falling broken chevrons + crack on drop. */
export function boostJobs(beat, ctx) {
  const style = STAT_STYLE[beat.stat] ?? STAT_STYLE.atk
  const at = pointOf(ctx, beat.uid, beat.cell)
  const dur = Math.max(1.0, beat.dur ?? 1.0)
  const up = (beat.stages ?? 0) > 0
  const count = Math.max(1, Math.min(3, Math.abs(beat.stages ?? 1)))
  const jobs = [
    {
      layer: 'over', primitive: 'particles', t0: beat.at, t1: beat.at + dur, clock: 'beat',
      params: { count, frame: 'chevron', color: style.color, accent: '#ffffff', from: at, to: at, spread: 28, speed: 55, gravity: up ? -120 : 120, drag: 0.94, size: [16, 22], life: [0.35, 0.55], stretch: 1, additive: up, broken: !up, seed: count * 31 },
    },
    {
      layer: 'over', primitive: 'glyph', t0: beat.at, t1: beat.at + dur, clock: 'beat',
      params: { frame: up ? `stat-${beat.stat}` : 'crack', at: { x: at.x, y: at.y - 34 }, radius: 22, spin: 0, color: style.color, rings: 1 },
    },
  ]
  // Big ink-outlined chevron set-piece: one chevron per stage, rising for buffs and crashing down for drops
  const cw = at.w ?? 68
  jobs.push({ layer: 'over', primitive: 'vfx', t0: beat.at, t1: beat.at + dur, clock: 'beat', params: { kind: 'stat', at: { x: at.x, y: at.y - cw * 0.15 }, w: cw * 1.6, h: cw * 1.9, color: style.color, power: Math.sign(beat.stages ?? 1) * count, seed: count } })
  if (up) {
    jobs.push({ layer: 'under', primitive: 'glyph', t0: beat.at, t1: beat.at + dur, clock: 'beat', params: { frame: 'rune-floor', at, radius: 36, spin: 2.2, color: style.color, rings: 1, flat: true } })
  }
  return jobs
}

/** Visual jobs for stat swaps/steals (flying icons between Pokémon) and Haze/Clear Smog (vanishing in smoke). */
export function swapJobs(beatsOfAct, ctx) {
  const boosts = beatsOfAct.filter((b) => b.kind === 'boost' && b.source?.kind === 'move')
  if (!boosts.length) return []
  const moveId = boosts[0].source.id
  if (CLEAR_MOVES.has(moveId)) {
    const uids = [...new Set(boosts.map((b) => b.uid))]
    return uids.map((uid) => {
      const b = boosts.find((x) => x.uid === uid)
      const at = pointOf(ctx, uid, b.cell)
      return { layer: 'over', primitive: 'flipbook', t0: b.at, t1: b.at + Math.max(0.45, b.dur ?? 0.5), clock: 'beat', params: { frame: 'smoke-puff', at, size: 84, fps: 22, color: '#cbd5e1' } }
    })
  }
  if (SWAP_MOVES.has(moveId)) {
    const uids = [...new Set(boosts.map((b) => b.uid))]
    if (uids.length < 2) return []
    const a = pointOf(ctx, uids[0], boosts.find((x) => x.uid === uids[0]).cell)
    const b = pointOf(ctx, uids[1], boosts.find((x) => x.uid === uids[1]).cell)
    const t0 = boosts[0].at, dur = Math.max(0.45, boosts[0].dur ?? 0.5)
    const color = STAT_STYLE[boosts[0].stat]?.color ?? '#a855e8'
    return [
      { layer: 'over', primitive: 'ribbon', t0, t1: t0 + dur, clock: 'beat', params: { path: 'arc', from: a, to: b, width: 16, frame: 'glint', color, scroll: 3 } },
      { layer: 'over', primitive: 'ribbon', t0, t1: t0 + dur, clock: 'beat', params: { path: 'arc', from: b, to: a, width: 16, frame: 'glint', color, scroll: 3 } },
    ]
  }
  return []
}

function healFrame(beat) {
  const id = beat.source?.id ?? beat.cause ?? ''
  if (id === 'grassy') return 'leaf'
  if (id === 'aquaring') return 'droplet'
  if (id === 'wish') return 'star'
  if (id === 'leftovers' || id === 'blacksludge') return 'crumb'
  if (/berry$/i.test(id)) return 'berry'
  return 'glint'
}

/** Source-themed healing jobs + 300 ms HP tween flag. */
export function healJobs(beat, ctx) {
  const at = pointOf(ctx, beat.uid, beat.cell)
  const dur = Math.max(1.0, beat.dur ?? 1.0)
  const frame = healFrame(beat)
  const cw = at.w ?? 68
  const isDrain = beat.cause === 'drain'
  const jobs = [
    {
      layer: 'over', primitive: 'particles', t0: beat.at, t1: beat.at + dur, clock: 'beat', hpTweenMs: 300,
      params: { count: 16, frame, color: '#4ade80', accent: '#dcfce7', from: at, to: at, spread: 34, speed: 60, gravity: -90, drag: 0.94, size: [12, 20], life: [0.3, 0.55], stretch: 1, additive: true, seed: 13 },
    },
    { layer: 'under', primitive: 'glyph', t0: beat.at, t1: beat.at + dur, clock: 'beat', hpTweenMs: 300, params: { frame: 'rune-floor', at, radius: 38, spin: 1.4, color: '#4ade80', rings: 1, flat: true } },
    { layer: 'over', primitive: 'vfx', t0: beat.at, t1: beat.at + dur, clock: 'beat', hpTweenMs: 300, params: { kind: 'status', at, w: cw * 1.7, h: cw * 1.7, color: '#34d399', seed: 5 } },
  ]
  if (isDrain && beat.fromUid) {
    const from = pointOf(ctx, beat.fromUid)
    jobs.push({ layer: 'over', primitive: 'ribbon', t0: beat.at, t1: beat.at + dur, clock: 'beat', hpTweenMs: 300, params: { path: 'spiral', from, to: at, width: 14, frame: 'glint', color: '#4ade80', scroll: 3 } })
  }
  return jobs
}

/** Source-themed indirect damage (burn, poison, sandstorm, Stealth Rock, recoil…). */
export function tickJobs(beat, ctx) {
  const at = pointOf(ctx, beat.uid, beat.cell)
  const dur = Math.max(0.3, beat.dur ?? 0.45)
  const id = beat.source?.id ?? beat.cause ?? ''
  if (id === 'stealthrock' || id === 'spikes') {
    return [{ layer: 'over', primitive: 'shards', t0: beat.at, t1: beat.at + dur, clock: 'beat', params: { kind: 'rock', count: 10, at, burst: 85, gravity: 200, color: '#9f8764', seed: 19 } }]
  }
  const map = {
    brn: ['flame', '#ff6a24'], burn: ['flame', '#ff6a24'],
    psn: ['bubble-p', '#ae55df'], tox: ['bubble-p', '#9333ea'], poison: ['bubble-p', '#ae55df'],
    sand: ['dust', '#be8a45'], hail: ['shard', '#88e7ff'],
    recoil: ['spark', '#f87171'], lifeorb: ['smoke', '#e11d48'], rockyhelmet: ['spark', '#cbd5e1'],
  }
  const [frame, color] = map[id] ?? ['spark', '#f87171']
  return [{
    layer: 'over', primitive: 'particles', t0: beat.at, t1: beat.at + dur, clock: 'beat',
    params: { count: 12, frame, color, accent: '#ffffff', from: at, to: at, spread: 24, speed: 75, gravity: id === 'brn' || id === 'burn' ? -80 : 60, drag: 0.92, size: [10, 18], life: [0.22, 0.4], stretch: 1.2, additive: true, seed: 23 },
  }]
}

/** Floating numbers for damage, indirect damage, healing, stat changes and misses, stacked 18 px apart within 0.3 s. */
export function numbersOf(beats, { reduced = false } = {}) {
  const out = []
  const recent = new Map()
  const push = (at, uid, text, tone, size, source = null) => {
    const times = recent.get(uid) ?? []
    const stack = times.filter((t) => Math.abs(at - t) < 0.3).length
    times.push(at)
    recent.set(uid, times)
    out.push({ t0: at, t1: at + 1.5, uid, text, tone, size, offsetY: stack ? -18 * stack : 0, static: Boolean(reduced), ...(source ? { source } : {}) })
  }
  for (const b of beats) {
    if (b.kind === 'impact') {
      const amt = Math.abs(b.hp?.delta ?? 0)
      if (amt > 0) push(b.at, b.target, `−${amt}${b.crit ? '!' : ''}`, b.crit ? 'crit' : b.superEffective ? 'super' : 'dmg', numberSize(b.pct ?? amt))
    } else if (b.kind === 'tick') {
      const amt = Math.abs(b.hp?.delta ?? 0)
      if (amt > 0) push(b.at, b.uid, `−${amt}`, 'indirect', STEP_DOWN[numberSize(b.pct ?? amt)], sourceLabel(b.source))
    } else if (b.kind === 'heal') {
      const amt = Math.abs(b.hp?.delta ?? 0)
      if (amt > 0) push(b.at, b.uid, `+${amt}`, 'heal', numberSize(b.pct ?? amt), sourceLabel(b.source))
    } else if (b.kind === 'boost' && b.stat && b.stages) {
      const f = b.factor ? ` · ×${+b.factor.toFixed(2)}` : ''
      const src = b.source && b.source.kind !== 'move' ? sourceLabel(b.source) : null
      push(b.at, b.uid, `${STAT_LABEL[b.stat] ?? b.stat} ${b.stages > 0 ? '+' : '−'}${Math.abs(b.stages)}${f}`, b.stages > 0 ? 'up' : 'down', 'sm', src)
    } else if (b.kind === 'miss') {
      push(b.at, b.target ?? b.uid, b.reason === 'dodged' ? 'Né!' : b.chance != null ? `Trượt · ${b.chance}%` : 'Trượt!', 'miss', 'sm')
    }
  }
  return out
}
