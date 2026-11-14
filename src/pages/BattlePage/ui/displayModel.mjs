/**
 * A light mirror of the battle for the screen. It starts from a snapshot and moves beat by beat while a turn is
 * replayed, so HP bars fall, Pokémon step and statuses appear in time with the effects. `settle` snaps it to the
 * engine's state; the engine is always the truth.
 */
const clampStage = (n) => Math.min(6, Math.max(-6, n))

export function fromState(state) {
  const all = state.sides.flatMap((s) => s.team)
  const by = (f) => Object.fromEntries(all.map((c) => [c.uid, f(c)]))
  return {
    hp: by((c) => c.hp),
    maxHp: by((c) => c.maxHp),
    energy: by((c) => c.energy),
    fainted: by((c) => c.fainted),
    status: by((c) => c.status),
    boosts: by((c) => ({ ...c.boosts })),
    pos: by((c) => ({ lane: c.pos.lane, col: c.pos.col })),
    active: state.sides.map((s) => [...s.active]),
    weather: state.field.weather,
    terrain: state.field.terrain,
  }
}

export function applyBeat(d, b) {
  const n = { ...d, hp: { ...d.hp }, fainted: { ...d.fainted }, status: { ...d.status }, boosts: { ...d.boosts }, pos: { ...d.pos }, active: d.active.map((a) => [...a]) }
  if (b.hp) n.hp[b.hp.uid] = Math.max(0, Math.min(n.maxHp[b.hp.uid] ?? Infinity, n.hp[b.hp.uid] + b.hp.delta))
  switch (b.kind) {
    case 'step':
      n.pos[b.uid] = { lane: b.to.lane, col: b.to.col }
      break
    case 'faint':
      n.fainted[b.uid] = true
      n.hp[b.uid] = 0
      break
    case 'status':
      if (['brn', 'par', 'psn', 'tox', 'slp', 'frz'].includes(b.status)) n.status[b.uid] = b.status
      break
    case 'cure':
      if (n.status[b.uid] === b.status) n.status[b.uid] = null
      break
    case 'boost':
      n.boosts[b.uid] = { ...n.boosts[b.uid], [b.stat]: clampStage((n.boosts[b.uid]?.[b.stat] ?? 0) + b.stages) }
      break
    case 'weather':
      n.weather = b.weather
      break
    case 'terrain':
      n.terrain = b.terrain
      break
    case 'switchIn': {
      const list = n.active[b.side]
      if (!list.includes(b.uid)) {
        const slot = list.findIndex((u) => n.fainted[u])
        if (slot >= 0) list[slot] = b.uid
      }
      n.pos[b.uid] = { lane: b.pos.lane, col: b.pos.col }
      break
    }
    default:
      break
  }
  return n
}

/** Everything the engine state says, replacing whatever the replay had reached. */
export const settle = (d, state) => ({ ...fromState(state) })
