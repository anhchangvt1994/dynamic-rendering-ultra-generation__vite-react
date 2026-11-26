import { ENERGY_MAX } from './constants.mjs'
import { createRng } from './rng.mjs'

const BOOSTS = () => ({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 })

/** A Pokémon in battle. Everything is plain data. */
export function makeCombatant(p) {
  const stats = { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100, ...p.stats }
  return {
    uid: p.uid,
    side: p.side ?? 0,
    species: p.species,
    name: p.name ?? null,
    level: p.level ?? 50,
    types: p.types ?? ['normal'],
    legendary: Boolean(p.legendary),
    canEvolve: Boolean(p.canEvolve),
    stats,
    hp: p.hp ?? stats.hp,
    maxHp: stats.hp,
    moves: p.moves ?? [],
    ability: p.ability ?? null,
    build: p.build ?? null,
    item: p.item ?? null,
    itemUsed: false,
    statuses: { ...(p.statuses ?? {}), ...(p.status ? { [p.status]: p.statusLeft ?? 6 } : {}) },
    statusTurns: p.statusTurns ?? 0,
    volatile: p.volatile ?? {},
    boosts: p.boosts ?? BOOSTS(),
    energy: p.energy ?? ENERGY_MAX,
    pos: p.pos ?? { lane: 1, col: 0 },
    fainted: p.fainted ?? false,
  }
}

const MODES = { '1v1': [1, 1], '2v2': [2, 2], '2v1': [2, 1] }

const invalid = (why) => Object.assign(new Error(`mode_invalid: ${why}`), { code: 'mode_invalid' })

const inGrid = (p) => p && Number.isInteger(p.lane) && Number.isInteger(p.col) && p.lane >= 0 && p.lane <= 2 && p.col >= 0 && p.col <= 2

export function createBattle({ seed, mode, sides, terrain = 'grass', weather = null, startCol = 0, opening = null }) {
  const counts = MODES[mode]
  if (!counts) throw invalid(`unknown mode ${mode}`)
  const uids = new Set()
  const built = sides.map((side, i) => {
    if (!side.team?.length) throw invalid(`side ${i} has no Pokémon`)
    for (const c of side.team) {
      if (uids.has(c.uid)) throw invalid(`duplicate uid ${c.uid}`)
      uids.add(c.uid)
    }
    if (mode === '2v1' && counts[i] === 1 && !side.team.every((c) => c.legendary)) throw invalid('the lone side must field only legendary Pokémon')
    const n = Math.min(counts[i], side.team.length)
    const lanes = n === 1 ? [1] : [0, 2]
    const team = side.team.map((c) => ({ ...c, side: i }))
    const custom = Array.isArray(opening) ? opening[i] : null
    if (custom?.active?.length) {
      if (custom.active.length !== n || new Set(custom.active).size !== n) throw invalid('invalid opening active count')
      const seenCells = new Set()
      for (let k = 0; k < custom.active.length; k++) {
        const uid = custom.active[k]
        const mon = team.find((m) => m.uid === uid && !m.fainted)
        if (!mon) throw invalid(`opening member ${uid} not on side ${i}`)
        const p = custom.positions?.[uid] ?? { lane: lanes[k], col: startCol }
        if (!inGrid(p)) throw invalid(`invalid opening position for ${uid}`)
        const key = `${p.lane}:${p.col}`
        if (seenCells.has(key)) throw invalid(`opening cell collision at ${key}`)
        seenCells.add(key)
        mon.pos = { lane: p.lane, col: p.col }
      }
      return { name: side.name, team, active: [...custom.active], slots: counts[i] }
    }
    team.slice(0, n).forEach((c, k) => (c.pos = { lane: lanes[k], col: startCol }))
    return { name: side.name, team, active: team.slice(0, n).map((c) => c.uid), slots: counts[i] }
  })
  return {
    seed,
    mode,
    arena: terrain,
    turn: 0,
    rng: createRng(seed),
    sides: built,
    field: {
      weather,
      weatherTurns: weather ? -1 : 0, // -1: permanent (set by the arena)
      terrain: null,
      terrainTurns: 0,
      trickRoom: 0,
      tailwind: [0, 0],
      screens: [{}, {}],
      hazards: [{}, {}],
    },
    over: null,
    started: false,
    phase: 'command',
    emergencyMoves: {},
    pending: [],
  }
}

export const findCombatant = (state, uid) => {
  for (const side of state.sides) {
    const c = side.team.find((m) => m.uid === uid)
    if (c) return c
  }
  return null
}
export const activeOf = (state, side) =>
  state.sides[side].active.map((uid) => findCombatant(state, uid)).filter((c) => c && !c.fainted)
export const allActive = (state) => [...activeOf(state, 0), ...activeOf(state, 1)]
