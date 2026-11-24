import { COLS, GRID, LANES, MELEE_REACH } from './constants.mjs'
import { maxCells, stepCost } from './mobility.mjs'
import { activeOf } from './state.mjs'

const DIRS = { stay: [0, 0], up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } // [lane, col]; "up" = toward the net

const badCommand = (why) => Object.assign(new Error(`bad_command: ${why}`), { code: 'bad_command' })

const shift = (pos, dir) => ({ lane: pos.lane + DIRS[dir][0], col: pos.col + DIRS[dir][1] })
const onGrid = (p) => p.lane >= 0 && p.lane < LANES && p.col >= 0 && p.col < COLS
const allyAt = (state, c, p) => activeOf(state, c.side).some((m) => m.uid !== c.uid && m.pos.lane === p.lane && m.pos.col === p.col)
const STEPS = ['up', 'down', 'left', 'right']

/** 'stay' → [], 'left' → ['left'], ['left', 'up'] → itself. */
export const normalizePath = (move) => (Array.isArray(move) ? [...move] : !move || move === 'stay' ? [] : [move])

/**
 * Single-cell directions this Pokémon may choose this turn (always includes 'stay'); a cell costs energy.
 * An ally's cell may be chosen (the ally may leave first); if it is still there when this one walks, the step is blocked.
 */
export function legalMoves(state, c) {
  const cost = stepCost(state, c)
  return ['stay', ...STEPS.filter((dir) => c.energy >= cost && onGrid(shift(c.pos, dir)))]
}

/** Every path of one cell, and of two cells for a fast Pokémon (never back to the start, never through an ally). */
export function legalPaths(state, c) {
  const cost = stepCost(state, c)
  const out = []
  for (const d1 of legalMoves(state, c)) {
    if (d1 === 'stay') continue
    out.push([d1])
    // a two-cell path never walks through an ally's cell
    if (allyAt(state, c, shift(c.pos, d1))) continue
    if (maxCells(state, c) < 2 || c.energy < 2 * cost) continue
    const p1 = shift(c.pos, d1)
    for (const d2 of STEPS) {
      const p2 = shift(p1, d2)
      if (onGrid(p2) && !(p2.lane === c.pos.lane && p2.col === c.pos.col) && !allyAt(state, c, p2)) out.push([d1, d2])
    }
  }
  return out
}

/** Cell reached after walking `path` from `pos` (no checks). */
export const cellAfterPath = (pos, path) => path.reduce(shift, { ...pos })

/**
 * Walk `path` one cell at a time, paying each cell. A cell taken by an ally at this moment stops the walk:
 * the rest is not paid, and a `blocked` event says why.
 */
export function applyPath(state, c, path, events) {
  let moved = 0
  for (const dir of path) {
    const next = shift(c.pos, dir)
    if (!onGrid(next) || allyAt(state, c, next)) {
      events.push({ t: 'blocked', uid: c.uid, what: 'step', reason: 'occupied', at: next })
      break
    }
    const from = { ...c.pos }
    c.energy -= stepCost(state, c)
    c.pos = next
    moved++
    events.push({ t: 'step', uid: c.uid, dir, from, to: { ...c.pos }, energy: c.energy })
  }
  return { moved }
}

export function applyMove(state, c, dir) {
  if (!legalMoves(state, c).includes(dir)) throw badCommand(`${c.uid} cannot step ${dir}`)
  if (dir === 'stay') return
  c.energy -= stepCost(state, c)
  c.pos = shift(c.pos, dir)
}

/** Cells between two Pokémon: both columns, the net, and the lane gap. */
export const distance = (a, b) => a.pos.col + b.pos.col + 1 + Math.abs(a.pos.lane - b.pos.lane)

/** A straight shot into `lane` of the opposing field hits the nearest-to-the-net occupant; null when the lane is empty. */
export function lineTarget(state, attacker, lane) {
  const foes = activeOf(state, 1 - attacker.side).filter((m) => m.pos.lane === lane)
  return foes.sort((a, b) => a.pos.col - b.pos.col)[0] ?? null
}

const toFixed = (x) => Math.round(x * 4096)
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

/**
 * What the grid does to one move against one target, as numerators over 4096.
 * `ctx.aim` is the target's cell when the turn started (where the shot was aimed).
 */
export function spatialFactors(move, attacker, target, ctx) {
  const out = { acc: 4096, dmg: 4096, dodged: false, outOfReach: false }
  const d = distance(attacker, target)
  const aim = ctx?.aim ?? target.pos
  switch (move.spatial) {
    case 'melee':
      // reach is judged where both stood when the turn began: stepping away after it started does not escape
      out.outOfReach = distance({ pos: ctx?.from ?? attacker.pos }, { pos: aim }) > MELEE_REACH
      return out
    case 'long':
      out.dodged = target.pos.lane !== aim.lane
      return out
    case 'line': {
      out.dodged = target.pos.lane !== aim.lane
      const g = GRID.line
      const over = Math.max(0, d - g.optimal)
      const under = Math.max(0, g.optimal - d)
      const acc = Math.max(g.accFloor, g.accPerCell ** over) * Math.min(GRID.closeBonus.acc, 1 + 0.025 * under)
      const dmg = Math.max(g.dmgFloor, g.dmgPerCell ** over) * Math.min(GRID.closeBonus.dmg, 1 + 0.05 * under)
      out.acc = toFixed(clamp(acc, GRID.totalFloor.acc, GRID.closeBonus.acc))
      out.dmg = toFixed(clamp(dmg, GRID.totalFloor.dmg, GRID.closeBonus.dmg))
      return out
    }
    case 'homing': {
      const g = GRID.homing
      const over = Math.max(0, d - g.optimal)
      const under = Math.max(0, g.optimal - d)
      const dmg = Math.max(g.dmgFloor, g.dmgPerCell ** over) * Math.min(GRID.closeBonus.dmg, 1 + 0.05 * under)
      out.dmg = toFixed(clamp(dmg, GRID.totalFloor.dmg, GRID.closeBonus.dmg))
      return out
    }
    case 'area':
      // a spread move (Earthquake, Surf, Rock Slide…) sweeps the whole field: no cell is out of it
      return out
    default:
      return out
  }
}
