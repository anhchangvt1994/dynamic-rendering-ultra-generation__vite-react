import { threatLanes } from '../engine/preview.mjs'
import { cellAfterPath, legalPaths } from '../engine/grid.mjs'
import { COLS, LANES } from '../engine/constants.mjs'
import { activeOf, findCombatant } from '../engine/state.mjs'

const DIRS = { stay: [0, 0], up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

/** The grid column (0..9) a cell occupies on screen: the player's five columns run toward the net, and the foe's five columns away from it. */
export const slotOf = (side, col) => (side === 0 ? COLS - 1 - col : COLS + col)
/** CSS track for the six visible cells, with a wide center track for the net. */
export const displayTrackOf = (slot) => (slot < 3 ? slot + 1 : slot + 2)
/** Phones turn the board 90°: the courts stack across the net, so a lane is a screen column (shots fly vertically). */
export const phoneTrackOf = (lane) => lane + 1
/** Phone row of a column: col 0 sits next to the net (row 5), foes above it (rows 2–4), the player below (rows 6–8). */
export const phoneRowOf = (side, col) => (side === 1 ? 4 - col : 6 + col)

/** The cell a Pokémon would be in after stepping `dir` (it may lie off the grid: check with legalPaths). */
export const targetCell = (c, dir) => ({ lane: c.pos.lane + DIRS[dir][0], col: c.pos.col + DIRS[dir][1] })

const ORDER = ['up', 'down', 'left', 'right']
const sideways = (d) => d === 'left' || d === 'right'
/**
 * The walk to `cell`: [] for the current cell, null when it cannot be reached this turn.
 * Two routes reach a diagonal cell; both pass only through the start lane or the end lane, so neither is safer: take sideways first.
 */
export function pathTo(state, uid, cell) {
  const c = findCombatant(state, uid)
  if (!c) return null
  if (c.pos.lane === cell.lane && c.pos.col === cell.col) return []
  const routes = legalPaths(state, c).filter((p) => {
    const end = cellAfterPath(c.pos, p)
    return end.lane === cell.lane && end.col === cell.col
  })
  if (!routes.length) return null
  const key = (p) => [p.length, sideways(p[0]) ? 0 : 1, ORDER.indexOf(p[0])]
  return routes.sort((a, b) => { const x = key(a), y = key(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] })[0]
}

/**
 * The 15 cells of one side. `selected` is the Pokémon whose step is being chosen: its legal destinations are
 * flagged (`legalStep`); `danger` marks the lanes the opponent can shoot straight down.
 */
export function cellsOf(state, side, { selected = null, positions = null } = {}) {
  const me = selected ? findCombatant(state, selected) : null
  const reach = new Map()
  // asleep or frozen: the Pokémon loses the turn, so no cell is offered
  const stuck = me && (me.statuses?.slp != null || me.statuses?.frz != null)
  if (me && me.side === side && !stuck) for (const p of legalPaths(state, me)) {
    const e = cellAfterPath(me.pos, p)
    const k = `${e.lane}:${e.col}`
    if (!reach.has(k) || reach.get(k) > p.length) reach.set(k, p.length)
  }
  const allies = new Set(me ? activeOf(state, side).filter((m) => m.uid !== me.uid).map((m) => `${m.pos.lane}:${m.pos.col}`) : [])
  const danger = new Set(threatLanes(state, side))
  const at = {}
  for (const c of activeOf(state, side)) {
    const p = positions?.[c.uid] ?? c.pos
    at[`${p.lane}:${p.col}`] = c.uid
  }
  const cells = []
  for (let lane = 0; lane < LANES; lane++) {
    for (let col = 0; col < COLS; col++) {
      const k = `${lane}:${col}`
      const here = me && me.side === side && me.pos.lane === lane && me.pos.col === col
      const steps = here ? 0 : (reach.get(k) ?? null)
      cells.push({
        side, lane, col, slot: slotOf(side, col), uid: at[k] ?? null, legalStep: steps != null && steps > 0, danger: danger.has(lane),
        steps, path: me && me.side === side && steps != null ? pathTo(state, me.uid, { lane, col }) : null, allyHere: allies.has(k),
      })
    }
  }
  return cells
}

/** Where to draw a cell: `x` the screen column (0..9), `y` the lane (0 far … 2 near) and a scale that grows toward the viewer. */
export function perspective(col, lane, side) {
  return { x: slotOf(side, col), y: lane, scale: 0.9 + 0.06 * lane, z: lane }
}

export const commandFromSelection = ({ uid, dir = 'stay', use = null }) => ({ uid, move: dir, ...(use ? { use } : {}) })

/**
 * Who stands in which cell of the drawn board: "side:lane:col" → uid. A fainted Pokémon stays in `active` (with its cell)
 * until a replacement comes, and a living one may step onto that cell: the living one must win, never the fallen.
 */
export function occupants(display) {
  const at = {}
  for (const fallen of [true, false]) {
    for (const side of [0, 1]) {
      for (const uid of display.active[side]) {
        if (Boolean(display.fainted?.[uid]) !== fallen) continue
        const p = display.pos[uid]
        if (p) at[`${side}:${p.lane}:${p.col}`] = uid
      }
    }
  }
  return at
}

const FIELD_FX = {
  sun: ['☀️', 'Nắng gắt'], rain: ['🌧', 'Mưa'], sand: ['🌪', 'Bão cát'], snow: ['❄️', 'Tuyết'], hail: ['🧊', 'Mưa đá'],
  grassy: ['🌿', 'Grassy Terrain'], electric: ['⚡', 'Electric Terrain'], misty: ['🌫', 'Misty Terrain'], psychic: ['🔮', 'Psychic Terrain'],
  trickroom: ['🔄', 'Trick Room'], gravity: ['🪨', 'Gravity'], magicRoom: ['🎩', 'Magic Room'], wonderRoom: ['🌀', 'Wonder Room'],
  reflect: ['🛡', 'Reflect'], lightscreen: ['🔷', 'Light Screen'], auroraveil: ['🌈', 'Aurora Veil'], tailwind: ['💨', 'Tailwind'],
}
/** Effects covering the field right now, with turns left (`side` for one team's): drawn beside the Poké Ball. */
export function fieldEffects(state) {
  const f = state.field
  const out = []
  const add = (id, turns, side) => FIELD_FX[id] && out.push({ id, icon: FIELD_FX[id][0], label: FIELD_FX[id][1], turns, ...(side != null ? { side } : {}) })
  if (f.weather) add(f.weather, f.weatherTurns)
  if (f.terrain) add(f.terrain, f.terrainTurns)
  if (f.trickRoom > 0) add('trickroom', f.trickRoom)
  for (const k of ['gravity', 'magicRoom', 'wonderRoom']) if (f[k] > 0) add(k, f[k])
  f.screens?.forEach((sc, side) => { for (const [k, n] of Object.entries(sc ?? {})) if (n > 0) add(k, n, side) })
  f.tailwind?.forEach((n, side) => n > 0 && add('tailwind', n, side))
  return out
}
