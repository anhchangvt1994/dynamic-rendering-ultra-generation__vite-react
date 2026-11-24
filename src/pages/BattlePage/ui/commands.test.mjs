import test from 'node:test'
import assert from 'node:assert/strict'
import { commandsForPlayer, directionBetween, isSelfMove, moveTags, nextToOrder } from './commands.mjs'

test('map directions to lane and depth changes', () => {
  const p = { lane: 1, col: 2 }
  assert.equal(directionBetween(p, { lane: 1, col: 1 }), 'up')
  assert.equal(directionBetween(p, { lane: 1, col: 3 }), 'down')
  assert.equal(directionBetween(p, { lane: 0, col: 2 }), 'left')
  assert.equal(directionBetween(p, { lane: 2, col: 2 }), 'right')
  assert.equal(directionBetween(p, p), 'stay')
})
test('each active Pokémon gets its own direction, move, and target', () => {
  const player = [{ uid: 'a', energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] }, { uid: 'b', energy: 100, moves: [{ id: 'protect', energyCost: 8 }] }]
  const foes = [{ uid: 'x' }, { uid: 'y' }]
  assert.deepEqual(commandsForPlayer(player, foes, {
    a: { dir: 'left', move: 'tackle', target: 'y' },
    b: { dir: 'down', move: 'protect', target: null },
  }), [
    { uid: 'a', move: 'left', use: { move: 'tackle', target: 'y' } },
    { uid: 'b', move: 'down', use: { move: 'protect', target: null } },
  ])
})
test('missing or illegal selections fall back to a legal, affordable action', () => {
  const player = [{ uid: 'a', energy: 15, moves: [{ id: 'quick-attack', energyCost: 5 }, { id: 'hyper-beam', energyCost: 40 }] }, { uid: 'b', energy: 0, moves: [] }]
  assert.deepEqual(commandsForPlayer(player, [{ uid: 'x' }], {
    a: { dir: 'up', move: 'hyper-beam', target: 'x' },
    b: { dir: 'stay', move: 'not-a-move', target: 'x' },
  }), [
    { uid: 'a', move: 'stay', use: { move: 'quick-attack', target: 'x' } },
    { uid: 'b', move: 'stay', use: { move: 'struggle', target: 'x' } },
  ])
})
test('a move targeting self may keep a null target', () => {
  assert.deepEqual(commandsForPlayer([{ uid: 'a', energy: 50, moves: [{ id: 'protect', energyCost: 8 }] }], [{ uid: 'x' }], { a: { dir: 'stay', move: 'protect', target: null } }), [
    { uid: 'a', move: 'stay', use: { move: 'protect', target: null } },
  ])
})

test('after one Pokémon confirms, the next one still waiting is offered; none left means the turn can start', () => {
  const player = [{ uid: 'a' }, { uid: 'b' }]
  assert.equal(nextToOrder(player, {}, null), 'a')
  assert.equal(nextToOrder(player, { a: { ok: true } }, 'a'), 'b')
  assert.equal(nextToOrder(player, { a: { ok: true }, b: { ok: true } }, 'b'), null)
  assert.equal(nextToOrder(player, { a: { ok: true } }, 'b'), null, 'the one being edited does not count as waiting')
  assert.equal(nextToOrder([], {}, null), null)
})

test('move tags read as screen directions and disable what the engine does not allow', () => {
  const tags = moveTags(['stay', 'left', 'up'])
  assert.deepEqual(tags.map((t) => [t.dir, t.label, t.disabled]), [['left', 'Lên', false], ['right', 'Xuống', true], ['down', 'Trái', true], ['up', 'Phải', false]])
})

test('stacked boards (phones): toward the net is up on screen, lanes are left and right', () => {
  const tags = moveTags(['stay', 'left', 'up', 'down', 'right'], true)
  assert.deepEqual(tags.map((t) => [t.dir, t.label]), [['up', 'Lên'], ['down', 'Xuống'], ['left', 'Trái'], ['right', 'Phải']])
  assert.ok(tags.every((t) => !t.disabled))
  assert.equal(moveTags(['stay', 'down'], true).find((t) => t.dir === 'up').disabled, true)
})

test('a stored order that is no longer legal falls back instead of being sent to the engine', () => {
  const player = [{ uid: 'a', energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] }]
  const foes = [{ uid: 'x' }]
  const stale = { a: { dir: 'left', move: 'tackle', target: 'gone' } }
  const [c] = commandsForPlayer(player, foes, stale, { a: ['stay', 'down'] })
  assert.equal(c.move, 'stay', 'the step is not in the legal list, so the Pokémon stays')
  assert.equal(c.use.target, 'x', 'a fainted target is replaced by a live foe')
  const [ok] = commandsForPlayer(player, foes, { a: { dir: 'down', move: 'tackle', target: 'x' } }, { a: ['stay', 'down'] })
  assert.equal(ok.move, 'down')
})

test('does not invent a targeted move when the opponent has no active Pokémon', () => {
  const player = [{ uid: 'a', energy: 0, moves: [] }]
  assert.deepEqual(commandsForPlayer(player, [], {}, { a: ['stay'] }), [{ uid: 'a', move: 'stay' }])
})

test('a move is self-aimed when the engine lists it with no target', () => {
  const uses = [{ move: 'protect', target: null }, { move: 'tackle', target: 'x' }]
  assert.equal(isSelfMove(uses, 'protect'), true)
  assert.equal(isSelfMove(uses, 'tackle'), false)
  assert.equal(isSelfMove(uses, 'missing'), false)
})

