import { STAT_STYLE } from './stats.mjs'
import { VOLATILE_TRACKED } from '../engine/watch.mjs'
import { ambientFor } from '../arena/ambient.mjs'

const BODY_KIND = { brn: 'burn', frz: 'freeze', par: 'paralysis', psn: 'poison', tox: 'toxic', slp: 'sleep' }
const PRIORITY = ['frz', 'slp', 'par', 'brn', 'tox', 'psn', 'confusion']
const prio = (id) => { const i = PRIORITY.indexOf(id); return i >= 0 ? i : 99 }

export const FIELD_EFFECT_IDS = [
  'sun', 'rain', 'sand', 'snow', 'hail',
  'grassy', 'electric', 'misty', 'psychic',
  'trickroom', 'gravity', 'magicRoom', 'wonderRoom',
  'reflect', 'lightscreen', 'auroraveil', 'tailwind',
  'stealthrock', 'spikes', 'toxicspikes', 'stickyweb',
]

const def = (frame, color, { layer = 'over', prim = 'particles', endPrim = 'flipbook', endFrame = 'smoke-puff', gravity = -45, radius = 34 } = {}) => ({
  color,
  frame,
  start: { layer, primitive: 'glyph', params: { frame, color, radius: radius + 6, spin: 2, rings: 2 } },
  loop: { layer, primitive: prim, params: prim === 'glyph' ? { frame, color, radius, spin: 0.9, rings: 1 } : { count: 8, frame, color, accent: '#ffffff', spread: 34, speed: 34, gravity, drag: 0.94, size: [10, 18], life: [0.5, 1.1], stretch: 1, additive: true, seed: frame.length * 17 } },
  end: { layer, primitive: endPrim, params: endPrim === 'shards' ? { kind: 'ice', count: 14, burst: 110, gravity: 220, color, seed: 31 } : { frame: endFrame, size: 74, fps: 24, color } },
})

/** Complete 3-phase (start, loop, end) definitions for every status, tracked volatile and field effect. */
export const PERSISTENT_DEF = {
  // Major statuses (spec §5.6)
  brn: def('flame', '#ff6a24', { gravity: -80 }),
  psn: def('bubble-p', '#ae55df', { gravity: -55 }),
  tox: def('bubble-p', '#7e22ce', { gravity: -65 }),
  par: def('bolt', '#ffe34d', { gravity: 0 }),
  slp: def('zzz', '#83caff', { gravity: -40 }),
  frz: def('frost', '#88e7ff', { prim: 'glyph', endPrim: 'shards', radius: 42 }),
  // Tracked volatiles
  confusion: def('spiral', '#c084fc', { prim: 'glyph', radius: 26 }),
  flinch: def('star', '#fde047', { prim: 'glyph', radius: 24 }),
  trap: def('chain', '#d9a446', { prim: 'glyph', radius: 36 }),
  // Binding moves: each wraps the target in its own element
  wrap: def('chain', '#e2b86a', { prim: 'glyph', radius: 38 }),
  firespin: def('flame', '#ff7a1e', { gravity: -120, radius: 40 }),
  whirlpool: def('droplet', '#3aa8ff', { gravity: 40, radius: 40 }),
  sandtomb: def('dust', '#c9a05a', { gravity: 20, radius: 40 }),
  infestation: def('spark', '#9fd33a', { gravity: 10, radius: 40 }),
  magmastorm: def('ember', '#d92b12', { gravity: -140, radius: 42 }),
  leechseed: def('leaf', '#53c75c', { layer: 'under', prim: 'glyph', radius: 34 }),
  taunt: def('spark', '#ef4444', { prim: 'glyph', radius: 22 }),
  encore: def('star', '#f472b6', { prim: 'glyph', radius: 22 }),
  disable: def('chain', '#94a3b8', { prim: 'glyph', radius: 22 }),
  torment: def('skull', '#a855f7', { prim: 'glyph', radius: 22 }),
  healblock: def('crack', '#f43f5e', { prim: 'glyph', radius: 22 }),
  embargo: def('chain', '#64748b', { prim: 'glyph', radius: 22 }),
  substitute: def('glint', '#e2e8f0', { prim: 'glyph', radius: 38 }),
  aquaring: def('droplet', '#38bdf8', { layer: 'under', prim: 'glyph', radius: 40 }),
  ingrain: def('grass', '#4ade80', { layer: 'under', prim: 'glyph', radius: 38 }),
  nightmare: def('skull', '#6d28d9', { gravity: -30 }),
  curse: def('skull', '#581c87', { gravity: -20 }),
  perishsong: def('spiral', '#e11d48', { prim: 'glyph', radius: 32 }),
  yawn: def('zzz', '#bae6fd', { gravity: -30 }),
  magnetrise: def('bolt', '#60a5fa', { layer: 'under', prim: 'glyph', radius: 36 }),
  telekinesis: def('rune', '#ec4899', { layer: 'under', prim: 'glyph', radius: 36 }),
  focusenergy: def('ember', '#fb923c', { gravity: -90 }),
  // Field effects (spec §5.8)
  rain: def('droplet', '#38bdf8', { gravity: 240 }),
  sun: def('glint', '#fde047', { gravity: 15 }),
  sand: def('dust', '#d4a359', { gravity: 10 }),
  snow: def('frost', '#e0f2fe', { gravity: 60 }),
  hail: def('shard', '#bae6fd', { gravity: 180, endPrim: 'shards' }),
  grassy: def('grass', '#4ade80', { layer: 'under', prim: 'glyph', radius: 120 }),
  electric: def('bolt', '#facc15', { layer: 'under', prim: 'glyph', radius: 120 }),
  misty: def('smoke', '#f9a8d4', { layer: 'under', gravity: -12 }),
  psychic: def('rune-floor', '#c084fc', { layer: 'under', prim: 'glyph', radius: 120 }),
  trickroom: def('rune-floor', '#a855f7', { layer: 'under', prim: 'glyph', radius: 160 }),
  gravity: def('crack', '#94a3b8', { layer: 'under', prim: 'glyph', radius: 140 }),
  magicRoom: def('rune', '#8b5cf6', { layer: 'under', prim: 'glyph', radius: 140 }),
  wonderRoom: def('spiral', '#ec4899', { layer: 'under', prim: 'glyph', radius: 140 }),
  reflect: def('stat-def', '#facc15', { layer: 'under', prim: 'glyph', radius: 64 }),
  lightscreen: def('stat-spd', '#38bdf8', { layer: 'under', prim: 'glyph', radius: 64 }),
  auroraveil: def('frost', '#c4b5fd', { layer: 'under', prim: 'glyph', radius: 68 }),
  tailwind: def('feather', '#7dd3fc', { layer: 'under', gravity: 0 }),
  stealthrock: def('stone-chips', '#9f8764', { layer: 'under', prim: 'glyph', radius: 52 }),
  spikes: def('shard', '#cbd5e1', { layer: 'under', prim: 'glyph', radius: 48 }),
  toxicspikes: def('bubble-p', '#a855f7', { layer: 'under', prim: 'glyph', radius: 48 }),
  stickyweb: def('web', '#cbd5e1', { layer: 'under', prim: 'glyph', radius: 56 }),
}

