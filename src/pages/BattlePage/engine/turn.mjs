import { MOVES } from '../data/battle-data.mjs'
import { ENERGY_MAX, ENERGY_REGEN, MAX_TURNS } from './constants.mjs'
import { isStalemate, stalemateWinner, trackProgress } from './stalemate.mjs'
import { startBattle, switchIn } from './entry.mjs'
import { placeAt, reservesOf } from './swap.mjs'
import { canSwitch, restrictMoves } from './lingering.mjs'
import { applyPath, cellAfterPath, legalMoves, legalPaths, normalizePath } from './grid.mjs'
import { gate } from './gate.mjs'
import { freezeTiers, pathCost, stepCost } from './mobility.mjs'
import { report, watch } from './watch.mjs'
import { getMove, movePriority, STRUGGLE, useMove } from './move.mjs'
import { endOfTurn } from './residual.mjs'
import { orderActions } from './order.mjs'
import { activeOf, allActive, findCombatant } from './state.mjs'

const bad = (why) => Object.assign(new Error(`bad_command: ${why}`), { code: 'bad_command' })

const SELF_LIKE = new Set(['self', 'allySide', 'allyTeam', 'adjacentAllyOrSelf', 'all', 'foeSide', 'allies', 'adjacentAlly'])
/** True for a move used without picking a foe: on itself, its side, the field (Reflect, Swords Dance, Rain Dance…). */
export const isSelfTarget = (move) => Boolean(move && SELF_LIKE.has(move.target))

/** What a Pokémon may do this turn: directions to step, and the moves (per target) it may use. */
export function legalCommands(state, uid) {
  const c = findCombatant(state, uid)
  if (!c || c.fainted) return { moves: [], paths: [], uses: [], stepUses: [], stepUsesFor: () => [], switches: [], costOf: () => 0 }
  const foes = activeOf(state, 1 - c.side).map((f) => f.uid)
  const walk = { moves: legalMoves(state, c), paths: legalPaths(state, c), costOf: (path) => pathCost(state, c, normalizePath(path)) }
  // recharging, charging or locked into a move: it may still walk, but its move is fixed (and free)
  const fixed = c.volatile.recharge
    ? { move: c.moves[0]?.id ?? 'struggle', target: foes[0] ?? null }
    : c.volatile.charging
      ? { move: c.volatile.charging.move, target: c.volatile.charging.target }
      : c.volatile.locked
        ? { move: c.volatile.locked.move, target: foes[0] ?? null }
        : null
  if (fixed) return { ...walk, uses: [fixed], stepUses: [fixed], stepUsesFor: () => [fixed], switches: [], fixed: true }
  const usable = restrictMoves(state, c, c.moves.filter((m) => MOVES[m.id] && !MOVES[m.id].unsupported))
  let ok = usable.filter((m) => c.energy >= m.energyCost)
  if (c.item === 'assaultvest' && !c.itemUsed) ok = ok.filter((m) => MOVES[m.id].cls !== 'status')
  const lock = c.volatile.choiceLock
  if (lock && ok.some((m) => m.id === lock)) ok = ok.filter((m) => m.id === lock)
  const uses = []
  for (const m of ok) {
    const move = MOVES[m.id]
    if (SELF_LIKE.has(move.target)) uses.push({ move: m.id, target: null })
    else for (const f of foes) uses.push({ move: m.id, target: f })
  }
  if (!uses.length) for (const f of foes) uses.push({ move: STRUGGLE.id, target: f })
  // after a step only what the remaining energy can pay (Struggle is free)
  const stepUses = uses.filter((u) => u.move === STRUGGLE.id || c.energy - stepCost(state, c) >= (c.moves.find((m) => m.id === u.move)?.energyCost ?? 0))
  const stepUsesFor = (path) => uses.filter((u) => u.move === STRUGGLE.id || c.energy - pathCost(state, c, normalizePath(path)) >= (c.moves.find((m) => m.id === u.move)?.energyCost ?? 0))
  return { ...walk, uses, stepUses, stepUsesFor, switches: canSwitch(state, c) ? reserves(state, c.side).map((m) => m.uid) : [] }
}

const sideAlive = (state, i) => state.sides[i].team.some((c) => !c.fainted)

/** null while the battle goes on, otherwise { winner: 0 | 1 | 'draw', turns }. */
export function result(state) {
  const a = sideAlive(state, 0)
  const b = sideAlive(state, 1)
  if (!a && !b) return { winner: 'draw', turns: state.turn }
  if (!a) return { winner: 1, turns: state.turn }
  if (!b) return { winner: 0, turns: state.turn }
  if (state.turn >= MAX_TURNS) return { winner: 'draw', turns: state.turn }
  if (isStalemate(state)) return { winner: stalemateWinner(state), turns: state.turn, stalemate: true }
  return null
}

const reserves = reservesOf