test('simultaneous orders cannot send two allies into the same cell', () => {
  const player = [
    { uid: 'a', side: 0, pos: { lane: 0, col: 0 }, energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] },
    { uid: 'b', side: 0, pos: { lane: 2, col: 0 }, energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] },
  ]
  const [a, b] = commandsForPlayer(player, [{ uid: 'x' }], { a: { dir: 'right', move: 'tackle', target: 'x' }, b: { dir: 'left', move: 'tackle', target: 'x' } }, { a: ['stay', 'left', 'right', 'up', 'down'], b: ['stay', 'left', 'right', 'up', 'down'] })
  const destinations = [a, b].map((c, i) => { const p = player[i].pos; const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1], stay: [0, 0] }[c.move]; return `${player[i].side}:${p.lane + d[0]}:${p.col + d[1]}` })
  assert.notEqual(destinations[0], destinations[1])
  assert.equal(a.use.move, 'tackle')
  assert.equal(b.use.move, 'tackle')
})

test('a fainted Pokémon gets no order and is never offered next', () => {
  const player = [{ uid: 'a', energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] }, { uid: 'b', fainted: true, energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] }]
  const out = commandsForPlayer(player, [{ uid: 'x' }], {})
  assert.deepEqual(out.map((c) => c.uid), ['a'])
  assert.equal(nextToOrder(player, { a: { ok: true } }, 'a'), null)
  assert.equal(nextToOrder(player, {}, null), 'a')
})

test('a chosen switch replaces the whole action and keeps the cell; one reserve cannot enter twice', () => {
  const player = [
    { uid: 'a', side: 0, pos: { lane: 0, col: 0 }, energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] },
    { uid: 'b', side: 0, pos: { lane: 1, col: 0 }, energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] },
  ]
  const out = commandsForPlayer(player, [{ uid: 'x' }], { a: { dir: 'left', move: 'tackle', target: 'x', switch: 'r1' }, b: { dir: 'stay', move: 'tackle', target: 'x', switch: 'r1' } }, null, { a: ['r1'], b: ['r1', 'r2'] })
  assert.deepEqual(out[0], { uid: 'a', move: 'stay', switch: 'r1' })
  assert.equal(out[1].switch, undefined)
  assert.deepEqual(out[1].use, { move: 'tackle', target: 'x' })
})
test('a switch the engine does not offer is ignored', () => {
  const player = [{ uid: 'a', side: 0, pos: { lane: 0, col: 0 }, energy: 100, moves: [{ id: 'tackle', energyCost: 8 }] }]
  const [cmd] = commandsForPlayer(player, [{ uid: 'x' }], { a: { dir: 'stay', move: 'tackle', target: 'x', switch: 'ghost' } }, null, { a: ['r1'] })
  assert.equal(cmd.switch, undefined)
})
test('a cheaper step (fast tier) keeps a move affordable that the flat cost would drop', () => {
  const player = [{ uid: 'a', energy: 50, moves: [{ id: 'flamethrower', energyCost: 40 }] }]
  const orders = { a: { dir: 'left', move: 'flamethrower', target: 'x' } }
  assert.equal(commandsForPlayer(player, [{ uid: 'x' }], orders)[0].move, 'stay')
  assert.equal(commandsForPlayer(player, [{ uid: 'x' }], orders, null, null, { a: 10 })[0].move, 'left')
})

// --- S2 ---
import { nextPath } from './commands.mjs'
test('commandsForPlayer keeps a two-cell path and charges both cells', () => {
  const player = [{ uid: 'a', side: 0, pos: { lane: 0, col: 0 }, energy: 40, moves: [{ id: 'tackle', energyCost: 15 }] }]
  const [ok] = commandsForPlayer(player, [{ uid: 'x' }], { a: { path: ['right', 'down'], move: 'tackle', target: 'x' } }, null, null, { a: 10 })
  assert.deepEqual(ok.move, ['right', 'down'])
  const [poor] = commandsForPlayer([{ ...player[0], energy: 30 }], [{ uid: 'x' }], { a: { path: ['right', 'down'], move: 'tackle', target: 'x' } }, null, null, { a: 10 })
  assert.deepEqual(poor.move, [], 'falls back to staying when the path leaves too little energy')
})
test('nextPath cycles one step, two steps, stay for a fast Pokémon', () => {
  assert.deepEqual(nextPath([], 'left', 2), ['left'])
  assert.deepEqual(nextPath(['left'], 'left', 2), ['left', 'left'])
  assert.deepEqual(nextPath(['left', 'left'], 'left', 2), [])
  assert.deepEqual(nextPath(['left'], 'left', 1), [])
  assert.deepEqual(nextPath(['left'], 'up', 2), ['up'])
})
test('pickPathMove keeps a payable move, falls back to the first legal use for a fixed move, refuses an unpayable chosen move', async () => {
  const { pickPathMove } = await import('./commands.mjs')
  const uses = [{ move: 'tackle', target: 'x' }, { move: 'ember', target: 'x' }]
  assert.deepEqual(pickPathMove('tackle', uses, uses), { move: 'tackle', target: 'x' })
  assert.equal(pickPathMove('tackle', uses, [{ move: 'ember', target: 'x' }]), null)
  assert.deepEqual(pickPathMove('protect', [{ move: 'outrage', target: 'x' }], [{ move: 'outrage', target: 'x' }]), { move: 'outrage', target: 'x' })
})
