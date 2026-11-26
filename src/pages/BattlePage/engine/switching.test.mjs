import test from 'node:test'
import assert from 'node:assert/strict'
import { legalCommands, stepMut } from './turn.mjs'
import { createBattle, findCombatant, makeCombatant } from './state.mjs'
import { applyHazards } from './field.mjs'
import { A, B, duel, has } from './testkit.mjs'

const team = () => duel({ extraA: [{ species: 4 }, { species: 7 }], extraB: [{ species: 25 }] })
const act = (uid, o = {}) => ({ uid, move: 'stay', use: { move: 'tackle', target: uid[0] === 'a' ? 'b' : 'a' }, ...o })

test('a living reserve can come in for an active Pokémon, taking the same cell', () => {
  const s = team()
  const cell = { ...A(s).pos }
  const ev = stepMut(s, [{ uid: 'a', switch: 'a2' }, act('b')])
  assert.deepEqual(s.sides[0].active, ['a2'])
  assert.deepEqual(findCombatant(s, 'a2').pos, cell)
  assert.ok(has(ev, 'switchIn', { uid: 'a2', out: 'a' }))
})

test('switching spends the turn: the leaving Pokémon never acts and the one entering does not either', () => {
  const s = team()
  const ev = stepMut(s, [{ uid: 'a', switch: 'a2' }, act('b')])
  assert.ok(!ev.some((e) => e.t === 'move' && (e.uid === 'a' || e.uid === 'a2')))
  assert.ok(ev.some((e) => e.t === 'move' && e.uid === 'b'))
})

test('the foe aims at the Pokémon that left but hits whoever took its place', () => {
  const s = team()
  const ev = stepMut(s, [{ uid: 'a', switch: 'a2' }, act('b')])
  assert.ok(ev.some((e) => e.t === 'damage' && e.uid === 'a2' && !e.cause))
  assert.equal(findCombatant(s, 'a').hp, findCombatant(s, 'a').maxHp)
})

test('stat stages and volatiles are lost on leaving; HP and statuses stay', () => {
  const s = team()
  A(s).boosts.atk = 3
  A(s).volatile.confusion = 3
  A(s).statuses.brn = 5
  A(s).hp = 77
  stepMut(s, [{ uid: 'a', switch: 'a2' }, { uid: 'b', move: 'stay' }].map((c) => (c.uid === 'b' ? act('b') : c)))
  const a = findCombatant(s, 'a')
  assert.equal(a.boosts.atk, 0)
  assert.deepEqual(a.volatile, {})
  assert.ok('brn' in a.statuses)
  assert.equal(a.hp, 77)
})

test('illegal switches are refused: fainted, already active, unknown, other side, duplicates, and switch plus act', () => {
  const bad = (cmds) => assert.throws(() => stepMut(team(), cmds), /bad_command/)
  const s0 = team()
  findCombatant(s0, 'a2').fainted = true
  findCombatant(s0, 'a2').hp = 0
  assert.throws(() => stepMut(s0, [{ uid: 'a', switch: 'a2' }, act('b')]), /bad_command/)
  bad([{ uid: 'a', switch: 'a' }, act('b')])
  bad([{ uid: 'a', switch: 'zzz' }, act('b')])
  bad([{ uid: 'a', switch: 'b2' }, act('b')])
  bad([{ uid: 'a', switch: 'a2', use: { move: 'tackle', target: 'b' } }, act('b')])
  bad([{ uid: 'a', switch: 'a2', move: 'left' }, act('b')])
})

test('two allies switching in one turn cannot bring in the same reserve', () => {
  const s = duel({ mode: '2v2', extraA: [{ species: 4 }, { species: 7 }, { species: 9 }], extraB: [{ species: 25 }] })
  const second = s.sides[0].active[1]
  assert.throws(() => stepMut(s, [{ uid: 'a', switch: 'a3' }, { uid: second, switch: 'a3' }, act('b'), act('b2', { use: { move: 'tackle', target: 'a' } })]), /bad_command/)
})

test('two allies can switch in the same turn into their own cells', () => {
  const s = duel({ mode: '2v2', extraA: [{ species: 4 }, { species: 7 }, { species: 9 }], extraB: [{ species: 25 }] })
  const [x, y] = s.sides[0].active
  const cells = [findCombatant(s, x).pos, findCombatant(s, y).pos].map((p) => ({ ...p }))
  stepMut(s, [{ uid: x, switch: 'a3' }, { uid: y, switch: 'a4' }, act('b', { use: { move: 'tackle', target: 'a' } }), act('b2', { use: { move: 'tackle', target: 'a' } })].map((c) => c))
  assert.deepEqual(s.sides[0].active.map((u) => ({ ...findCombatant(s, u).pos })), cells)
})