/** Win check, then ask for / fill replacements; repeats while an entrant faints straight away (hazards). */
function settle(state, events) {
  for (let i = 0; i < 8; i++) {
    state.over = result(state)
    if (state.over) {
      events.push({ t: 'over', ...state.over })
      state.phase = 'over'
      return
    }
    needReplacements(state, events)
    const empty = state.sides.some((side) => side.active.some((uid) => findCombatant(state, uid).fainted) && reserves(state, state.sides.indexOf(side)).length)
    if (result(state)) continue // an entrant fainted on arrival and that decided it
    if (state.phase === 'replace' || !empty) return
  }
}

function needReplacements(state, events) {
  state.pending = []
  for (const [side, s] of state.sides.entries()) {
    s.active.forEach((uid, slot) => {
      if (findCombatant(state, uid).fainted) state.pending.push({ side, slot })
    })
    const mine = state.pending.filter((p) => p.side === side)
    if (mine.length && reserves(state, side).length) events.push({ t: 'needReplacement', side, count: mine.length })
    else state.pending = state.pending.filter((p) => p.side !== side)
  }
  // when no choice is left (reserves ≤ empty slots) fill them in team order
  for (const side of [0, 1]) {
    const mine = state.pending.filter((p) => p.side === side)
    const rest = reserves(state, side)
    if (mine.length && rest.length <= mine.length) {
      mine.forEach((p, i) => rest[i] && place(state, p, rest[i], events))
      state.pending = state.pending.filter((p) => p.side !== side)
    }
  }
  state.phase = state.pending.length ? 'replace' : 'command'
}

function place(state, slotInfo, c, events, voluntary = false, pos = null) {
  placeAt(state, slotInfo.side, slotInfo.slot, c, events, voluntary, pos)
}

/** A chosen switch: the active Pokémon `uid` swaps with a living reserve of its side, taking the same cell or `pos`. */
function swapOut(state, uid, reserveUid, events, pos = null) {
  const c = findCombatant(state, uid)
  const side = state.sides[c.side]
  const slot = side.active.indexOf(uid)
  const incoming = reserves(state, c.side).find((m) => m.uid === reserveUid)
  if (slot < 0 || !incoming) return
  place(state, { side: c.side, slot }, incoming, events, true, pos)
}

function runReplacements(state, commands, events) {
  const picks = commands.filter((c) => c.replace)
  if (picks.length !== commands.length) throw bad('only replacements are accepted now')
  for (const p of [...state.pending]) {
    const cmd = picks.find((c) => c.replace.side === p.side && !c.used)
    if (!cmd) throw bad(`side ${p.side} must choose a replacement`)
    const c = reserves(state, p.side).find((m) => m.uid === cmd.replace.uid)
    if (!c) throw bad(`${cmd.replace.uid} cannot enter`)
    cmd.used = true
    place(state, p, c, events, false, cmd.replace.pos ?? null)
  }
  state.pending = []
  state.phase = 'command'
}

function validate(state, commands) {
  const byUid = new Map()
  for (const cmd of commands) {
    if (!cmd?.uid) throw bad('a command needs a uid')
    if (byUid.has(cmd.uid)) throw bad(`two commands for ${cmd.uid}`)
    byUid.set(cmd.uid, cmd)
  }
  const alive = allActive(state)
  for (const c of alive) if (!byUid.has(c.uid)) throw bad(`missing command for ${c.uid}`)
  for (const uid of byUid.keys()) if (!alive.some((c) => c.uid === uid)) throw bad(`${uid} cannot act`)
  const finalCells = new Map()
  const switching = new Set()
  for (const c of alive) {
    const cmd = byUid.get(c.uid)
    const legal = legalCommands(state, c.uid)
    if (cmd.switch !== undefined) {
      if (cmd.use || (cmd.move && cmd.move !== 'stay')) throw bad(`${c.uid} cannot switch and act in the same turn`)
      if (!legal.switches.includes(cmd.switch)) throw bad(`${c.uid} cannot switch to ${cmd.switch}`)
      if (switching.has(cmd.switch)) throw bad(`${cmd.switch} is already coming in`)
      switching.add(cmd.switch)
      const dest = cmd.switchPos ?? c.pos
      if (!Number.isInteger(dest?.lane) || !Number.isInteger(dest?.col) || dest.lane < 0 || dest.lane > 2 || dest.col < 0 || dest.col > 2) {
        throw bad(`${c.uid} invalid switch position`)
      }
      if (cmd.switchPos && alive.some((a) => a.side === c.side && a.uid !== c.uid && a.pos.lane === dest.lane && a.pos.col === dest.col)) {
        throw bad(`${c.uid} cannot switch onto occupied ally cell`)
      }
      const here = `${c.side}:${dest.lane}:${dest.col}`
      if (finalCells.has(here)) throw bad(`${c.uid} and ${finalCells.get(here)} would share a cell`)
      finalCells.set(here, c.uid)
      continue
    }
    const path = normalizePath(cmd.move)
    if (path.length && !legal.paths.some((p) => p.join() === path.join())) throw bad(`${c.uid} cannot step ${path.join(',')}`)
    if (cmd.use) {
      const ok = legal.uses.some((u) => u.move === cmd.use.move && (u.target ?? null) === (cmd.use.target ?? null))
      if (!ok) throw bad(`${c.uid} cannot use ${cmd.use.move} on ${cmd.use.target}`)
      const known = c.moves.find((m) => m.id === cmd.use.move)
      const price = legal.fixed || cmd.use.move === STRUGGLE.id ? 0 : (known?.energyCost ?? 0)
      if (path.length && c.energy < legal.costOf(path) + price) throw bad(`${c.uid} has too little energy to step and use ${cmd.use.move}`)
    } else if (c.volatile.charging || c.volatile.recharge || c.volatile.locked) throw bad(`${c.uid} must use its locked move`)
    const end = cellAfterPath(c.pos, path)
    const key = `${c.side}:${end.lane}:${end.col}`
    if (finalCells.has(key)) throw bad(`${c.uid} and ${finalCells.get(key)} would share a cell`)
    finalCells.set(key, c.uid)
  }
  return byUid
}

