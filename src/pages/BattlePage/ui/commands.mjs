import { MOVES } from '../data/battle-data.mjs'
import { isSelfTarget } from '../engine/turn.mjs'

const DELTAS = { '0,-1': 'up', '0,1': 'down', '-1,0': 'left', '1,0': 'right' }

/** Grid delta to engine direction: lane changes dodge straight shots, depth changes retreat/advance. */
export const directionBetween = (from, to) => DELTAS[`${to.lane - from.lane},${to.col - from.col}`] ?? 'stay'

/** One engine command per active player Pokémon, enforcing step cost and the move's own energy cost. */
/** `stepCosts` ({uid: energy per cell}) follows each Pokémon's speed tier; 20 when unknown. */
export function commandsForPlayer(player, foes, orders, legalMoves = null, legalSwitches = null, stepCosts = null) {
  const entering = new Set()
  const foeIds = new Set(foes.map((c) => c.uid))
  const target0 = foes[0]?.uid ?? null
  const taken = new Set()
  const delta = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1], stay: [0, 0] }
  const steps = (dir) => (Array.isArray(dir) ? dir : !dir || dir === 'stay' ? [] : [dir])
  const cellAfter = (c, dir) => {
    if (!Number.isFinite(c.side) || !Number.isFinite(c.pos?.lane) || !Number.isFinite(c.pos?.col)) return null
    const end = steps(dir).reduce((p, d) => ({ lane: p.lane + (delta[d]?.[0] ?? 0), col: p.col + (delta[d]?.[1] ?? 0) }), c.pos)
    return `${c.side}:${end.lane}:${end.col}`
  }
  return player.filter((c) => !c.fainted).map((c) => {
    const x = orders[c.uid] ?? {}
    // a chosen switch spends the whole turn: the Pokémon stays in its cell and a living reserve takes its place
    if (x.switch && (legalSwitches?.[c.uid] ?? [x.switch]).includes(x.switch) && !entering.has(x.switch)) {
      entering.add(x.switch)
      const here = cellAfter(c, 'stay')
      if (here !== null) taken.add(here)
      return { uid: c.uid, move: 'stay', switch: x.switch }
    }
    // `legalMoves[uid]` may hold single directions ('left') and/or two-cell paths (['left','up'])
    const legalDirs = legalMoves?.[c.uid] ?? ['stay', 'left', 'right', 'up', 'down']
    const same = (a, b) => steps(a).join() === steps(b).join()
    const asked = x.path ?? x.dir ?? 'stay'
    let step = steps(asked).length === 0 ? 'stay' : steps(asked).length === 1 ? steps(asked)[0] : steps(asked)
    if (!legalDirs.some((d) => same(d, step)) && !(Array.isArray(step) && !legalMoves)) step = 'stay'
    const moves = (c.moves ?? []).map((m) => typeof m === 'string' ? { id: m, energyCost: 10 } : m)
    const legalAt = (dir) => moves.filter((m) => m.energyCost <= c.energy - steps(dir).length * (stepCosts?.[c.uid] ?? 20))
    let possible = legalAt(step)
    if (!possible.length || (Array.isArray(step) && x.move && !possible.some((m) => m.id === x.move))) { step = 'stay'; possible = legalAt(step) }
    if (cellAfter(c, step) !== null && taken.has(cellAfter(c, step))) {
      const candidates = legalDirs.filter((d) => !taken.has(cellAfter(c, d)) && legalAt(d).length)
      candidates.sort((a, b) => (a === 'stay' ? -1 : b === 'stay' ? 1 : 0))
      step = candidates[0] ?? 'stay'
      possible = legalAt(step)
    }
    const final = cellAfter(c, step)
    if (final !== null) taken.add(final)
    const move = possible.find((m) => m.id === x.move) ?? possible[0] ?? (foes.length ? { id: 'struggle', energyCost: 0 } : null)
    // a two-cell walk is sent as a list; staying as [] when a path was asked for, else 'stay'
    const out = Array.isArray(asked) && step === 'stay' ? [] : step
    if (!move) return { uid: c.uid, move: out }
    const self = isSelfTarget(MOVES[move.id])
    const target = self ? null : foeIds.has(x.target) ? x.target : target0
    return { uid: c.uid, move: out, ...(target || self ? { use: { move: move.id, target } } : {}) }
  })
}

/**
 * The move to keep when walking a path. A chosen move that is legal but too dear after the walk refuses the path (null);
 * a chosen move that is not on offer at all (a locked, charging or restricted turn) gives way to the first one that is.
 */
export function pickPathMove(chosen, uses, payable) {
  const same = payable.find((u) => u.move === chosen)
  if (same) return same
  if (chosen && uses.some((u) => u.move === chosen)) return null
  return payable[0] ?? null
}

/** Tapping a direction tag: the same tag again walks a second cell when the Pokémon may (fast tier), a third tap stays. */
export function nextPath(current, tapped, maxCells) {
  const cur = current ?? []
  if (cur[0] !== tapped) return [tapped]
  if (cur.length === 1 && maxCells >= 2) return [tapped, tapped]
  return []
}

/** The next Pokémon (other than `current`) that has no confirmed order yet; null when every one is ready. */
export function nextToOrder(player, orders, current) {
  return player.find((c) => !c.fainted && c.uid !== current && !orders[c.uid]?.ok)?.uid ?? null
}

const SIDE = [['left', 'Lên'], ['right', 'Xuống'], ['down', 'Trái'], ['up', 'Phải']]
const STACKED = [['up', 'Lên'], ['down', 'Xuống'], ['left', 'Trái'], ['right', 'Phải']]
/** The four step choices as read on screen. Side by side, engine 'up' (toward the net) is right for your side; stacked on a phone it is up. */
export const moveTags = (legal, stacked = false) => (stacked ? STACKED : SIDE).map(([dir, label]) => ({ dir, label, disabled: !legal.includes(dir) }))

/** True when the engine offers `move` only without a target (protect, boosts…): no foe needs to be locked. */
export const isSelfMove = (uses, move) => uses.some((u) => u.move === move && u.target == null)
