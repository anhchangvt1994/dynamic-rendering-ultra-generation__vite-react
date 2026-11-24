import { AURA, moveVisual } from './moveVisuals.mjs'
import { TYPE_COLOR } from './moveVisuals.mjs'

const DEFAULT_LOOK = { id: 'aura', type: 'normal', color: TYPE_COLOR.normal, n: 12, rays: 6, spin: 1, wobble: 0.5, thick: 1, tail: 0.4, turns: 2, hue: 0, ease: 'out', arc: 1, glow: 1, seed: 7, cast: 'orbit', path: 'none', impact: 'glitter' }

/** The look a beat plays, and which phase of it: always from engine beats, never from the UI. */
export function lookOf(beat) {
  const move = beat.move ?? beat.moveId
  const phase = beat.kind === 'cast' ? 'cast' : beat.kind === 'travel' ? 'travel' : 'impact'
  if (beat.kind === 'impact' || beat.kind === 'cast' || beat.kind === 'travel') {
    const look = move ? moveVisual(move) : null
    if (look) return { look, phase }
  }
  const key = beat.kind === 'aura' ? beat.aura : beat.kind === 'heal' ? 'heal' : beat.kind === 'boost' ? (beat.stages > 0 ? 'up' : 'down') : beat.status
  const aura = AURA[key]
  if (!aura) return null
  return { look: { ...DEFAULT_LOOK, id: `aura-${key}`, color: aura.color, cast: aura.cast, impact: aura.impact, seed: key.length * 131 }, phase: 'impact' }
}

export const PHASED = new Set(['cast', 'travel', 'impact', 'status', 'heal', 'boost', 'aura'])

/** The beats of a turn as drawable jobs: a beat of a move that carries its id keeps it for the whole move. */
export function jobsOf(beats) {
  let moveId = null
  const jobs = []
  for (const b of beats) {
    if (b.kind === 'cast') moveId = b.move ?? null
    if (!PHASED.has(b.kind)) continue
    const beat = b.kind === 'travel' || b.kind === 'impact' ? { ...b, move: b.move ?? moveId } : b
    const r = lookOf(beat)
    if (r) jobs.push({ beat, look: r.look, phase: r.phase, at: b.at, dur: Math.max(0.12, b.dur) })
  }
  return jobs
}

/** The banner that announces a move: from the acting side, with who and what. */
export function bannersOf(beats, nameOfUid, moveName, speciesOfUid) {
  return beats.filter((b) => b.kind === 'cast' && b.uid && (b.move ?? null)).map((b) => ({
    at: b.at,
    dur: 1.1,
    uid: b.uid,
    side: b.cell?.side ?? 0,
    move: b.move,
    moveName: moveName(b.move),
    name: nameOfUid(b.uid),
    species: speciesOfUid(b.uid),
    type: b.type,
  }))
}
