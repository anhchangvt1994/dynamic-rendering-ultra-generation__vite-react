import { activeOf } from './state.mjs'
import { legalPaths, cellAfterPath } from './grid.mjs'
import { hasStatus } from './statuses.mjs'

const frontRole = (r) => r === 'tank' || r === 'support'
const roleOf = (state,c) => state.tacticalRoles?.[c.uid]?.primary

/** Actual, affordable deterministic movement cells, including staying. No extra random gate rolls. */
export function reachableCells(state,c) {
  const cells = new Set([`${c.pos.lane}:${c.pos.col}`])
  if (c.fainted || hasStatus(c,'slp') || hasStatus(c,'frz')) return cells
  for (const path of legalPaths(state,c)) {
    const p=cellAfterPath(c.pos,path)
    cells.add(`${p.lane}:${p.col}`)
  }
  return cells
}

/** Single-hop interception for hostile direct effects only. Does not change coordinates or consume energy. */
export function guardFor(state,attacker,target,move) {
  if (!attacker || !target || target.fainted || attacker.side===target.side || frontRole(roleOf(state,target))) return null
  if (['self','allySide','allyTeam','allies','adjacentAlly','adjacentAllyOrSelf','all','foeSide'].includes(move.target)) return null
  if (move.cls==='status' && (move.effect?.sideCondition || move.effect?.weather || move.effect?.terrain || move.effect?.pseudoWeather)) return null
  const targetCells=reachableCells(state,target)
  return activeOf(state,target.side)
    .filter(g=>g.uid!==target.uid && frontRole(roleOf(state,g)) && g.pos.col<target.pos.col && !hasStatus(g,'slp') && !hasStatus(g,'frz'))
    .sort((a,b)=>a.pos.col-b.pos.col || a.uid.localeCompare(b.uid))
    .find(g=>[...reachableCells(state,g)].some(cell=>targetCells.has(cell))) ?? null
}
