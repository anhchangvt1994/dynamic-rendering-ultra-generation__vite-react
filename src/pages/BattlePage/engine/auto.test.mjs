import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, makeCombatant } from './state.mjs'
import { energyCost } from './constants.mjs'
import { legalCommands, stepMut } from './turn.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { defaultAutoConfig, sanitizeAutoConfig } from '../auto/schema.mjs'
import { decideAutoCommands, decideAutoReplacement, turnGateMatches } from './auto.mjs'

const STATS = { hp: 300, atk: 120, def: 100, spa: 120, spd: 100, spe: 110 }
const mv = (id) => ({ id, energyCost: Math.min(20, energyCost(MOVES[id]?.pp ?? 15)) })

function makeState({ mode = '1v1', a = {}, b = {}, extraA = [], extraB = [], seed = 11, startCol = 1 } = {}) {
  const mk = (uid, side, o = {}) => makeCombatant({
    uid, side, species: side === 0 ? 6 : 9, level: 50, types: [side === 0 ? 'fire' : 'water'],
    stats: { ...STATS, ...(o.stats ?? {}) }, moves: [mv('flamethrower'), mv('tackle'), mv('swords-dance'), mv('recover')],
    ...o,
  })
  const s = createBattle({
    seed, mode, terrain: 'grass', startCol,
    sides: [
      { name: 'Bạn', team: [mk('a1', 0, a), ...extraA.map((o, i) => mk(`a${i + 2}`, 0, o))] },
      { name: 'Đối thủ', team: [mk('b1', 1, b), ...extraB.map((o, i) => mk(`b${i + 2}`, 1, o))] },
    ],
  })
  s.started = true
  return s
}

test('turnGateMatches evaluates always, at, every (with offset), and from against 1-indexed nextTurn', () => {
  assert.equal(turnGateMatches({ kind: 'always' }, 1), true)
  assert.equal(turnGateMatches({ kind: 'at', turn: 1 }, 1), true)
  assert.equal(turnGateMatches({ kind: 'at', turn: 1 }, 2), false)
  assert.equal(turnGateMatches({ kind: 'every', n: 2, offset: 1 }, 1), true)
  assert.equal(turnGateMatches({ kind: 'every', n: 2, offset: 1 }, 2), false)
  assert.equal(turnGateMatches({ kind: 'every', n: 2, offset: 1 }, 3), true)
  assert.equal(turnGateMatches({ kind: 'every', n: 2, offset: 0 }, 2), true)
  assert.equal(turnGateMatches({ kind: 'every', n: 2, offset: 0 }, 3), false)
  assert.equal(turnGateMatches({ kind: 'from', turn: 3 }, 2), false)
  assert.equal(turnGateMatches({ kind: 'from', turn: 3 }, 3), true)
})

test('decideAutoCommands is pure, deterministic, and never mutates state or rng', () => {
  const s = makeState()
  const before = JSON.stringify(s)
  const cfg = defaultAutoConfig()
  const r1 = decideAutoCommands(s, cfg)
  const r2 = decideAutoCommands(s, cfg)
  assert.deepEqual(r1, r2)
  assert.equal(JSON.stringify(s), before)
  assert.equal(r1.commands.length, 1)
})

test('turn rules and if-then conditions (HP, energy, status, boost, range, foesAlive) fire in top-to-bottom order', () => {
  const s = makeState({
    a: { moves: [mv('swords-dance'), mv('recover'), mv('will-o-wisp'), mv('flamethrower')] },
    b: { types: ['grass'], moves: [mv('tackle')] },
  })
  const cfg = sanitizeAutoConfig({
    v: 1,
    byPokemon: {
      a1: {
        moveMode: 'stay',
        rules: [
          { id: 'heal', enabled: true, turn: { kind: 'always' }, when: [{ kind: 'selfHpLt', pct: 40 }], action: { kind: 'role', role: 'heal' }, step: 'stay' },
          { id: 'buff', enabled: true, turn: { kind: 'at', turn: 1 }, when: [{ kind: 'selfBoostLt', stat: 'atk', stages: 2 }], action: { kind: 'move', moveId: 'swords-dance' }, step: 'stay' },
          { id: 'burn', enabled: true, turn: { kind: 'from', turn: 2 }, when: [{ kind: 'foeStatus', has: false }, { kind: 'selfEnergyGe', n: 10 }], action: { kind: 'role', role: 'status' }, step: 'stay' },
          { id: 'atk', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest' }, step: 'default' },
        ],
      },
    },
  })
  // Turn 1 (state.turn = 0 -> nextTurn = 1): HP full -> buff rule matches
  let out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'swords-dance')
  assert.equal(out.trace[0].ruleId, 'buff')

  // Low HP -> heal rule overrides even on turn 1
  s.sides[0].team[0].hp = 90
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'recover')
  assert.equal(out.trace[0].ruleId, 'heal')

  // Turn 2, full HP, foe healthy -> burn rule matches
  s.sides[0].team[0].hp = 300
  s.turn = 1
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'will-o-wisp')
  assert.equal(out.trace[0].ruleId, 'burn')

  // Foe already burned -> falls through to strongest
  s.sides[1].team[0].statuses.brn = 5
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'flamethrower')
  assert.equal(out.trace[0].ruleId, 'atk')
})

