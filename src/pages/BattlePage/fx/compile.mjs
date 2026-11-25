import { MOVES } from '../data/battle-data.mjs'
import { materialFor } from './materials.mjs'
import { recipeFor } from './recipes/index.mjs'
import { TIMING, shakeFor } from './timing.mjs'
import { boostJobs, healJobs, numbersOf, swapJobs, tickJobs } from './statFx.mjs'

const REDUCED_IMPACT = 0.2

/** Reduced motion: a still glyph marks the change for the beat instead of particles, spinning floors or flying ribbons. */
export function stillMarks(jobs) {
  const seen = new Set()
  const out = []
  for (const j of jobs) {
    const p = j.params ?? {}
    const at = p.at ?? p.to ?? p.from
    if (!at) continue
    const key = `${j.t0}:${Math.round(at.x)}:${Math.round(at.y)}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ layer: 'over', primitive: 'glyph', t0: j.t0, t1: Math.min(j.t1, j.t0 + 0.9), clock: 'beat', params: { frame: typeof p.frame === 'string' && p.frame !== 'chevron' ? p.frame : 'glint', at: { x: at.x, y: at.y - (at.h ?? 68) * 0.35 }, radius: 16, spin: 0, color: p.color ?? '#ffffff', rings: 1, static: true, alpha: 0.95 } })
  }
  return out
}

/** Resolve cell-relative set-piece sizes (wc/hc = multiples of the cell width, dy = vertical offset in cells). */
export function sizeVfx(primitive, params, ref) {
  if (primitive !== 'vfx') return params
  const cw = ref?.w ?? 68
  const out = { ...params }
  if (params.wc != null) out.w = params.wc * cw
  if (params.hc != null) out.h = params.hc * cw
  if (params.padc != null) out.pad = params.padc * cw
  if (params.dy && out.at) out.at = { ...out.at, y: out.at.y + params.dy * cw }
  return out
}

/**
 * Compile engine beats into GPU DrawJobs, camera tracks, floating numbers, sprite CSS tracks, decals and post FX.
 * Pure function — enforces every safety and quality constraint (reduced-motion, ≤ 3 flashes/s, timeScale, zoom width).
 */
export function compile(beats, { positions = {}, locate = (_p) => ({ x: 320, y: 180 }), arena = null, quality = 'high', reduced = false, timeScale = 1, width = 1280 } = {}) {
  const jobs = []
  const camera = []
  const numbers = numbersOf(beats, { reduced })
  const spriteFx = []
  const decals = []
  const postFx = { bloom: { threshold: 0.62, strength: 0.65 }, shock: [], heat: [] }
  const flashTimes = []
  const statCtx = { locate, positions }
  let activeMove = null

  const pt = (cell, uid) => locate(cell ?? positions[uid] ?? null) ?? { x: 320, y: 180, w: 68, h: 68 }
  const canFlash = (at) => {
    if (reduced) return false
    const recent = flashTimes.filter((x) => Math.abs(at - x) < 1).length
    if (recent >= TIMING.flashPerSecond) return false
    flashTimes.push(at)
    return true
  }
  const durOf = (d) => (reduced ? Math.min(REDUCED_IMPACT, d) : d)
  // Group boost beats by act so stat swaps/Haze produce flying transfer ribbons or smoke clears
  const byAct = new Map()
  for (const b of beats) if (b.kind === 'boost') { const list = byAct.get(b.act ?? 0) ?? []; list.push(b); byAct.set(b.act ?? 0, list) }
  for (const list of byAct.values()) jobs.push(...(reduced ? stillMarks(swapJobs(list, statCtx)) : swapJobs(list, statCtx)))

  for (const b of beats) {
    if (b.kind === 'cast') {
      activeMove = b.move ?? activeMove
      if (reduced || timeScale >= 4) continue
      const r = recipeFor(activeMove ?? 'tackle')
      const mat = materialFor(r.material?.type ?? b.type ?? MOVES[activeMove]?.type ?? 'normal', arena)
      const from = pt(b.cell, b.uid)
      const dur = Math.max(0.08, b.dur)
      // Anticipation squash + gentle zoom for S-tier hero moves on wide screens
      spriteFx.push({ uid: b.uid, t0: b.at, t1: b.at + dur * 0.6, scale: [1.04, 0.96] })
      spriteFx.push({ uid: b.uid, t0: b.at + dur * 0.6, t1: b.at + dur, offset: [b.cell?.side === 0 ? 8 : -8, 0] })
      if (r.tier === 'S' && width >= TIMING.zoomMinWidth) {
        camera.push({ t0: b.at, t1: b.at + dur, zoom: Math.min(TIMING.maxZoom, r.camera?.zoom ?? 0.03), focus: from })
      }
      if (r.tileFx === 'telegraph') {
        const tiles = b.tiles?.length ? b.tiles : [b.target ? pt(null, b.target) : from]
        for (const tile of tiles) {
          jobs.push({ layer: 'under', primitive: 'glyph', t0: b.at, t1: b.at + dur, clock: 'beat', params: { frame: 'rune-floor', at: tile, radius: (tile.w ?? 68) * 0.55, spin: 0.6, color: mat.color, rings: 1, flat: true } })
        }
      }
      for (const tr of r.tracks.filter((x) => x.phase === 'cast')) {
        const t0 = b.at + tr.at * dur
        const feet = tr.params?.flat ? { x: from.x, y: from.y + 24 } : from
        jobs.push({ layer: tr.layer ?? 'over', primitive: tr.primitive, t0, t1: t0 + tr.dur * dur, clock: 'beat', params: sizeVfx(tr.primitive, { ...tr.params, color: tr.params.color ?? mat.color, accent: tr.params.accent ?? mat.accent, from, to: from, at: feet }, from) })
      }
    } else if (b.kind === 'travel') {
      if (reduced) continue
      const r = recipeFor(b.move ?? activeMove ?? 'tackle')
      const mat = materialFor(b.type ?? MOVES[r.id]?.type ?? 'normal', arena)
      const from = pt(b.from, b.uid)
      let to = pt(b.to, b.target)
      if (b.missed) {
        // Dodged/missed shot flies past the empty cell
        const dx = to.x - from.x || (b.from?.side === 0 ? 180 : -180)
        const dy = to.y - from.y
        const len = Math.max(1, Math.hypot(dx, dy))
        to = { x: to.x + (dx / len) * 90, y: to.y + (dy / len) * 90 }
      }
      const dur = Math.max(0.1, b.dur)
      for (const tr of r.tracks.filter((x) => x.phase === 'travel')) {
        const t0 = b.at + tr.at * dur
        jobs.push({ layer: tr.layer ?? 'over', primitive: tr.primitive, t0, t1: t0 + tr.dur * dur, clock: 'beat', params: sizeVfx(tr.primitive, { ...tr.params, color: tr.params.color ?? mat.color, accent: tr.params.accent ?? mat.accent, from, to, at: to }, to) })
      }
    } else if (b.kind === 'miss') {
      if (b.reason === 'dodged' && b.target) {
        spriteFx.push({ uid: b.target, t0: b.at - 0.15, t1: b.at + 0.25, afterimage: true })
      }
    } else if (b.kind === 'impact') {
      const r = recipeFor(b.move ?? activeMove ?? 'tackle')
      const mat = materialFor(b.type ?? MOVES[r.id]?.type ?? 'normal', arena)
      const at = pt(b.cell, b.target)
      const from = pt(null, b.uid)
      const dur = durOf(Math.max(0.12, b.dur))
      const scale = b.pierce ? 0.65 : b.resisted ? 0.72 : 1
      const pct = b.pct ?? Math.abs(b.hp?.delta ?? 20)
      for (const tr of r.tracks.filter((x) => x.phase === 'impact')) {
        const t0 = b.at + (reduced ? 0 : tr.at * dur)
        const t1 = reduced ? b.at + dur : t0 + tr.dur * dur
        jobs.push({
          layer: tr.layer ?? 'over', primitive: tr.primitive, t0, t1, clock: 'beat',
          params: sizeVfx(tr.primitive, { ...tr.params, color: b.resisted ? '#94a3b8' : (tr.params.color ?? mat.color), accent: tr.params.accent ?? mat.accent, from, to: at, at, scale, pierce: Boolean(b.pierce), ...(tr.primitive === 'vfx' ? { wc: (tr.params.wc ?? 2) * scale, hc: (tr.params.hc ?? tr.params.wc ?? 2) * scale } : {}) }, at),
        })
      }
      if (!reduced) {
        // Expanding glowing impact ring (Legends: Arceus hit-confirmation punch)
        jobs.push({ layer: 'over', primitive: 'glyph', t0: b.at, t1: b.at + Math.min(0.32, dur), clock: 'beat', params: { frame: 'glint', at, radius: b.crit ? 68 : 48, spin: 4.5, color: b.crit ? '#fde047' : mat.color, rings: 2 } })
      }
      if (!reduced) {
        for (const tr of r.tracks.filter((x) => x.phase === 'after')) {
          const t0 = b.at + dur * 0.55
          jobs.push({ layer: tr.layer ?? 'over', primitive: tr.primitive, t0, t1: b.at + dur, clock: 'beat', params: sizeVfx(tr.primitive, { ...tr.params, color: tr.params.color ?? mat.color, from: at, to: at, at }, at) })
        }
      }
      if (r.decal && quality !== 'low') {
        const decalJob = { layer: 'under', primitive: 'decal', t0: 0, t1: Infinity, clock: 'wall', params: { frame: r.decal, cell: at, color: mat.color, age: 0 } }
        decals.push(decalJob)
        jobs.push(decalJob)
      }
      if (!reduced) {
        const cam = { t0: b.at, t1: b.at + dur, shake: shakeFor(pct) }
        if (b.crit) { cam.slowmo = TIMING.critSlowmo; cam.impactFrame = true }
        if (b.superEffective || (b.effectiveness ?? 1) >= 2) cam.border = mat.color
        if (canFlash(b.at)) cam.flash = { at: b.at, color: mat.color, area: 'local' }
        camera.push(cam)
        postFx.shock.push({ at, r: b.crit ? 130 : 88, t0: b.at, t1: b.at + 0.35 })
        if (mat.particle === 'flame') postFx.heat.push({ at, r: 90, t0: b.at, t1: b.at + 0.6 })
      }
      spriteFx.push({ uid: b.target, t0: b.at, t1: b.at + 0.22, tint: mat.color, shake: reduced ? 0 : Math.min(6, shakeFor(pct)) })
    } else if (b.kind === 'boost') {
      jobs.push(...(reduced ? stillMarks(boostJobs(b, statCtx)).slice(0, 1) : boostJobs(b, statCtx)))
      if (!reduced && b.stages) {
        const up = b.stages > 0
        // buff: sprite rises and glows; drop: sprite sinks and dims
        spriteFx.push({ uid: b.uid, t0: b.at, t1: b.at + Math.max(1, b.dur ?? 1), lift: up ? -10 : 6, glow: up ? '#ffffff' : null, dim: !up })
      }
    } else if (b.kind === 'heal') {
      jobs.push(...(reduced ? stillMarks(healJobs(b, statCtx)).slice(0, 1) : healJobs(b, statCtx)))
      if (!reduced) spriteFx.push({ uid: b.uid, t0: b.at, t1: b.at + Math.max(1, b.dur ?? 1), glow: '#4ade80' })
    } else if (b.kind === 'tick') {
      jobs.push(...(reduced ? stillMarks(tickJobs(b, statCtx)).slice(0, 1) : tickJobs(b, statCtx)))
    }
  }

  return { jobs, camera, numbers, spriteFx, decals, postFx }
}
