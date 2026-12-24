import { buildEncounter } from '../encounter.mjs'
import { aiLevel, scaleLevel } from '../ai/levels.mjs'
import { decideAutoCommands, decideAutoReplacement } from '../engine/auto.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { createSession } from '../session/session.mjs'
import { handle } from '../session/aiProtocol.mjs'
import { BATTLE_POLICY_VERSION, applyPlayerEmergency, buildOpening, enemyChooseOpts, switchMarks } from '../session/livePolicy.mjs'
import { createStatTracker } from './simulate.mjs'

/**
 * One whole battle played the way the game plays it: the real `createSession`, the real AI protocol (`aiProtocol.handle`,
 * what the Worker runs) for the opponent, and Auto for the player through the same helpers the battle screen uses
 * (`livePolicy.mjs`: opening formation, opponent request, emergency move swaps, switch memory).
 *
 * Known differences from a person playing on a device, kept visible rather than hidden:
 * - the player is Auto, not a manual player;
 * - the Worker's deadline fallback (a slow device gets a weaker answer) is not modelled: every answer is the full one;
 * - opening effects are initialized by createSession before either side chooses its first commands;
 * - the player's emergency swaps use `build.battleLearnset` of each member only (the game also loads learnsets from the server).
 *
 * `playerTeam` is cloned, never mutated. `observe(session)` (optional) is called once, right after the session is created.
 * Returns { blocked } when the encounter cannot start, otherwise { winner: 0 | 1 | 'draw' | 'timeout', edge, turns, mode, foes, stat, policyVersion }.
 * `playEncounter` (simulate.mjs) is the older, different policy.
 */
export function playSessionEncounter({
  pick,
  playerTeam,
  playerLevel,
  seed,
  mapContext,
  cfg = defaultAutoConfig(),
  observe = null,
  maxTurns = 150,
}) {
  if (!Number.isSafeInteger(maxTurns) || maxTurns < 1 || maxTurns > 1000) throw new RangeError('maxTurns must be an integer in [1,1000]')
  const built = buildEncounter({ pick, playerTeam: structuredClone(playerTeam), playerLevel, seed, mapContext })
  if (built.blocked) return { blocked: built.blocked }
  const opening = buildOpening({ built, autoCfg: cfg, autoStart: true })
  const session = createSession({ ...built, ...(opening ? { opening } : {}), autoConfig: cfg, pick }, seed)
  observe?.(session)
  const state = session.state
  const level = scaleLevel(aiLevel(built.ai), 1)
  const lastSwitched = {}
  const { stat, note } = createStatTracker(new Set(state.sides[0].team.map((c) => c.uid)))

  // Replacements do not advance the engine turn and must not spend the command-turn allowance.
  // Unlike the legacy simulator, `turns` is the count of completed engine turns, not a phase-loop index.
  while (session.turn < maxTurns && !state.over) {
    stat.turns = session.turn
    if (state.phase === 'replace') {
      const picks = decideAutoReplacement(state, session.pending(), cfg)
      note(session.submitReplacement(session.turn, picks).events)
      continue
    }
    applyPlayerEmergency(state, null, (uid, slot, moveId) => session.replaceMove(uid, slot, moveId))
    const turnAtDispatch = session.turn
    const activeIdsAtDispatch = [...state.sides[0].active]
    const mine = decideAutoCommands(structuredClone(state), cfg, { lastSwitched })
    const answer = handle({
      id: turnAtDispatch,
      type: 'choose',
      state: structuredClone(state),
      side: 1,
      opts: enemyChooseOpts({ level, lastSwitched: session.enemyLastSwitched(), tacticalRoles: state.tacticalRoles, seed, turn: turnAtDispatch }),
    })
    if (answer.type !== 'commands') throw new Error(`opponent AI failed: ${answer.message ?? answer.type}`)
    const result = session.submit(turnAtDispatch, mine.commands, answer.commands)
    for (const c of mine.commands) if (c.switch) stat.switches++
    Object.assign(lastSwitched, switchMarks(mine.commands, activeIdsAtDispatch, turnAtDispatch))
    stat.turns = session.turn
    note(result.events)
  }
  stat.turns = session.turn

  const share = (i) => state.sides[i].team.reduce((t, m) => t + m.hp / m.maxHp, 0) / state.sides[i].team.length
  return {
    mode: built.mode,
    foes: built.sides[1].team.map((c) => ({ species: c.species, level: c.level })),
    winner: state.over?.winner ?? 'timeout',
    edge: +(share(0) - share(1)).toFixed(3),
    turns: stat.turns,
    stat,
    policyVersion: BATTLE_POLICY_VERSION,
  }
}
