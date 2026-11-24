import test from 'node:test'
import assert from 'node:assert/strict'
import { activeOf } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'
import { legalCommands } from '../engine/turn.mjs'
import { createRng, nextInt } from '../engine/rng.mjs'
import { A, B, duel, scripted } from '../engine/testkit.mjs'
import { cellsOf, commandFromSelection, displayTrackOf, phoneRowOf, phoneTrackOf, perspective, slotOf, targetCell } from './fieldView.mjs'

test('a side has 9 cells, the Pokémon stands in its own, and slots mirror around the net', () => {
  const s = duel()
  const mine = cellsOf(s, 0, { selected: 'a' })
  assert.equal(mine.length, 9)
  assert.equal(mine.filter((c) => c.uid).length, 1)
  assert.equal(mine.find((c) => c.uid).uid, 'a')
  assert.equal(slotOf(0, 0), 2)
  assert.equal(slotOf(0, 2), 0)
  assert.equal(slotOf(1, 0), 3)
  assert.equal(slotOf(1, 2), 5)
})
test("legal step cells are flagged for the selected Pokémon only, never off the grid; an ally's cell counts (it may leave first)", () => {
  const s = duel({ mode: '2v2', extraA: [{}], extraB: [{}] })
  A(s).pos = { lane: 0, col: 0 }
  s.sides[0].team[1].pos = { lane: 1, col: 0 }
  const cells = cellsOf(s, 0, { selected: 'a' })
  const steps = cells.filter((c) => c.legalStep).map((c) => `${c.lane}:${c.col}`).sort()
  assert.deepEqual(steps, ['0:1', '1:0'], 'down the field, or into the ally’s cell; the edge is the net')
  assert.equal(cellsOf(s, 1, { selected: 'a' }).filter((c) => c.legalStep).length, 0)
  A(s).energy = 5
  assert.equal(cellsOf(s, 0, { selected: 'a' }).filter((c) => c.legalStep).length, 0, 'no energy, no steps')
})
test('danger cells are the lanes the opponent can shoot down', () => {
  const s = duel()
  const cells = cellsOf(s, 0, { selected: 'a' })
  assert.ok(cells.filter((c) => c.lane === 1).every((c) => c.danger))
  assert.ok(cells.filter((c) => c.lane !== 1).every((c) => !c.danger))
  const calm = duel({ b: { moves: [{ id: 'tackle', energyCost: 8 }] } })
  assert.ok(cellsOf(calm, 0, { selected: 'a' }).every((c) => !c.danger))
})
test('3×3 display tracks leave the net centered; phone rows stack foes then player', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(displayTrackOf), [1, 2, 3, 5, 6, 7])
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(displayTrackOf), [1, 2, 3, 5, 6, 7])
  assert.deepEqual([0, 1, 2].map(phoneTrackOf), [1, 2, 3])
  assert.deepEqual([0, 1, 2].map((col) => phoneRowOf(1, col)), [4, 3, 2])
  assert.deepEqual([0, 1, 2].map((col) => phoneRowOf(0, col)), [6, 7, 8])
})
test('perspective: nearer lanes are bigger and the columns meet at the net', () => {
  assert.ok(perspective(0, 2, 0).scale > perspective(0, 0, 0).scale)
  assert.ok(Math.abs(perspective(1, 1, 0).x - 2.5) < Math.abs(perspective(2, 1, 0).x - 2.5))
  assert.ok(Math.abs(perspective(1, 1, 1).x - 2.5) < Math.abs(perspective(2, 1, 1).x - 2.5))
  assert.equal(perspective(1, 1, 0).x + perspective(1, 1, 1).x, 5, 'the two sides mirror each other')
})
test('targetCell is where a Pokémon would stand after a step', () => {
  const s = duel()
  assert.deepEqual(targetCell(A(s), 'left'), { lane: 0, col: 0 })
  assert.deepEqual(targetCell(A(s), 'down'), { lane: 1, col: 1 })
  assert.deepEqual(targetCell(A(s), 'stay'), { lane: 1, col: 0 })
})
test('every selection made from the legal lists is accepted by the engine', () => {
  const rng = createRng(11)
  for (let g = 0; g < 200; g++) {
    const s = duel({ seed: g + 1, mode: '2v2', extraA: [{}], extraB: [{}] })
    for (let t = 0; t < g % 5; t++) if (!s.over && s.phase === 'command') stepMut(s, scripted(s))
    if (s.over || s.phase !== 'command') continue
    const taken = new Set()
    const cmds = activeOf(s, 0).map((c) => {
      const l = legalCommands(s, c.uid)
      const open = l.moves.filter((d) => {
        const key = `${c.pos.lane + ({ left: -1, right: 1 }[d] ?? 0)}:${c.pos.col + ({ up: -1, down: 1 }[d] ?? 0)}`
        return !taken.has(key)
      })
      const dir = open[nextInt(rng, open.length)] ?? 'stay'
      taken.add(`${c.pos.lane + ({ left: -1, right: 1 }[dir] ?? 0)}:${c.pos.col + ({ up: -1, down: 1 }[dir] ?? 0)}`)
      const stepOk = dir === 'stay' ? l.uses : l.stepUses
      return commandFromSelection({ uid: c.uid, dir, use: stepOk[nextInt(rng, stepOk.length)] })
    })
    assert.doesNotThrow(() => stepMut(structuredClone(s), [...cmds, ...scripted(s).filter((c) => B(s) && c.uid.startsWith('b'))]), `game ${g}`)
  }
})