/** Extract capped persistent statuses (≤ 2), stat rings (≤ 3 + more, ±6 crown/chain) and field effects for living active mons. */
export function persistentState(display, field = {}) {
  const mons = {}
  const activeUids = (display?.active ?? [[], []]).flat()
  for (const uid of activeUids) {
    if (display?.fainted?.[uid]) continue
    const vol = display.volatiles?.[uid] ?? {}
    const raw = [
      ...Object.keys(display.statuses?.[uid] ?? {}),
      ...Object.entries(vol).filter(([k, v]) => Boolean(v) && k !== 'trapBy').map(([k]) => (k === 'trap' && PERSISTENT_DEF[vol.trapBy] ? vol.trapBy : VOLATILE_TRACKED[k] ?? k)),
    ].filter((id) => PERSISTENT_DEF[id])
    const statuses = [...new Set(raw)].sort((a, b) => prio(a) - prio(b)).slice(0, 2)
    const allStats = Object.entries(display.boosts?.[uid] ?? {})
      .filter(([, n]) => n !== 0)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .map(([stat, stages]) => ({ stat, stages, variant: stages >= 6 ? 'crown' : stages <= -6 ? 'chain' : 'normal' }))
    mons[uid] = { statuses, stats: allStats.slice(0, 3), more: Math.max(0, allStats.length - 3) }
  }
  const fList = []
  if (field?.weather && PERSISTENT_DEF[field.weather]) fList.push({ id: field.weather })
  if (field?.terrain && PERSISTENT_DEF[field.terrain]) fList.push({ id: field.terrain })
  if (field?.trickRoom > 0) fList.push({ id: 'trickroom' })
  for (const k of ['gravity', 'magicRoom', 'wonderRoom']) if (field?.[k] > 0) fList.push({ id: k })
  field?.screens?.forEach((bag, side) => { for (const [k, n] of Object.entries(bag ?? {})) if (n > 0 && PERSISTENT_DEF[k]) fList.push({ id: k, side }) })
  field?.tailwind?.forEach((n, side) => { if (n > 0) fList.push({ id: 'tailwind', side }) })
  field?.hazards?.forEach((bag, side) => { for (const [k, n] of Object.entries(bag ?? {})) if (n > 0 && PERSISTENT_DEF[k]) fList.push({ id: k, side, layers: n }) })
  return { mons, field: fList }
}

