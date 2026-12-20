import { selectOpeningFormation } from '../auto/formation.mjs'
import { planEmergencyAuto } from './emergencyAuto.mjs'

/**
 * Pure pieces of the live battle policy that used to live inside React components (the battle page, useBattle, GameSheet).
 * The game and the offline simulator (advisor/sessionSimulate.mjs) both call these, so they cannot drift apart.
 * Bump BATTLE_POLICY_VERSION whenever a change here (or in the session/AI it drives) can change how a battle is played,
 * so generated data can say which policy produced it.
 */
export const BATTLE_POLICY_VERSION = 2

const asOpening = (form) => (form?.activeUids?.length ? { active: form.activeUids, positions: form.positions } : null)

/**
 * The request the game sends the AI for the opponent (side 1): its level, tactical Auto mode with its own roles,
 * the slots it switched recently, and a seed that moves with the turn. `level` is already speed-scaled by the caller.
 */
export function enemyChooseOpts({ level, lastSwitched, tacticalRoles, seed, turn }) {
  return {
    ...level,
    tactical: true,
    lastSwitched,
    config: { rolesByPokemon: tacticalRoles },
    seed: seed + turn,
  }
}

/**
 * Auto's emergency move swaps for the player's Pokémon that cannot hurt the foe, applied one by one through
 * `replaceMove(uid, slot, moveId)`. A swap that is refused (deferred, invalid) is skipped without stopping the rest.
 * Returns how many swaps were applied.
 */
export function applyPlayerEmergency(state, learnsetOverrides, replaceMove) {
  let applied = 0
  for (const swap of planEmergencyAuto(state, learnsetOverrides)) {
    try {
      replaceMove(swap.uid, swap.slot, swap.moveId)
      applied++
    } catch { /* deferred or invalid: leave this one */ }
  }
  return applied
}

/**
 * Which active slots switched this turn, as { slot: turn the switch lands on } (the engine bumps the turn while playing,
 * so the next turn sees `turnAtDispatch + 1`). Stops switch ping-pong when passed back as `lastSwitched`.
 */
export function switchMarks(commands, activeIdsAtDispatch, turnAtDispatch) {
  const marks = {}
  for (const cmd of commands) {
    if (!('switch' in cmd) || !cmd.switch) continue
    const slot = activeIdsAtDispatch.indexOf(cmd.uid)
    if (slot >= 0) marks[slot] = turnAtDispatch + 1
  }
  return marks
}

/**
 * The pre-arranged opening formation of each side: the player's only when Auto is on, the opponent's for every trainer
 * (never for a wild Pokémon). Returns [playerOpening | null, opponentOpening | null], or null when neither side has one.
 */
export function buildOpening({ built, autoCfg, autoStart }) {
  const mine = autoStart
    ? asOpening(selectOpeningFormation(built.sides[0].team, built.sides[1].team, built.mode, autoCfg, { startCol: 1 }))
    : null
  const foe = built.ai !== 'wild'
    ? asOpening(selectOpeningFormation(built.sides[1].team, built.sides[0].team, built.mode, { rolesByPokemon: built.enemyRoles }, { startCol: 1 }))
    : null
  return mine || foe ? [mine, foe] : null
}
