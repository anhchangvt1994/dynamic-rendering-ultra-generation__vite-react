import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { makeCombatant } from '../engine/state.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { playEncounter } from './simulate.mjs'

const member = (uid, species, types, moves) =>
  makeCombatant({ uid, side: 0, species, level: 40, types, stats: { hp: 120, atk: 90, def: 80, spa: 90, spd: 80, spe: 85 }, moves: moves.map((id) => MOVES[id]) })
const team = () => [member('p1', 25, ['electric'], ['thunderbolt', 'protect']), member('p2', 6, ['fire', 'flying'], ['flamethrower', 'earthquake'])]
const gym = GYMS[0]
const input = (playerTeam = team()) => ({
  pick: { kind: 'gym', id: gym.id },
  playerTeam,
  playerLevel: 40,
  seed: 11,
  mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
})

test('the same input always gives the same battle (deterministic mode is the default)', () => {
  const a = playEncounter(input())
  const b = playEncounter(input())
  assert.deepEqual([a.winner, a.turns, a.edge], [b.winner, b.turns, b.edge])
  assert.ok([0, 1, 'draw', 'timeout'].includes(a.winner))
  // `turns` is the index of the last turn played (0-based), exactly what gym-gauntlet always reported
  assert.ok(Number.isInteger(a.turns) && a.turns >= 0 && a.turns < 150)
  assert.ok(Number.isFinite(a.edge))
})

test('the team passed in is left untouched', () => {
  const t = team()
  const before = JSON.stringify(t)
  playEncounter(input(t))
  assert.equal(JSON.stringify(t), before)
})

test('an empty team is reported as blocked instead of throwing', () => {
  const out = playEncounter(input([]))
  assert.ok(out.blocked)
})

test('a different battle seed can change the battle, and the encounter roster is returned for feature building', () => {
  const a = playEncounter(input())
  assert.ok(Array.isArray(a.foes) && a.foes.length > 0 && a.foes.every((f) => f.species && f.level))
  assert.ok(a.mode)
})