/** Extract start / trigger / end transition markers from a turn's beats. */
export function transitions(beats) {
  const out = []
  for (const b of beats) {
    if (b.kind === 'status' && b.status) out.push({ t: b.at, uid: b.uid, kind: 'start', what: b.status })
    else if (b.kind === 'cure' && b.status) out.push({ t: b.at, uid: b.uid, kind: 'end', what: b.status })
    else if (b.kind === 'weather') out.push({ t: b.at, field: true, kind: b.weather ? 'start' : 'end', what: b.weather ?? 'weather' })
    else if (b.kind === 'terrain') out.push({ t: b.at, field: true, kind: b.terrain ? 'start' : 'end', what: b.terrain ?? 'terrain' })
    else if (b.kind === 'field' && b.name) out.push({ t: b.at, field: true, side: b.side, kind: b.on ? 'start' : 'end', what: b.name })
    else if (b.kind === 'blocked' && b.reason) out.push({ t: b.at, uid: b.uid, kind: 'trigger', what: b.reason })
  }
  return out
}

/** Build wall-clock loop jobs + beat-clock transition bursts. Low quality or reduced-motion collapses loops to static icon glyphs. */
export function persistentJobs(state, trans = [], { quality = 'high', reduced = false, arena = null, locate = (_p) => ({ x: 320, y: 180 }), positions = {} } = {}) {
  const jobs = []
  const staticMode = reduced || quality === 'low'
  const pt = (uid) => locate(positions[uid] ?? null) ?? { x: 320, y: 180, w: 68, h: 68 }

  for (const [uid, m] of Object.entries(state.mons ?? {})) {
    const at = pt(uid)
    for (const id of m.statuses) {
      const d = PERSISTENT_DEF[id]
      if (!d) continue
      if (staticMode) {
        jobs.push({ layer: 'over', primitive: 'glyph', t0: 0, t1: Infinity, clock: 'wall', params: { frame: d.frame, at: { x: at.x, y: at.y - 24 }, radius: 16, spin: 0, color: d.color, rings: 1, static: true, alpha: 0.9 } })
      } else if (BODY_KIND[id]) {
        // the effect clings to the Pokémon's own silhouette (fire, amber ice, arcs, venom)
        jobs.push({ layer: 'over', primitive: 'body', t0: 0, t1: Infinity, clock: 'wall', params: { kind: BODY_KIND[id], uid, color: d.color, seed: uid.length * 3 + 1 } })
      } else {
        jobs.push({ layer: d.loop.layer, primitive: d.loop.primitive, t0: 0, t1: Infinity, clock: 'wall', params: { ...d.loop.params, at, from: at, to: at } })
      }
    }
    m.stats.forEach((s, i) => {
      const st = STAT_STYLE[s.stat] ?? STAT_STYLE.atk
      const angle = (i / Math.max(1, m.stats.length)) * Math.PI * 2
      const pos = { x: at.x + Math.cos(angle) * 26, y: at.y + 18 + Math.sin(angle) * 10 }
      jobs.push({
        layer: 'under', primitive: 'glyph', t0: 0, t1: Infinity, clock: 'wall',
        params: { frame: `stat-${s.stat}`, at: pos, radius: s.variant === 'normal' ? 12 : 16, spin: staticMode ? 0 : 0.6, color: st.color, rings: s.variant === 'normal' ? 1 : 2, variant: s.variant, static: staticMode, alpha: 0.85 },
      })
    })
  }

  const p0 = locate({ side: 0, lane: 1, col: 1 })
  const p1 = locate({ side: 1, lane: 1, col: 1 })
  const center = p0 && p1 ? { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 } : { x: 320, y: 180 }
  const cells = []
  for (const side of [0, 1]) for (let lane = 0; lane < 3; lane++) for (let col = 0; col < 3; col++) {
    const c = locate({ side, lane, col })
    if (c) cells.push(c)
  }
  const bounds = () => {
    if (!cells.length) return { x: 320, y: 180, w: 640, h: 300 }
    const cw = cells[0].w ?? 68
    const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y)
    const x0 = Math.min(...xs) - cw / 2, x1 = Math.max(...xs) + cw / 2, y0 = Math.min(...ys) - cw / 2, y1 = Math.max(...ys) + cw / 2
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }
  }
  if (!staticMode) for (const a of ambientFor(arena)) jobs.push({ ...a, params: { ...a.params, at: center, from: center, to: center } })
  const HAZARD_PIECES = { stealthrock: (n) => [['stone-chips', '#9f8764', 0.7]], spikes: (n) => Array.from({ length: n }, (_, i) => ['shard', '#cbd5e1', 0.35 + i * 0.0]), toxicspikes: (n) => Array.from({ length: n }, () => ['bubble-p', '#a855f7', 0.36]), stickyweb: () => [['web', '#e5e7eb', 0.9]] }
  for (const f of state.field ?? []) {
    const d = PERSISTENT_DEF[f.id]
    if (!d) continue
    if (HAZARD_PIECES[f.id] && f.side != null && cells.length) {
      // hazards lie on every tile of the side they hurt; more layers show more pieces
      const mine = cells.slice(f.side * 9, f.side * 9 + 9)
      mine.forEach((c, i) => {
        const cw = c.w ?? 68
        HAZARD_PIECES[f.id](f.layers ?? 1).forEach(([frame, color, k], j) => {
          jobs.push({ layer: 'under', primitive: 'glyph', t0: 0, t1: Infinity, clock: 'wall', params: { hazard: f.id, frame, color, at: { x: c.x + (j - ((f.layers ?? 1) - 1) / 2) * cw * 0.26, y: c.y + cw * 0.2 }, radius: cw * k * 0.5, spin: 0, rings: 1, flat: true, static: true, alpha: 0.85, seed: i } })
        })
      })
      continue
    }
    if (!staticMode && f.id === 'grassy' && cells.length) {
      // every tile sprouts its own swaying tuft with flowers and fireflies
      cells.forEach((c, i) => {
        const cw = c.w ?? 68
        jobs.push({ layer: 'under', primitive: 'vfx', t0: 0, t1: Infinity, clock: 'wall', params: { kind: 'grassy', at: { x: c.x, y: c.y + cw * 0.12 }, w: cw * 1.05, h: cw * 0.8, color: d.color, seed: i * 7 + 3 } })
      })
      continue
    }
    if (!staticMode && f.id === 'trickroom') {
      const b = bounds()
      jobs.push({ layer: 'under', primitive: 'vfx', t0: 0, t1: Infinity, clock: 'wall', params: { kind: 'trickroom', at: { x: b.x, y: b.y }, w: b.w * 1.04, h: b.h * 1.3, color: d.color, seed: 9 } })
      continue
    }
    if (!staticMode && f.id === 'rain') {
      const b = bounds()
      jobs.push({ layer: 'over', primitive: 'vfx', t0: 0, t1: Infinity, clock: 'wall', params: { kind: 'rain', at: { x: b.x, y: b.y }, w: b.w, h: b.h * 1.2, color: d.color, alpha: 0.85, seed: 4 } })
      continue
    }
    const at = f.side === 0 ? (p0 ?? { x: 180, y: 180 }) : f.side === 1 ? (p1 ?? { x: 460, y: 180 }) : center
    if (staticMode) {
      jobs.push({ layer: 'under', primitive: 'glyph', t0: 0, t1: Infinity, clock: 'wall', params: { frame: d.frame, at, radius: 36, spin: 0, color: d.color, rings: 1, flat: true, static: true, alpha: 0.45 } })
    } else {
      jobs.push({ layer: d.loop.layer, primitive: d.loop.primitive, t0: 0, t1: Infinity, clock: 'wall', params: { ...d.loop.params, at, from: at, to: at, flat: true } })
    }
  }

  for (const tr of trans) {
    const d = PERSISTENT_DEF[tr.what]
    if (!d) continue
    const spec = tr.kind === 'end' ? d.end : d.start
    const at = tr.uid ? pt(tr.uid) : center
    if (reduced) {
      jobs.push({ layer: 'over', primitive: 'glyph', t0: tr.t, t1: tr.t + 0.9, clock: 'beat', params: { frame: d.frame, at: { x: at.x, y: at.y - (at.h ?? 68) * 0.35 }, radius: 16, spin: 0, color: d.color, rings: 1, static: true, alpha: 0.95 } })
      continue
    }
    jobs.push({ layer: spec.layer, primitive: spec.primitive, t0: tr.t, t1: tr.t + 0.45, clock: 'beat', params: { ...spec.params, at, from: at, to: at } })
    if (tr.uid && tr.kind !== 'end' && !reduced && !BODY_KIND[tr.what]) {
      const cw = at.w ?? 68
      jobs.push({ layer: 'over', primitive: 'vfx', t0: tr.t, t1: tr.t + 1.1, clock: 'beat', params: { kind: 'status', at, w: cw * 1.8, h: cw * 1.8, color: d.color, seed: tr.what.length } })
    }
  }
  return jobs
}
