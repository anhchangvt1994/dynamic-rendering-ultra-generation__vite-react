import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, makeCombatant } from './state.mjs'
import { applyMove, applyPath, distance, legalMoves, lineTarget, spatialFactors } from './grid.mjs'

const mk = (uid, side, pos) => makeCombatant({ uid, side, species: 25, pos })
const duel = (a, b) => createBattle({ seed: 1, mode: '1v1', sides: [{ name: 'A', team: [a] }, { name: 'B', team: [b] }], terrain: 'grass' })
const place = (c, lane, col) => { c.pos = { lane, col } }
const mv = (spatial, extra = {}) => ({ id: 'x', spatial, acc: 100, ...extra })
const f = (n) => n / 4096

test('legal moves stay on the 3×3 grid and off occupied cells', () => {
  const a = mk('a', 0, { lane: 0, col: 0 })
  const s = duel(a, mk('b', 1, { lane: 1, col: 0 }))
  const me = s.sides[0].team[0]
  place(me, 0, 0)
  assert.deepEqual(legalMoves(s, me).sort(), ['down', 'right', 'stay'])
  place(me, 2, 2)
  assert.deepEqual(legalMoves(s, me).sort(), ['left', 'stay', 'up'])
})
test('a step costs energy and is impossible without it', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const me = s.sides[0].team[0]
  assert.ok(legalMoves(s, me).includes('down'))
  applyMove(s, me, 'down')
  assert.equal(me.energy, 80)
  me.energy = 19
  assert.deepEqual(legalMoves(s, me), ['stay'])
  assert.throws(() => applyMove(s, me, 'down'), /bad_command/)
})
test('an ally blocks a cell in 2v2', () => {
  const s = createBattle({ seed: 1, mode: '2v2', sides: [{ name: 'A', team: [mk('a1', 0), mk('a2', 0)] }, { name: 'B', team: [mk('b1', 1), mk('b2', 1)] }], terrain: 'grass' })
  const [a1, a2] = s.sides[0].team
  place(a1, 0, 0)
  place(a2, 1, 0)
  // S1: the ally's cell may be chosen (it may leave first); walking into it while it is still there is blocked
  assert.ok(legalMoves(s, a1).includes('right'))
  const ev = []
  assert.deepEqual(applyPath(s, a1, ['right'], ev), { moved: 0 })
  assert.equal(ev[0].t, 'blocked')
  assert.equal(ev[0].reason, 'occupied')
  assert.deepEqual(a1.pos, { lane: 0, col: 0 })
  applyMove(s, a1, 'down')
  assert.deepEqual(a1.pos, { lane: 0, col: 1 })
})
test('distance counts both columns plus the lateral gap', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const [a, b] = [s.sides[0].team[0], s.sides[1].team[0]]
  place(a, 1, 0); place(b, 1, 0)
  assert.equal(distance(a, b), 1)
  place(a, 1, 2); place(b, 1, 1)
  assert.equal(distance(a, b), 4)
  place(b, 0, 1)
  assert.equal(distance(a, b), 5)
})
test('line moves are dodged by leaving the aimed lane', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const [a, b] = [s.sides[0].team[0], s.sides[1].team[0]]
  place(a, 1, 0); place(b, 1, 0)
  assert.equal(spatialFactors(mv('line'), a, b, { aim: { lane: 1, col: 0 } }).dodged, false)
  place(b, 0, 0)
  assert.equal(spatialFactors(mv('line'), a, b, { aim: { lane: 1, col: 0 } }).dodged, true)
  assert.equal(spatialFactors(mv('long'), a, b, { aim: { lane: 1, col: 0 } }).dodged, true)
  for (const k of ['homing', 'melee']) assert.equal(spatialFactors(mv(k), a, b, { aim: { lane: 1, col: 0 } }).dodged, false)
})
test('lineTarget hits the first occupant of the aimed lane, or nothing', () => {
  const s = createBattle({ seed: 1, mode: '2v2', sides: [{ name: 'A', team: [mk('a1', 0), mk('a2', 0)] }, { name: 'B', team: [mk('b1', 1), mk('b2', 1)] }], terrain: 'grass' })
  const [b1, b2] = s.sides[1].team
  place(b1, 0, 3)
  place(b2, 2, 1)
  const a1 = s.sides[0].team[0]
  assert.equal(lineTarget(s, a1, 0).uid, 'b1')
  assert.equal(lineTarget(s, a1, 2).uid, 'b2')
  assert.equal(lineTarget(s, a1, 1), null)
  place(b2, 0, 1)
  assert.equal(lineTarget(s, a1, 0).uid, 'b2', 'the nearer one is in the way')
})
test('line distance: floors and the close bonus', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const [a, b] = [s.sides[0].team[0], s.sides[1].team[0]]
  const aim = { lane: 1, col: 0 }
  place(a, 1, 0); place(b, 1, 0)
  const close = spatialFactors(mv('line'), a, b, { aim })
  assert.ok(f(close.dmg) > 1 && f(close.dmg) <= 1.15 + 1e-3)
  assert.ok(f(close.acc) > 1 && f(close.acc) <= 1.1 + 1e-3)
  place(a, 1, 3); place(b, 1, 3) // d = 7, four cells past the optimum of 3
  const far = spatialFactors(mv('line'), a, b, { aim })
  assert.ok(f(far.acc) >= 0.75 - 1e-3 && f(far.acc) < 1)
  assert.ok(f(far.dmg) >= 0.85 - 1e-3 && f(far.dmg) < 1)
  place(a, 1, 4); place(b, 1, 4)
  const farthest = spatialFactors(mv('line'), a, b, { aim })
  assert.ok(f(farthest.acc) >= 0.75 - 1e-3 && f(farthest.dmg) >= 0.85 - 1e-3)
  assert.ok(f(farthest.dmg) >= 0.64 && f(farthest.acc) >= 0.75 - 1e-3)
})
test('long moves have no distance penalty', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const [a, b] = [s.sides[0].team[0], s.sides[1].team[0]]
  place(a, 1, 4); place(b, 1, 4)
  const r = spatialFactors(mv('long'), a, b, { aim: { lane: 1, col: 4 } })
  assert.equal(r.acc, 4096)
  assert.equal(r.dmg, 4096)
})
test('homing: only a damage fall-off, never dodged, accuracy untouched', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const [a, b] = [s.sides[0].team[0], s.sides[1].team[0]]
  place(a, 1, 4); place(b, 0, 4)
  const r = spatialFactors(mv('homing', { acc: true }), a, b, { aim: { lane: 1, col: 4 } })
  assert.equal(r.acc, 4096)
  assert.ok(f(r.dmg) < 1 && f(r.dmg) >= 0.85 - 1e-3)
})
test('melee needs reach 2', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const [a, b] = [s.sides[0].team[0], s.sides[1].team[0]]
  place(a, 1, 0); place(b, 1, 1)
  assert.equal(spatialFactors(mv('melee'), a, b, { aim: { lane: 1, col: 1 } }).outOfReach, false)
  place(b, 1, 2)
  assert.equal(spatialFactors(mv('melee'), a, b, { aim: { lane: 1, col: 2 } }).outOfReach, true)
})
test('area: a spread move reaches every cell of the field at full strength', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const [a, b] = [s.sides[0].team[0], s.sides[1].team[0]]
  place(a, 1, 0)
  for (const [lane, col] of [[0, 1], [2, 2], [0, 2]]) {
    place(b, lane, col)
    assert.deepEqual(spatialFactors(mv('area'), a, b, { aim: { lane: 1, col: 0 } }), { acc: 4096, dmg: 4096, dodged: false, outOfReach: false })
  }
})
test('non-spatial moves are untouched', () => {
  const s = duel(mk('a', 0), mk('b', 1))
  const [a, b] = [s.sides[0].team[0], s.sides[1].team[0]]
  const r = spatialFactors(mv('none'), a, b, { aim: { lane: 1, col: 0 } })
  assert.deepEqual(r, { acc: 4096, dmg: 4096, dodged: false, outOfReach: false })
})