test('slotMove, directional step override, edge fallback, and A/B scope resolution work', () => {
  const s = makeState({ startCol: 0, a: { moves: [mv('ember'), mv('flamethrower'), mv('tackle'), mv('recover')] } })
  const cfg = sanitizeAutoConfig({
    v: 1, scope: 'slot',
    bySlot: {
      1: {
        active: false, moveMode: 'stay',
        rules: [
          // col is already 0, so 'forward' ('up') is blocked by net -> falls back to 'stay'
          { id: 'r1', enabled: true, turn: { kind: 'always' }, when: [{ kind: 'range', value: 'melee' }], action: { kind: 'slotMove', index: 1 }, step: 'forward' },
        ],
      },
    },
  })
  const out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'flamethrower')
  assert.equal(out.commands[0].move, 'stay')

  // Now start at col 1 -> 'forward' maps to engine 'up' and succeeds
  const s2 = makeState({ startCol: 1, a: { moves: [mv('ember'), mv('flamethrower'), mv('tackle'), mv('recover')] } })
  cfg.bySlot[1].rules[0].when = [{ kind: 'range', value: 'far' }]
  const out2 = decideAutoCommands(s2, cfg)
  assert.equal(out2.commands[0].move, 'up')
  assert.equal(out2.commands[0].use.move, 'flamethrower')
})

test('2v2 allies never claim the same destination cell and switch anti-loop prevents ping-pong', () => {
  const s = makeState({
    mode: '2v2',
    a: { stats: { ...STATS, spe: 150 }, moves: [mv('flamethrower'), mv('surf')] },
    extraA: [
      { stats: { ...STATS, spe: 90 }, moves: [mv('flamethrower'), mv('surf')] },
      { species: 3, types: ['grass'], moves: [mv('energy-ball')] },
    ],
    b: { species: 9, types: ['water'], moves: [mv('surf')] },
    extraB: [{ species: 9, types: ['water'], moves: [mv('tackle')] }],
  })
  const cfg = sanitizeAutoConfig({
    v: 1,
    byPokemon: {
      a1: { moveMode: 'optimal', rules: [{ id: 'sw', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'switch', mode: 'best' }, step: 'default' }] },
      a2: { moveMode: 'optimal', rules: [{ id: 'a', enabled: true, turn: { kind: 'always' }, when: [{ kind: 'foesAlive', op: 'ge', n: 2 }], action: { kind: 'role', role: 'area' }, step: 'optimal' }] },
    },
  })
  const first = decideAutoCommands(s, cfg, { lastSwitched: {} })
  const c1 = first.commands.find((c) => c.uid === 'a1')
  const c2 = first.commands.find((c) => c.uid === 'a2')
  assert.equal(c1.switch, 'a3')
  assert.equal(c2.use.move, 'surf')
  // Second consecutive turn with lastSwitched recorded on activeSlot 0 skips switch rule -> attacks instead
  const second = decideAutoCommands(s, cfg, { lastSwitched: { 0: s.turn } })
  const c1b = second.commands.find((c) => c.uid === 'a1')
  assert.equal(c1b.switch, undefined)
  assert.ok(c1b.use?.move)

  // Both allies moving with same directional override towards each other's lane must not collide
  const s2 = makeState({ mode: '2v2', a: { stats: { ...STATS, spe: 140 } }, extraA: [{ stats: { ...STATS, spe: 80 } }], extraB: [{}] })
  const cfgCol = sanitizeAutoConfig({
    v: 1,
    byPokemon: {
      a1: { moveMode: 'stay', rules: [{ id: 'd', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest' }, step: 'laneDown' }] },
      a2: { moveMode: 'stay', rules: [{ id: 'u', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest' }, step: 'laneUp' }] },
    },
  })
  const res = decideAutoCommands(s2, cfgCol)
  assert.equal(res.commands.length, 2)
  // Execute in real engine to prove both commands are 100% legal
  const events = stepMut(structuredClone(s2), [...res.commands, { uid: 'b1', move: 'stay' }, { uid: 'b2', move: 'stay' }])
  assert.ok(events.length > 0)
})

test('Taunt, Choice Lock, recharge (fixed), 0 energy (Struggle) and trap never stall Auto', () => {
  const s = makeState({ a: { moves: [mv('swords-dance'), mv('flamethrower')] } })
  const cfg = sanitizeAutoConfig({
    v: 1,
    byPokemon: {
      a1: {
        moveMode: 'optimal',
        rules: [
          { id: 'sw', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'switch', mode: 'best' }, step: 'default' },
          { id: 'bf', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'move', moveId: 'swords-dance' }, step: 'default' },
        ],
      },
    },
  })
  // Trapped + Taunted: cannot switch, cannot swords-dance -> falls back to flamethrower
  const a1 = s.sides[0].team[0]
  a1.volatile.taunt = 3
  a1.volatile.trapped = 'b1'
  let out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'flamethrower')

  // 0 energy -> Struggle
  a1.energy = 0
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'struggle')
  assert.equal(out.commands[0].move, 'stay')

  // Recharge (legal.fixed) -> returns legal fixed use without throwing
  a1.energy = 50
  a1.volatile.recharge = true
  const legal = legalCommands(s, 'a1')
  assert.equal(legal.fixed, true)
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, legal.uses[0].move)
})

