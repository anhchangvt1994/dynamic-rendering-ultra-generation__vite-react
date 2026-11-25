import { createPlayer, reducedBeats } from '../fx/player.mjs'
import { VOLATILE_TRACKED } from '../engine/watch.mjs'

/** A small UI mirror, intentionally separate from the authoritative engine state. */
export function snapshotOf(state) {
  const combatants = {}
  for (const side of state.sides) for (const c of side.team) combatants[c.uid] = {
    uid: c.uid, side: c.side, species: c.species, level: c.level, types: [...c.types], name: c.name,
    hp: c.hp, maxHp: c.maxHp, energy: c.energy, fainted: c.fainted, statuses: { ...c.statuses },
    statusTurns: c.statusTurns, boosts: { ...c.boosts }, volatile: { ...c.volatile }, pos: { ...c.pos }, moves: c.moves.map((m) => ({ ...m })),
  }
  return { combatants, active: state.sides.map((s) => [...s.active]), sides: state.sides.map((_, i) => ({ ...(state.field.screens?.[i] ?? {}), ...(state.field.tailwind?.[i] > 0 ? { tailwind: state.field.tailwind[i] } : {}), ...(state.field.mist?.[i] > 0 ? { mist: state.field.mist[i] } : {}), ...(state.field.safeguard?.[i] > 0 ? { safeguard: state.field.safeguard[i] } : {}) })), weather: state.field.weather, weatherTurns: state.field.weatherTurns, terrain: state.field.terrain, terrainTurns: state.field.terrainTurns, turn: state.turn }
}

/** Apply one visible cue to a clone of the display mirror. The engine's `state` is never mutated. */
export function applyBeatToSnapshot(input, beat) {
  const d = { ...input, combatants: Object.fromEntries(Object.entries(input.combatants).map(([id, c]) => [id, { ...c, boosts: { ...c.boosts }, statuses: { ...c.statuses }, volatile: { ...c.volatile }, pos: { ...c.pos } }])), active: input.active.map((s) => [...s]) }
  const c = beat.uid ? d.combatants[beat.uid] : null
  if (beat.hp) {
    const target = d.combatants[beat.hp.uid]
    if (target) target.hp = Math.max(0, Math.min(target.maxHp, target.hp + beat.hp.delta))
  }
  if (beat.kind === 'step' && c) c.pos = { ...beat.to }
  if (beat.kind === 'impact' && c) {
    // attackers do not change here; the hp payload above targets the defender.
  }
  if (beat.kind === 'boost' && c) c.boosts[beat.stat] = Math.max(-6, Math.min(6, c.boosts[beat.stat] + beat.stages))
  if (beat.kind === 'status' && c && ['brn', 'par', 'psn', 'tox', 'slp', 'frz'].includes(beat.status)) c.statuses[beat.status] = 9
  if (beat.kind === 'status' && c && beat.status === 'confusion') c.volatile.confusion = 3
  if (beat.kind === 'cure' && c) {
    delete c.statuses[beat.status]
    if (beat.status === 'confusion') delete c.volatile.confusion
    for (const [key, name] of Object.entries(VOLATILE_TRACKED)) if (name === beat.status) delete c.volatile[key]
  }
  if (beat.kind === 'faint' && c) { c.fainted = true; c.hp = 0 }
  if (beat.kind === 'field' && beat.side != null) {
    d.sides = (d.sides ?? [{}, {}]).map((s, i) => (i === beat.side ? { ...s } : s))
    if (beat.on) d.sides[beat.side][beat.name] = beat.turns ?? (beat.name === 'tailwind' ? 4 : 5)
    else delete d.sides[beat.side][beat.name]
  }
  if (beat.kind === 'weather') d.weather = beat.weather
  if (beat.kind === 'terrain') d.terrain = beat.terrain
  if (beat.kind === 'switchIn' && c) {
    c.pos = { ...beat.pos }
    const active = d.active[beat.side]
    const slot = beat.out ? active.indexOf(beat.out) : active.findIndex((uid) => d.combatants[uid]?.fainted)
    if (slot >= 0) active[slot] = c.uid
  }
  return d
}

/** Deterministic event-to-snapshot replay; returns display state after each started beat. */
export function replayBeats(initial, beats, { reduced = false } = {}) {
  let display = initial
  const frames = []
  for (const beat of reduced ? reducedBeats(beats) : beats) {
    display = applyBeatToSnapshot(display, beat)
    frames.push({ beat, display })
  }
  return frames
}

/** An independent timeline clock (not wired to React): the hook uses this same player contract. */
export const playerFor = (beats, opts) => createPlayer(beats, opts)

/** The per-uid maps the screen components read (hp, pos, boosts…), built from a snapshot; `combatants` stays for positions and fx. */
export function displayModelOf(snapshot) {
  const all = Object.values(snapshot.combatants)
  const by = (f) => Object.fromEntries(all.map((c) => [c.uid, f(c)]))
  return {
    hp: by((c) => c.hp),
    maxHp: by((c) => c.maxHp),
    energy: by((c) => c.energy),
    fainted: by((c) => c.fainted),
    statuses: by((c) => ({ ...c.statuses })),
    boosts: by((c) => ({ ...c.boosts })),
    volatiles: by((c) => ({ ...c.volatile })),
    pos: by((c) => ({ lane: c.pos.lane, col: c.pos.col })),
    active: snapshot.active.map((a) => [...a]),
    weather: snapshot.weather,
    weatherTurns: snapshot.weatherTurns,
    terrain: snapshot.terrain,
    terrainTurns: snapshot.terrainTurns,
    sides: snapshot.sides ?? [{}, {}],
    combatants: snapshot.combatants,
  }
}