// --- S1: paths of one or two cells ---
import { A as tA, B as tB, duel as tDuel } from './testkit.mjs'
import { legalPaths, normalizePath } from './grid.mjs'
import { legalCommands as tLegal, stepMut as tStep } from './turn.mjs'

test('a fast Pokémon may choose a two-cell path; a mid one may not', () => {
  const s = tDuel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  assert.ok(legalPaths(s, tA(s)).some((p) => p.length === 2))
  assert.ok(legalPaths(s, tB(s)).every((p) => p.length <= 1))
  const even = tDuel()
  assert.ok(legalPaths(even, tA(even)).every((p) => p.length <= 1))
})
test('two-cell paths stay on the grid, never return to the start and need the energy for both cells', () => {
  const s = tDuel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  const me = tA(s)
  for (const p of legalPaths(s, me)) {
    if (p.length < 2) continue
    const e = p.reduce((c, d) => ({ lane: c.lane + ({ left: -1, right: 1 }[d] ?? 0), col: c.col + ({ up: -1, down: 1 }[d] ?? 0) }), { ...me.pos })
    assert.ok(e.lane >= 0 && e.lane < 3 && e.col >= 0 && e.col < 3, String(p))
    assert.ok(!(e.lane === me.pos.lane && e.col === me.pos.col), String(p))
  }
  me.energy = 15
  assert.ok(legalPaths(s, me).every((p) => p.length <= 1))
})
test('normalizePath accepts stay, a direction or a list', () => {
  assert.deepEqual(normalizePath('stay'), [])
  assert.deepEqual(normalizePath(undefined), [])
  assert.deepEqual(normalizePath('left'), ['left'])
  assert.deepEqual(normalizePath(['left', 'up']), ['left', 'up'])
})
test('a two-cell step is accepted as a command and costs both cells', () => {
  const s = tDuel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  tA(s).energy = 50
  const path = legalPaths(s, tA(s)).find((p) => p.length === 2)
  tStep(s, [{ uid: 'a', move: path }, { uid: 'b' }])
  assert.equal(tA(s).energy, 50 - 20 + 20)
})
test('a frozen or sleeping Pokémon can still choose a step; a recharging one can step', () => {
  const s = tDuel()
  tA(s).statuses.frz = 3
  tB(s).volatile.recharge = 1
  assert.ok(tLegal(s, 'a').moves.includes('left'))
  assert.ok(tLegal(s, 'b').moves.includes('left'))
})
test("a path through an ally's cell is illegal", () => {
  const s = tDuel({ mode: '2v2', a: { stats: { spe: 300 } }, extraA: [{}], extraB: [{}] })
  const me = tA(s)
  const ally = s.sides[0].active.map((u) => s.sides[0].team.find((c) => c.uid === u)).find((c) => c.uid !== 'a')
  me.pos = { lane: 0, col: 1 }
  ally.pos = { lane: 1, col: 1 }
  assert.ok(!legalPaths(s, me).some((p) => p.length === 2 && p[0] === 'right'))
  assert.ok(legalPaths(s, me).some((p) => p.join() === 'right'), "the ally's own cell may be chosen: it may leave first")
})