/** Play one turn (or one replacement choice) in place. Returns the events it produced. */
export function stepMut(state, commands) {
  const events = []
  if (state.over) throw bad('battle_over')
  if (!state.started) {
    state.started = true
    startBattle(state, events)
  }
  if (state.phase === 'replace') {
    runReplacements(state, commands, events)
    settle(state, events)
    return events
  }
  const byUid = validate(state, commands)
  state.turn++
  events.push({ t: 'turn', n: state.turn })
  state.aims = Object.fromEntries(allActive(state).map((c) => [c.uid, { ...c.pos }]))
  freezeTiers(state)
  state.acted = []
  state.swapped = {}
  state.plans = {}
  // how many turns in a row each Pokémon has stepped sideways (the AI is forbidden to dodge forever)
  state.streak = state.streak ?? {}
  for (const c of allActive(state)) {
    const dir = normalizePath(byUid.get(c.uid)?.move).find((d) => d === 'left' || d === 'right')
    state.streak[c.uid] = dir ? (state.streak[c.uid] ?? 0) + 1 : 0
  }

  const actions = []
  for (const c of [...allActive(state)].sort((a, b) => (a.uid < b.uid ? -1 : 1))) {
    const cmd = byUid.get(c.uid)
    if (cmd.switch !== undefined) {
      actions.push({ uid: c.uid, phase: -1, priority: 0, switch: cmd.switch, switchPos: cmd.switchPos ?? null })
      continue
    }
    const path = normalizePath(cmd.move)
    // a recharging Pokémon plans nothing (Sucker Punch must see that)
    if (cmd.use && !c.volatile.recharge) state.plans[c.uid] = cmd.use.move
    // one action per Pokémon: it checks what holds it back, walks, then uses its move, before the next one acts
    actions.push({ uid: c.uid, phase: 0, priority: cmd.use ? movePriority(state, c, getMove(cmd.use.move)) : 0, path, use: cmd.use ?? null })
  }
  state.queue = orderActions(state, actions)
  for (let i = 0; i < state.queue.length; i++) {
    state.cursor = i
    const a = state.queue[i]
    const c = findCombatant(state, a.uid)
    if (c.fainted || !state.sides[c.side].active.includes(c.uid)) continue
    if (a.phase === -1) {
      const w0 = watch(state)
      const s0 = events.length
      swapOut(state, c.uid, a.switch, events, a.switchPos ?? null)
      report(state, w0, events, s0)
    } else {
      const can = gate(state, c, { path: a.path, use: a.use }, events)
      if (can.step && a.path.length) applyPath(state, c, a.path, events)
      if (a.use) {
        if (can.move) useMove(state, c, a.use.move, a.use.target, events)
        state.acted.push(c.uid)
      }
    }
    state.over = result(state)
    if (state.over) break
  }
  if (!state.over) {
    events.push({ t: 'residual', turn: state.turn })
    const w1 = watch(state)
    const s1 = events.length
    endOfTurn(state, events)
    report(state, w1, events, s1)
    for (const c of allActive(state)) {
      delete c.volatile.protect
      delete c.volatile.protectKind
      delete c.volatile.endure
      delete c.volatile.redirect
      delete c.volatile.helped
      const before = c.energy
      c.energy = Math.min(ENERGY_MAX, c.energy + ENERGY_REGEN)
      if (c.energy !== before) events.push({ t: 'energy', uid: c.uid, value: c.energy })
    }
    trackProgress(state, events)
    state.over = result(state)
  }
  delete state.queue
  delete state.cursor
  delete state.tiers
  settle(state, events)
  events.push({ t: 'turnEnd', n: state.turn })
  return events
}