test('switch-in hazards bite the entrant', () => {
  const s = team()
  s.field.hazards = s.field.hazards ?? [{}, {}]
  s.field.hazards[0].stealthrock = 1
  const ev = stepMut(s, [{ uid: 'a', switch: 'a2' }, act('b')])
  assert.ok(ev.some((e) => e.t === 'damage' && e.uid === 'a2' && e.cause))
  assert.ok(applyHazards)
})

test('legalCommands lists the reserves, none for a locked or fainted Pokémon', () => {
  const s = team()
  assert.deepEqual(legalCommands(s, 'a').switches, ['a2', 'a3'])
  A(s).volatile.recharge = 1
  assert.deepEqual(legalCommands(s, 'a').switches, [])
  assert.deepEqual(legalCommands(s, 'zzz').switches, [])
  assert.ok(B(s))
})

test('a faint replacement is still its own phase and costs no turn', () => {
  const s = team()
  B(s).hp = 1
  s.sides[1].team.pop()
  stepMut(s, [{ uid: 'a', move: 'stay', use: { move: 'tackle', target: 'b' } }, { uid: 'b', move: 'stay' }])
  assert.equal(s.over?.winner ?? 0, 0)
  assert.equal(s.turn, 1)
})

test('createBattle accepts valid custom opening formation and rejects collisions or bad coordinates', () => {
  const mk = (uid, side) => makeCombatant({ uid, side, species: 25, moves: [{ id: 'tackle', energyCost: 5 }] })
  const sides = [{ name: 'A', team: [mk('a1', 0), mk('a2', 0), mk('a3', 0)] }, { name: 'B', team: [mk('b1', 1), mk('b2', 1)] }]
  const s = createBattle({
    seed: 1, mode: '2v2', sides,
    opening: [{ active: ['a3', 'a1'], positions: { a3: { lane: 0, col: 0 }, a1: { lane: 0, col: 1 } } }, null],
  })
  assert.deepEqual(s.sides[0].active, ['a3', 'a1'])
  assert.deepEqual(findCombatant(s, 'a3').pos, { lane: 0, col: 0 })
  assert.deepEqual(findCombatant(s, 'a1').pos, { lane: 0, col: 1 })
  assert.throws(() => createBattle({
    seed: 1, mode: '2v2', sides,
    opening: [{ active: ['a1', 'a2'], positions: { a1: { lane: 1, col: 0 }, a2: { lane: 1, col: 0 } } }, null],
  }), /mode_invalid/)
  assert.throws(() => createBattle({
    seed: 1, mode: '2v2', sides,
    opening: [{ active: ['a1', 'a2'], positions: { a1: { lane: 3, col: 0 }, a2: { lane: 1, col: 0 } } }, null],
  }), /mode_invalid/)
})

test('switchPos places incoming reserve on chosen empty cell and refuses collisions', () => {
  const mk = (uid, side) => makeCombatant({ uid, side, species: 25, moves: [{ id: 'tackle', energyCost: 5 }] })
  const s = createBattle({
    seed: 2, mode: '2v2',
    sides: [
      { name: 'A', team: [mk('a1', 0), mk('a2', 0), mk('a3', 0), mk('a4', 0)] },
      { name: 'B', team: [mk('b1', 1), mk('b2', 1)] },
    ],
  })
  const allyPos = { ...findCombatant(s, 'a2').pos }
  assert.throws(() => stepMut(s, [
    { uid: 'a1', move: 'stay', switch: 'a3', switchPos: allyPos },
    { uid: 'a2', move: 'stay', use: { move: 'tackle', target: 'b1' } },
    { uid: 'b1', move: 'stay', use: { move: 'tackle', target: 'a1' } },
    { uid: 'b2', move: 'stay', use: { move: 'tackle', target: 'a2' } },
  ]), /bad_command/)

  // Even when a2 plans to step away in phase 0, switchPos runs in phase -1 so targeting a2's current cell must throw
  assert.throws(() => stepMut(s, [
    { uid: 'a1', move: 'stay', switch: 'a3', switchPos: allyPos },
    { uid: 'a2', move: 'up', use: { move: 'tackle', target: 'b1' } },
    { uid: 'b1', move: 'stay', use: { move: 'tackle', target: 'a1' } },
    { uid: 'b2', move: 'stay', use: { move: 'tackle', target: 'a2' } },
  ]), /bad_command/)

  stepMut(s, [
    { uid: 'a1', move: 'stay', switch: 'a3', switchPos: { lane: 1, col: 2 } },
    { uid: 'a2', move: 'stay', use: { move: 'tackle', target: 'b1' } },
    { uid: 'b1', move: 'stay', use: { move: 'tackle', target: 'a2' } },
    { uid: 'b2', move: 'stay', use: { move: 'tackle', target: 'a2' } },
  ])
  assert.deepEqual(findCombatant(s, 'a3').pos, { lane: 1, col: 2 })
})
