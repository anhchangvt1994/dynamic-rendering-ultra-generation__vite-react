import { threatLanes } from '../engine/preview.mjs'
import { legalMoves } from '../engine/grid.mjs'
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

/** The cell a Pokémon would be in after stepping `dir` (it may lie off the grid: check with legalMoves). */
export const targetCell = (c, dir) => ({ lane: c.pos.lane + DIRS[dir][0], col: c.pos.col + DIRS[dir][1] })

/**
 * The 15 cells of one side. `selected` is the Pokémon whose step is being chosen: its legal destinations are
 * flagged (`legalStep`); `danger` marks the lanes the opponent can shoot straight down.
 */
export function cellsOf(state, side, { selected = null, positions = null } = {}) {
  const me = selected ? findCombatant(state, selected) : null
  const steps = new Set()
  if (me && me.side === side) for (const d of legalMoves(state, me)) if (d !== 'stay') steps.add(`${targetCell(me, d).lane}:${targetCell(me, d).col}`)
  const danger = new Set(threatLanes(state, side))
  const at = {}
  for (const c of activeOf(state, side)) {
    const p = positions?.[c.uid] ?? c.pos
    at[`${p.lane}:${p.col}`] = c.uid
  }
  const cells = []
  for (let lane = 0; lane < LANES; lane++) {
    for (let col = 0; col < COLS; col++) {
      cells.push({ side, lane, col, slot: slotOf(side, col), uid: at[`${lane}:${col}`] ?? null, legalStep: steps.has(`${lane}:${col}`), danger: danger.has(lane) })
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
