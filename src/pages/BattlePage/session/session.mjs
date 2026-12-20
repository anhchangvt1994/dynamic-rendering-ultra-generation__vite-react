import { bestReplacement } from '../ai/policy.mjs'
import { START_COL } from '../engine/constants.mjs'
import { startBattle } from '../engine/entry.mjs'
import { rolesForMember } from '../auto/roles.mjs'
import { decideAutoReplacement } from '../engine/auto.mjs'
import { learnsetRowsFor } from '../data/canonicalLearnsets.mjs'
import { replaceEmergencyMove } from '../engine/emergencyMove.mjs'
import { planEmergencyAuto } from './emergencyAuto.mjs'
import { createBattle, findCombatant } from '../engine/state.mjs'
import { legalCommands, result, stepMut } from '../engine/turn.mjs'
import { allActive } from '../engine/state.mjs'

const bad = (why) => Object.assign(new Error(`bad_command: ${why}`), { code: 'bad_command' })

/**
 * One battle from the UI's point of view. The engine does the rules; this keeps the state, refuses a turn that was
 * already played (so a double tap or a replay never steps twice) and answers for the opponent when asked.
 * `setup = { mode, sides, arena, field }` (from buildEncounter) plus a `seed`.
 */
export function createSession(setup, seed = 1) {
  const cloned = structuredClone(setup)
  const state = createBattle({
    seed,
    mode: cloned.mode,
    sides: cloned.sides,
    terrain: cloned.arena,
    weather: cloned.field?.weather ?? null,
    startCol: START_COL,
    opening: cloned.opening ?? null,
  })
  // Decisions must see entry weather/boosts/volatile state. Keep opening events for playback.
  let openingEvents = []
  state.started = true
  startBattle(state, openingEvents)
  const enemyConfig = { rolesByPokemon: cloned.enemyRoles ?? {} }
  state.tacticalRoles = Object.fromEntries(state.sides.flatMap((s) => s.team).map((c) => [c.uid, rolesForMember(c.side === 0 ? cloned.autoConfig : enemyConfig, c.uid, c)]))
  let revision = 0
  const enemyLastSwitched = {}
  /** Side 1's once-per-Pokémon emergency swap is applied as the command phase opens, before the AI picks its commands. */
  const enemySwap = () => {
    if (cloned.ai === 'wild' || state.phase !== 'command' || state.over) return
    for (const swap of planEmergencyAuto(state, null, { side: 1 })) {
      const c = findCombatant(state, swap.uid)
      if (c) {
        try { replaceEmergencyMove(state, swap.uid, swap.slot, swap.moveId, learnsetRowsFor(c.species), { allowSide1: true }) } catch { /* ignore */ }
      }
    }
  }
  enemySwap()
  const positions = () => Object.fromEntries(allActive(state).map((c) => [c.uid, { side: c.side, lane: c.pos.lane, col: c.pos.col }]))

  /** The AI answers its own replacements with tactical survival & role placement: the player is only asked when one of their Pokémon fell. */
  const aiReplaces = (events) => {
    while (state.phase === 'replace' && !state.pending.some((p) => p.side === 0)) {
      const picks = decideAutoReplacement(state, state.pending, enemyConfig, { side: 1 })
      const taken = []
      const commands = state.pending.map((p, idx) => {
        const chosen = picks[idx]
        const uid = chosen?.uid ?? bestReplacement(state, p.side, taken)
        taken.push(uid)
        return { replace: { side: p.side, uid, ...(chosen?.pos ? { pos: chosen.pos } : {}) } }
      })
      events.push(...stepMut(state, commands))
    }
    return events
  }

  return {
    get state() { return state },
    get turn() { return state.turn },
    get phase() { return state.phase },
    get revision() { return revision },
    positions,
    result: () => result(state),
    legal: (uid) => legalCommands(state, uid),
    /** Replace one move slot temporarily for an immunity-stranded player active Pokémon without spending a turn. */
    replaceMove(uid, slot, moveId, learnsetOverride = null) {
      if (state.phase !== 'command' || state.over) throw Object.assign(new Error('Chưa thể đổi chiêu lúc này.'), { code: 'bad_emergency_move' })
      const c = findCombatant(state, uid)
      const learnset = learnsetOverride ?? c?.build?.battleLearnset ?? null
      const change = replaceEmergencyMove(state, uid, slot, moveId, learnset)
      revision++
      return change
    },
    setRoles(cfg) {
      state.tacticalRoles = Object.fromEntries(state.sides.flatMap((s) => s.team).map((c) => [c.uid, rolesForMember(c.side === 0 ? cfg : enemyConfig, c.uid, c)]))
      revision++
    },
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
      const switchedSlots = aiCommands.filter((c) => c.switch !== undefined).map((c) => state.sides[1].active.indexOf(c.uid)).filter((s) => s >= 0)
      const turnEvents = stepMut(state, [...playerCommands, ...aiCommands])
      const events = aiReplaces([...openingEvents, ...turnEvents])
      openingEvents = []
      for (const s of switchedSlots) enemyLastSwitched[s] = state.turn
      enemySwap()
      revision++
      return { stale: false, events }
    },
    /**
     * Answer the pending replacements: `picks` (a uid or one uid per empty slot of side 0, in slot order) for the player,
     * the best match for the AI side. A missing, repeated or illegal pick is replaced by the best reserve left, so a
     * bad answer can never leave the battle waiting.
     */
    submitReplacement(turn, picks) {
      if (turn !== state.turn || state.phase !== 'replace') return { stale: true, events: [] }
      const want = [picks].flat().filter(Boolean)
      const commands = []
      const taken = []
      const legal = (side, uid) => uid && !taken.includes(uid) && state.sides[side].team.some((c) => c.uid === uid && !c.fainted && !state.sides[side].active.includes(c.uid))
      let mine = 0
      const aiPicks = state.pending.some((p) => p.side === 1)
        ? decideAutoReplacement(state, state.pending.filter((p) => p.side === 1), enemyConfig, { side: 1 })
        : []
      let aiIdx = 0
      for (const p of state.pending) {
        if (p.side === 0) {
          const raw = want[mine++]
          const asked = typeof raw === 'string' ? raw : raw?.uid ?? null
          const pos = raw && typeof raw === 'object' ? raw.pos ?? null : null
          const pick = legal(0, asked) ? asked : bestReplacement(state, 0, taken)
          taken.push(pick)
          commands.push({ replace: { side: 0, uid: pick, ...(pos ? { pos } : {}) } })
        } else {
          const chosen = aiPicks[aiIdx++]
          const pick = legal(1, chosen?.uid) ? chosen.uid : bestReplacement(state, 1, taken)
          taken.push(pick)
          commands.push({ replace: { side: 1, uid: pick, ...(chosen?.pos ? { pos: chosen.pos } : {}) } })
        }
      }
      const events = aiReplaces(stepMut(state, commands))
      enemySwap()
      revision++
      return { stale: false, events }
    },
    /** Side 1 slots that switched, by active slot -> the turn they switched into (stops switch ping-pong). */
    enemyLastSwitched: () => ({ ...enemyLastSwitched }),
  }
}
