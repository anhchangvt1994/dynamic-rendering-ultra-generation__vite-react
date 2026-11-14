import { MOVES } from '../data/battle-data.mjs'
import { ENERGY_MAX, ENERGY_REGEN, MAX_TURNS, STEP_COST } from './constants.mjs'
import { startBattle, switchIn } from './entry.mjs'
import { applyMove, legalMoves } from './grid.mjs'
import { getMove, movePriority, STRUGGLE, useMove } from './move.mjs'
import { endOfTurn } from './residual.mjs'
import { orderActions } from './order.mjs'
import { activeOf, allActive, findCombatant } from './state.mjs'

const bad = (why) => Object.assign(new Error(`bad_command: ${why}`), { code: 'bad_command' })

const SELF_LIKE = new Set(['self', 'allySide', 'allyTeam', 'adjacentAllyOrSelf', 'all', 'foeSide', 'allies', 'adjacentAlly'])

/** What a Pokémon may do this turn: directions to step, and the moves (per target) it may use. */
export function legalCommands(state, uid) {
  const c = findCombatant(state, uid)
  if (!c || c.fainted) return { moves: [], uses: [] }
  const foes = activeOf(state, 1 - c.side).map((f) => f.uid)
  if (c.volatile.recharge) {
    const uses = [{ move: c.moves[0]?.id ?? 'struggle', target: foes[0] ?? null }]
    return { moves: ['stay'], uses, stepUses: uses }
  }
  if (c.volatile.charging) {
    const uses = [{ move: c.volatile.charging.move, target: c.volatile.charging.target }]
    return { moves: ['stay'], uses, stepUses: uses }
  }
  const usable = c.moves.filter((m) => MOVES[m.id] && !MOVES[m.id].unsupported)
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
  const stepUses = uses.filter((u) => u.move === STRUGGLE.id || c.energy - STEP_COST >= (c.moves.find((m) => m.id === u.move)?.energyCost ?? 0))
  return { moves: legalMoves(state, c), uses, stepUses }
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
  return null
}

const reserves = (state, side) => state.sides[side].team.filter((c) => !c.fainted && !state.sides[side].active.includes(c.uid))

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

function place(state, slotInfo, c, events) {
  const s = state.sides[slotInfo.side]
  const gone = findCombatant(state, s.active[slotInfo.slot])
  c.pos = { ...gone.pos }
  s.active[slotInfo.slot] = c.uid
  switchIn(state, c, events)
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
    place(state, p, c, events)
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
  for (const c of alive) {
    const cmd = byUid.get(c.uid)
    const legal = legalCommands(state, c.uid)
    const dir = cmd.move ?? 'stay'
    if (!legal.moves.includes(dir)) throw bad(`${c.uid} cannot step ${dir}`)
    if (cmd.use) {
      const ok = legal.uses.some((u) => u.move === cmd.use.move && (u.target ?? null) === (cmd.use.target ?? null))
      if (!ok) throw bad(`${c.uid} cannot use ${cmd.use.move} on ${cmd.use.target}`)
      if (dir !== 'stay' && !legal.stepUses.some((u) => u.move === cmd.use.move && (u.target ?? null) === (cmd.use.target ?? null)))
        throw bad(`${c.uid} has too little energy to step and use ${cmd.use.move}`)
    } else if (c.volatile.charging || c.volatile.recharge) throw bad(`${c.uid} must use its locked move`)
    const dl = { left: -1, right: 1 }[dir] ?? 0
    const dc = { up: -1, down: 1 }[dir] ?? 0
    const key = `${c.side}:${c.pos.lane + dl}:${c.pos.col + dc}`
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
  state.acted = []

  const actions = []
  for (const c of [...allActive(state)].sort((a, b) => (a.uid < b.uid ? -1 : 1))) {
    const cmd = byUid.get(c.uid)
    const dir = cmd.move ?? 'stay'
    if (dir !== 'stay') actions.push({ uid: c.uid, phase: 0, priority: 0, dir })
    if (cmd.use) actions.push({ uid: c.uid, phase: 1, priority: movePriority(state, c, getMove(cmd.use.move)), use: cmd.use })
  }
  for (const a of orderActions(state, actions)) {
    const c = findCombatant(state, a.uid)
    if (c.fainted) continue
    if (a.phase === 0) {
      const from = { ...c.pos }
      applyMove(state, c, a.dir)
      events.push({ t: 'step', uid: c.uid, dir: a.dir, from, to: { ...c.pos }, energy: c.energy })
    } else {
      useMove(state, c, a.use.move, a.use.target, events)
      state.acted.push(c.uid)
    }
    state.over = result(state)
    if (state.over) break
  }
  if (!state.over) {
    endOfTurn(state, events)
    for (const c of allActive(state)) {
      delete c.volatile.protect
      delete c.volatile.flinch
      const before = c.energy
      c.energy = Math.min(ENERGY_MAX, c.energy + ENERGY_REGEN)
      if (c.energy !== before) events.push({ t: 'energy', uid: c.uid, value: c.energy })
    }
    state.over = result(state)
  }
  settle(state, events)
  events.push({ t: 'turnEnd', n: state.turn })
  return events
}
