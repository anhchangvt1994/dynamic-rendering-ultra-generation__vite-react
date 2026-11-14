// The battle engine's single door: createBattle → step(state, commands) → { state, events }.
export { createBattle, makeCombatant, activeOf, allActive, findCombatant } from './state.mjs'
export { legalCommands, result, stepMut } from './turn.mjs'
import { stepMut } from './turn.mjs'

/** Pure version of stepMut: the input state is left untouched. */
export function step(state, commands) {
  const next = structuredClone(state)
  const events = stepMut(next, commands)
  return { state: next, events }
}
