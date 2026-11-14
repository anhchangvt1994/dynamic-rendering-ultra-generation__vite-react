import { bestReplacement } from '../ai/policy.mjs'
import { createBattle } from '../engine/state.mjs'
import { legalCommands, result, stepMut } from '../engine/turn.mjs'
import { allActive } from '../engine/state.mjs'

const bad = (why) => Object.assign(new Error(`bad_command: ${why}`), { code: 'bad_command' })

/**
 * One battle from the UI's point of view. The engine does the rules; this keeps the state, refuses a turn that was
 * already played (so a double tap or a replay never steps twice) and answers for the opponent when asked.
 * `setup = { mode, sides, arena, field }` (from buildEncounter) plus a `seed`.
 */
export function createSession(setup, seed = 1) {
  const state = createBattle({ seed, mode: setup.mode, sides: setup.sides, terrain: setup.arena, weather: setup.field?.weather ?? null })
  const positions = () => Object.fromEntries(allActive(state).map((c) => [c.uid, { side: c.side, lane: c.pos.lane, col: c.pos.col }]))

  return {
    get state() { return state },
    get turn() { return state.turn },
    get phase() { return state.phase },
    positions,
    result: () => result(state),
    legal: (uid) => legalCommands(state, uid),
    /** The player's slots that still need a replacement, with who could come in. */
    pending() {
      if (state.phase !== 'replace') return []
      return state.pending.filter((p) => p.side === 0).map((p) => ({ ...p, options: state.sides[0].team.filter((c) => !c.fainted && !state.sides[0].active.includes(c.uid)).map((c) => c.uid) }))
    },
    /**
     * Play turn number `turn + 1`. `playerCommands` for side 0 and `aiCommands` for side 1. Returns the events, or
     * { stale: true } when that turn was already played.
     */
    submit(turn, playerCommands, aiCommands) {
      if (turn !== state.turn) return { stale: true, events: [] }
      if (state.phase !== 'command') throw bad(`not accepting turn commands in phase ${state.phase}`)
      return { stale: false, events: stepMut(state, [...playerCommands, ...aiCommands]) }
    },
    /** Answer the pending replacements: the player's pick for side 0, the best match for the AI side. */
    submitReplacement(turn, uid) {
      if (turn !== state.turn || state.phase !== 'replace') return { stale: true, events: [] }
      const commands = []
      const taken = []
      for (const p of state.pending) {
        const pick = p.side === 0 ? uid : bestReplacement(state, p.side, taken)
        taken.push(pick)
        commands.push({ replace: { side: p.side, uid: pick } })
      }
      return { stale: false, events: stepMut(state, commands) }
    },
  }
}
