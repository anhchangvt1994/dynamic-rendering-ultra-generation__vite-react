import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { createBattle, makeCombatant } from '../engine/state.mjs'
import { buildEncounter } from '../encounter.mjs'
import { selectOpeningFormation } from '../auto/formation.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { decideAutoCommands } from '../engine/auto.mjs'
import { aiLevel } from '../ai/levels.mjs'
import { createSession } from './session.mjs'
import { handle } from './aiProtocol.mjs'
import { BATTLE_POLICY_VERSION, applyPlayerEmergency, buildOpening, enemyChooseOpts, switchMarks } from './livePolicy.mjs'

const member = (uid, species, types, moves) =>
  makeCombatant({ uid, side: 0, species, level: 40, types, stats: { hp: 120, atk: 90, def: 80, spa: 90, spd: 80, spe: 85 }, moves: moves.map((id) => MOVES[id]) })
const team = () => [member('p1', 25, ['electric'], ['thunderbolt', 'protect']), member('p2', 6, ['fire', 'flying'], ['flamethrower', 'earthquake'])]
const gym = GYMS[0]
const gymBuilt = () => buildEncounter({
  pick: { kind: 'gym', id: gym.id }, playerTeam: team(), playerLevel: 40, seed: 11,
  mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
})
const wildBuilt = () => buildEncounter({
  pick: { kind: 'pokemon', id: 19 }, playerTeam: team(), playerLevel: 40, seed: 11,
  mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: 'kanto' },
})
// What index.tsx always computed, written out independently of buildOpening.
const asOpening = (form) => (form?.activeUids?.length ? { active: form.activeUids, positions: form.positions } : null)

test('the policy version is a positive integer that data generators can stamp', () => {
  assert.ok(Number.isInteger(BATTLE_POLICY_VERSION) && BATTLE_POLICY_VERSION >= 1)
})

test('a gym with Auto on gets an opening formation for both sides, built the way the battle page always did', () => {
  const built = gymBuilt()
  const cfg = defaultAutoConfig()
  const out = buildOpening({ built, autoCfg: cfg, autoStart: true })
  const mine = asOpening(selectOpeningFormation(built.sides[0].team, built.sides[1].team, built.mode, cfg, { startCol: 1 }))
  const foe = asOpening(selectOpeningFormation(built.sides[1].team, built.sides[0].team, built.mode, { rolesByPokemon: built.enemyRoles }, { startCol: 1 }))
  assert.ok(foe, 'the fixture must give the gym leader a formation, otherwise this test proves nothing')
  assert.deepEqual(out, [mine, foe])
})

test('with Auto off the player keeps no pre-arranged formation but a trainer opponent still has one', () => {
  const out = buildOpening({ built: gymBuilt(), autoCfg: defaultAutoConfig(), autoStart: false })
  assert.equal(out[0], null)
  assert.ok(out[1])
})

test('a wild Pokemon never gets an opponent formation, and nothing at all when Auto is off', () => {
  assert.equal(buildOpening({ built: wildBuilt(), autoCfg: defaultAutoConfig(), autoStart: false }), null)
  const on = buildOpening({ built: wildBuilt(), autoCfg: defaultAutoConfig(), autoStart: true })
  assert.equal(on?.[1] ?? null, null)
})

test('the opponent request carries the level, tactical mode, switch memory, roles and a per-turn seed', () => {
  const level = aiLevel('gym')
  const roles = { e1: ['sweeper'] }
  const opts = enemyChooseOpts({ level, lastSwitched: { 0: 3 }, tacticalRoles: roles, seed: 100, turn: 7 })
  assert.equal(opts.tactical, true)
  assert.deepEqual(opts.lastSwitched, { 0: 3 })
  assert.deepEqual(opts.config, { rolesByPokemon: roles })
  assert.equal(opts.seed, 107)
  assert.equal(opts.evals, level.evals)
  assert.equal(opts.budgetMs, level.budgetMs)
})

test('the AI protocol answers that request with the opponent Auto commands', () => {
  const built = gymBuilt()
  const cfg = defaultAutoConfig()
  const opening = buildOpening({ built, autoCfg: cfg, autoStart: true })
  const session = createSession({ ...built, ...(opening ? { opening } : {}), autoConfig: cfg }, 11)
  const state = structuredClone(session.state)
  const answer = handle({
    id: 1, type: 'choose', state, side: 1,
    opts: enemyChooseOpts({ level: aiLevel(built.ai), lastSwitched: session.enemyLastSwitched(), tacticalRoles: state.tacticalRoles, seed: 11, turn: session.turn }),
  })
  const direct = decideAutoCommands(structuredClone(session.state), { rolesByPokemon: session.state.tacticalRoles }, { side: 1, lastSwitched: {}, maxJoints: 10, maxReplies: 3 })
  assert.equal(answer.type, 'commands')
  assert.deepEqual(answer.commands, direct.commands)
})

test('switchMarks remembers, per active slot, the turn a switch lands on, and ignores everything else', () => {
  const commands = [
    { uid: 'b', switch: 'x' },
    { uid: 'a', use: { move: 'tackle' } },
    { uid: 'ghost', switch: 'y' },
  ]
  assert.deepEqual(switchMarks(commands, ['a', 'b'], 4), { 1: 5 })
  assert.deepEqual(switchMarks([], ['a', 'b'], 4), {})
})

const emergencyFixture = () => {
  const mk = (uid, side, species, types, moves, learn = null) => makeCombatant({
    uid, side, species, level: 50, types,
    stats: { hp: 140, atk: 70, def: 80, spa: 150, spd: 110, spe: 130 },
    moves: moves.map((id) => ({ id, energyCost: 10 })),
    build: { moves: [...moves], battleLearnset: learn ? learn.map((move) => ({ move })) : null },
  })
  const p1 = mk('p1', 0, 65, ['psychic'], ['psychic', 'reflect', 'future-sight', 'zen-headbutt'], ['shadow-ball', 'focus-blast', 'energy-ball', 'dazzling-gleam'])
  const p2 = mk('p2', 0, 150, ['psychic'], ['psychic', 'future-sight'], ['aura-sphere', 'flamethrower', 'ice-beam'])
  const f1 = mk('f1', 1, 1002, ['dark', 'ice'], ['tackle'], ['surf'])
  return createBattle({ seed: 5, mode: '2v2', sides: [{ team: [p1, p2] }, { team: [f1] }] })
}

test('applyPlayerEmergency applies every planned swap through the given replaceMove', () => {
  const calls = []
  const n = applyPlayerEmergency(emergencyFixture(), null, (uid, slot, moveId) => { calls.push([uid, slot, moveId]) })
  assert.deepEqual(calls, [['p1', 1, 'focus-blast'], ['p2', 1, 'flamethrower']])
  assert.equal(n, 2)
})

test('a swap that is refused does not stop the next one and never throws out', () => {
  const calls = []
  const n = applyPlayerEmergency(emergencyFixture(), null, (uid, slot, moveId) => {
    calls.push(uid)
    if (uid === 'p1') throw new Error('deferred')
  })
  assert.deepEqual(calls, ['p1', 'p2'])
  assert.equal(n, 1)
})
