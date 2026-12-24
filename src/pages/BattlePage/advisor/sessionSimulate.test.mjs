import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { makeCombatant } from '../engine/state.mjs'
import { buildEncounter } from '../encounter.mjs'
import { selectOpeningFormation } from '../auto/formation.mjs'
import { BATTLE_POLICY_VERSION } from '../session/livePolicy.mjs'
import { playSessionEncounter } from './sessionSimulate.mjs'

const member = (uid, species, types, moves) =>
  makeCombatant({ uid, side: 0, species, level: 40, types, stats: { hp: 120, atk: 90, def: 80, spa: 90, spd: 80, spe: 85 }, moves: moves.map((id) => MOVES[id]) })
const team = () => [member('p1', 25, ['electric'], ['thunderbolt', 'protect']), member('p2', 6, ['fire', 'flying'], ['flamethrower', 'earthquake'])]
const gym = GYMS[0]
const rainGym = GYMS.find((g) => g.id === 'kanto-misty')
const input = (over = {}) => ({
  pick: { kind: 'gym', id: gym.id },
  playerTeam: team(),
  playerLevel: 40,
  seed: 11,
  mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
  ...over,
})
const wildInput = () => input({
  pick: { kind: 'pokemon', id: 19 },
  mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: 'kanto' },
})
const VALID = [0, 1, 'draw', 'timeout']

test('a simultaneous player replacement near the cap spends no command turns; turns counts completed engine turns', () => {
  const reserves = [...team(), ...team().map((c, i) => ({ ...c, uid: `reserve${i}` }))]
  let finalState
  let replacements = 0
  const out = playSessionEncounter(input({ playerTeam: reserves, observe: (session) => {
    finalState = session.state
    finalState.started = true
    finalState.turn = 149
    const active = finalState.sides[0].active
    assert.equal(active.length, 2)
    for (const uid of active) {
      const c = finalState.sides[0].team.find((x) => x.uid === uid)
      c.fainted = true
      c.hp = 0
    }
    finalState.phase = 'replace'
    finalState.pending = active.map((_, slot) => ({ side: 0, slot }))
    const replace = session.submitReplacement
    session.submitReplacement = (...args) => {
      const before = session.turn
      const r = replace(...args)
      replacements++
      assert.equal(session.turn, before)
      assert.equal(session.pending().length, 0)
      return r
    }
  } }))
  assert.equal(replacements, 1)
  assert.equal(finalState.turn, 150, 'play only the remaining command turn, not another 149 iterations')
  assert.equal(out.turns, finalState.turn)
  assert.equal(out.stat.turns, out.turns)
})

test('an explicit simulation horizon preserves unresolved outcomes rather than forcing a result', () => {
  const out = playSessionEncounter(input({ maxTurns: 1, observe: session => {
    for (const side of session.state.sides) for (const c of side.team) { c.hp = 100000; c.maxHp = 100000 }
  } }))
  assert.equal(out.turns, 1)
  assert.equal(out.winner, 'timeout')
  assert.throws(() => playSessionEncounter(input({ maxTurns: 0 })), /maxTurns/)
})

test('the same input always gives the same battle, with a valid winner and a turn count under the cap', () => {
  const a = playSessionEncounter(input())
  const b = playSessionEncounter(input())
  assert.deepEqual([a.winner, a.turns, a.edge], [b.winner, b.turns, b.edge])
  assert.ok(VALID.includes(a.winner))
  assert.ok(Number.isInteger(a.turns) && a.turns >= 0 && a.turns < 150)
  assert.ok(Number.isFinite(a.edge))
  assert.ok(Array.isArray(a.foes) && a.foes.length > 0 && a.mode && a.stat)
})

test('the team passed in is left untouched and an empty team is reported as blocked', () => {
  const t = team()
  const before = JSON.stringify(t)
  playSessionEncounter(input({ playerTeam: t }))
  assert.equal(JSON.stringify(t), before)
  assert.ok(playSessionEncounter(input({ playerTeam: [] })).blocked)
})

test('the result says which battle policy produced it', () => {
  assert.equal(playSessionEncounter(input()).policyVersion, BATTLE_POLICY_VERSION)
})

test('the battle is built like the real game: roles for both sides and the opponent opening formation', () => {
  let seen = null
  playSessionEncounter(input({ observe: (session) => { seen = { roles: { ...session.state.tacticalRoles }, uids: session.state.sides.flatMap((s) => s.team.map((c) => c.uid)), foeActive: [...session.state.sides[1].active] } } }))
  assert.ok(seen)
  assert.deepEqual(Object.keys(seen.roles).sort(), [...seen.uids].sort())
  const built = buildEncounter(input())
  const form = selectOpeningFormation(built.sides[1].team, built.sides[0].team, built.mode, { rolesByPokemon: built.enemyRoles }, { startCol: 1 })
  assert.ok(form?.activeUids?.length, 'the fixture must give the gym leader a formation, otherwise this proves nothing')
  assert.deepEqual(seen.foeActive, form.activeUids)
})

test('an arena with default weather starts the battle in that weather', () => {
  let weather
  playSessionEncounter(input({
    pick: { kind: 'gym', id: rainGym.id },
    mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: rainGym.region },
    observe: (session) => { weather = session.state.field.weather },
  }))
  assert.equal(weather, 'rain')
})

test('a wild Pokemon has no opponent formation but the battle still plays out to a valid result', () => {
  let foeActive
  const out = playSessionEncounter({ ...wildInput(), observe: (session) => { foeActive = session.state.sides[1].active.length } })
  assert.equal(foeActive, 1)
  assert.ok(VALID.includes(out.winner))
  assert.equal(out.mode, '1v1')
})