test('a living Pokémon that steps onto its fainted partner\'s cell is the one drawn there (it used to vanish)', async () => {
  const { occupants } = await import('./fieldView.mjs')
  const display = { active: [['p3', 'p2'], ['n1', 'n2']], fainted: { p2: true }, pos: { p3: { lane: 0, col: 1 }, p2: { lane: 1, col: 1 }, n1: { lane: 1, col: 1 }, n2: { lane: 0, col: 1 } } }
  assert.equal(occupants(display)['0:1:1'], 'p2')
  display.pos.p3 = { lane: 1, col: 1 } // steps down onto Pika's cell
  const at = occupants(display)
  assert.equal(at['0:1:1'], 'p3')
  assert.equal(at['1:1:1'], 'n1')
})

// --- S2 ---
import { pathTo } from './fieldView.mjs'
import { findCombatant } from '../engine/state.mjs'

test('pathTo: stay, one step, two steps for a fast Pokémon, null when unreachable', () => {
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 100 } } })
  A(s).pos = { lane: 1, col: 1 }
  assert.deepEqual(pathTo(s, 'a', { lane: 1, col: 1 }), [])
  assert.deepEqual(pathTo(s, 'a', { lane: 0, col: 1 }), ['left'])
  assert.equal(pathTo(s, 'a', { lane: 0, col: 0 }).length, 2)
  const slow = duel()
  A(slow).pos = { lane: 1, col: 1 }
  assert.equal(pathTo(slow, 'a', { lane: 0, col: 0 }), null)
})
test('pathTo: a diagonal cell goes sideways first; straight two-cell routes are unique', () => {
  const s = duel({ a: { stats: { spe: 300 } } })
  A(s).pos = { lane: 0, col: 1 }
  assert.deepEqual(pathTo(s, 'a', { lane: 1, col: 2 }), ['right', 'down'])
  assert.deepEqual(pathTo(s, 'a', { lane: 1, col: 0 }), ['right', 'up'])
  assert.deepEqual(pathTo(s, 'a', { lane: 2, col: 1 }), ['right', 'right'])
})
test('a fast Pokémon in a corner only gets two-step cells inside the grid; an ally cell is flagged', () => {
  const s = duel({ mode: '2v2', extraA: [{}], extraB: [{}], a: { stats: { spe: 300 } } })
  A(s).pos = { lane: 0, col: 0 }
  findCombatant(s, 'a2').pos = { lane: 2, col: 2 }
  const cells = cellsOf(s, 0, { selected: 'a' })
  const two = cells.filter((c) => c.steps === 2).map((c) => `${c.lane}:${c.col}`).sort()
  assert.deepEqual(two, ['0:2', '1:1', '2:0'])
  for (const c of cells) assert.ok(c.lane >= 0 && c.lane < 3 && c.col >= 0 && c.col < 3)
  findCombatant(s, 'a2').pos = { lane: 0, col: 1 }
  const ally = cellsOf(s, 0, { selected: 'a' }).find((c) => c.lane === 0 && c.col === 1)
  assert.equal(ally.allyHere, true)
  assert.equal(ally.steps, 1)
})
test('an asleep or frozen Pokémon has no steppable cells on the field', () => {
  const s = duel()
  A(s).statuses.slp = 3
  assert.equal(cellsOf(s, 0, { selected: 'a' }).filter((c) => c.legalStep).length, 0)
})