test('decideAutoReplacement supports best (type-advantaged) and order (team index) without duplicates', () => {
  const s = makeState({
    mode: '2v2',
    a: { fainted: true, hp: 0 },
    extraA: [
      { fainted: true, hp: 0 },
      { species: 4, types: ['fire'], moves: [mv('ember')] },
      { species: 3, types: ['grass'], moves: [mv('energy-ball')] },
    ],
    b: { species: 9, types: ['water'], moves: [mv('surf')] },
    extraB: [{ species: 9, types: ['water'], moves: [mv('surf')] }],
  })
  const bestOne = decideAutoReplacement(s, [{ slot: 0 }], { ...defaultAutoConfig(), replace: 'best' })
  assert.deepEqual(bestOne, ['a4'], 'grass reserve is favoured into water')
  const orderOne = decideAutoReplacement(s, [{ slot: 0 }], { ...defaultAutoConfig(), replace: 'order' })
  assert.deepEqual(orderOne, ['a3'], 'order mode picks first living reserve')
  const two = decideAutoReplacement(s, [{ slot: 0 }, { slot: 1 }], { ...defaultAutoConfig(), replace: 'best' })
  assert.equal(two.length, 2)
  assert.equal(new Set(two).size, 2, 'no duplicate replacements')
})

test('switch anti-loop blocks ping-pong across real stepMut turns even for the incoming Pokémon', () => {
  const s = makeState({
    a: { moves: [mv('flamethrower')] },
    extraA: [{ species: 3, types: ['grass'], moves: [mv('energy-ball')] }],
    b: { species: 9, types: ['water'], moves: [mv('tackle')] },
  })
  const rule = [{ id: 'sw', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'switch', mode: 'best' }, step: 'stay' }]
  const cfg = sanitizeAutoConfig({ v: 1, byPokemon: { a1: { moveMode: 'stay', rules: rule }, a2: { moveMode: 'stay', rules: rule } } })
  const lastSwitched = {}
  const turn1 = decideAutoCommands(s, cfg, { lastSwitched })
  assert.equal(turn1.commands[0].switch, 'a2')
  // Record active slot 0 switched on turn s.turn + 1 (same as GameSheet)
  lastSwitched[0] = s.turn + 1
  stepMut(s, [...turn1.commands, { uid: 'b1', move: 'stay' }])
  assert.equal(s.turn, 1)
  assert.equal(s.sides[0].active[0], 'a2')
  // On turn 2, incoming a2 must NOT immediately switch back to a1
  const turn2 = decideAutoCommands(s, cfg, { lastSwitched })
  assert.equal(turn2.commands[0].switch, undefined)
  assert.equal(turn2.commands[0].use.move, 'energy-ball')
})

test('2v2 faster ally never steps onto a cell currently occupied by its slower ally (0 blocked events)', () => {
  const s = makeState({
    mode: '2v2',
    a: { stats: { ...STATS, spe: 180 }, moves: [mv('flamethrower')] },
    extraA: [{ stats: { ...STATS, spe: 60 }, moves: [mv('flamethrower')] }],
    extraB: [{}],
  })
  // Put a1 at lane 0 col 1 and a2 at lane 1 col 1; a1 tries to step laneDown into a2's current cell
  s.sides[0].team[0].pos = { side: 0, lane: 0, col: 1 }
  s.sides[0].team[1].pos = { side: 0, lane: 1, col: 1 }
  const cfg = sanitizeAutoConfig({
    v: 1,
    byPokemon: {
      a1: { moveMode: 'stay', rules: [{ id: 'd', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest' }, step: 'laneDown' }] },
      a2: { moveMode: 'stay', rules: [{ id: 's', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest' }, step: 'stay' }] },
    },
  })
  const res = decideAutoCommands(s, cfg)
  const c1 = res.commands.find((c) => c.uid === 'a1')
  assert.equal(c1.move, 'stay', 'a1 must not step onto a2 current cell')
  const events = stepMut(structuredClone(s), [...res.commands, { uid: 'b1', move: 'stay' }, { uid: 'b2', move: 'stay' }])
  assert.equal(events.filter((e) => e.t === 'blocked').length, 0)
})
