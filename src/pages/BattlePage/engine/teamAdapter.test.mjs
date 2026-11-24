import test from 'node:test'
import assert from 'node:assert/strict'
import { battleBlockReason, canBattle, combatantFromBuild, computeStats, usableMoves } from './teamAdapter.mjs'

const build = {
  level: 42, stats: [151, 122, 98, 141, 88, 117], iv: [31, 30, 29, 28, 27, 26], ev: [252, 4, 0, 0, 252, 0],
  nature: 4, ability: { name: 'solar-power', hidden: true, slot: 3 },
  moves: ['flamethrower', null, 'protect', 'tackle'],
}

test('stats follow the official formula and team eligibility is preserved', () => {
  assert.deepEqual(computeStats([35, 55, 40, 50, 50, 90], 50, { iv: 31, ev: 0 }), [110, 75, 60, 70, 70, 110])
  assert.equal(computeStats([35, 55, 40, 50, 50, 90], 50, { iv: 31, ev: 0, nature: { atk: 1.1 } })[1], Math.floor(75 * 1.1))
  assert.equal(canBattle([null, 'id']), true)
  assert.equal(canBattle([null]), false)
  assert.match(battleBlockReason([]), /đội/i)
  assert.deepEqual(usableMoves(['not-a-move', 'tackle']).map((move) => move.id), ['tackle'])
  assert.deepEqual(usableMoves([{ move: 'tackle' }, { id: 'counter' }]).map((move) => move.id), ['tackle', 'counter'])
})

test('combatant preserves the exact player build and ordered configured move slots', () => {
  const result = combatantFromBuild(build, 6, { uid: 'owned-1', side: 0 })
  assert.deepEqual(result.stats, { hp: 151, atk: 122, def: 98, spa: 141, spd: 88, spe: 117 })
  assert.deepEqual(result.build, { ...build, moves: ['flamethrower', null, 'protect', 'tackle'], unsupportedMoves: [] })
  assert.deepEqual(result.moves.map((m) => m.id), ['flamethrower', 'protect', 'tackle'])
})

test('combatant rejects missing or malformed authoritative build stats', () => {
  assert.throws(() => combatantFromBuild({ ...build, stats: [1, 2] }, 6, { uid: 'owned-1', side: 0 }), /sáu chỉ số/i)
})

test('every configured move is brought in, including ones that used to be unsupported; ids battle data lacks are skipped but reported', () => {
  const c = combatantFromBuild({ ...build, moves: ['flamethrower', 'belly-drum', 'sucker-punch', 'not-a-battle-move'] }, 6, { uid: 'owned-1', side: 0 })
  assert.deepEqual(c.moves.map((m) => m.id), ['flamethrower', 'belly-drum', 'sucker-punch'])
  assert.deepEqual(c.build.unsupportedMoves, ['not-a-battle-move'])
  assert.deepEqual(c.build.moves, ['flamethrower', 'belly-drum', 'sucker-punch', 'not-a-battle-move'])
})

test('a Pokémon with no playable move at all is refused with its name and the moves', () => {
  assert.throws(() => combatantFromBuild({ ...build, moves: ['not-a-battle-move', null, null, null] }, 6, { uid: 'id-1', side: 0, label: 'Snorlax' }), (e) => /Snorlax/.test(e.message) && /not-a-battle-move/.test(e.message) && !/id-1/.test(e.message))
})
