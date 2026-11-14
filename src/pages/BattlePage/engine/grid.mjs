import { COLS, GRID, LANES, MELEE_REACH, STEP_COST } from './constants.mjs'
import { activeOf } from './state.mjs'

const DIRS = { stay: [0, 0], up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } // [lane, col]; "up" = toward the net

const badCommand = (why) => Object.assign(new Error(`bad_command: ${why}`), { code: 'bad_command' })

/** Directions this Pokémon may step this turn (always includes 'stay'); allies block their cells and a step costs energy. */
export function legalMoves(state, c) {
  const allies = activeOf(state, c.side).filter((m) => m.uid !== c.uid)
  return Object.keys(DIRS).filter((dir) => {
    if (dir !== 'stay' && c.energy < STEP_COST) return false
    const lane = c.pos.lane + DIRS[dir][0]
    const col = c.pos.col + DIRS[dir][1]
    if (lane < 0 || lane >= LANES || col < 0 || col >= COLS) return false
    return !allies.some((m) => m.pos.lane === lane && m.pos.col === col)
  })
}

export function applyMove(state, c, dir) {
  if (!legalMoves(state, c).includes(dir)) throw badCommand(`${c.uid} cannot step ${dir}`)
  c.pos = { lane: c.pos.lane + DIRS[dir][0], col: c.pos.col + DIRS[dir][1] }
  if (dir !== 'stay') c.energy -= STEP_COST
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
      out.outOfReach = d > MELEE_REACH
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
    case 'area': {
      const ring = Math.max(Math.abs(target.pos.lane - aim.lane), Math.abs(target.pos.col - aim.col))
      if (ring > 1) {
        out.dodged = true
        return out
      }
      out.dmg = toFixed(Math.max(GRID.area.dmgFloor, GRID.area.dmgPerCell ** ring))
      return out
    }
    default:
      return out
  }
}
