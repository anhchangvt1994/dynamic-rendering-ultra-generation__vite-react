import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, makeCombatant } from './state.mjs'
import { energyCost, IDLE_LIMIT, MISS_STREAK_LIMIT } from './constants.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { stepMut, result } from './turn.mjs'
import { decideAutoCommands } from './auto.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { trackProgress, stalemateWinner } from './stalemate.mjs'

const mv = (id) => ({ id, energyCost: Math.min(20, energyCost(MOVES[id]?.pp ?? 15)) })
const STATS = { hp: 300, atk: 120, def: 100, spa: 120, spd: 100, spe: 110 }
const battle = (aMoves, bMoves, o = {}) => {
  const mk = (uid, side, moves, ov = {}) => makeCombatant({ uid, side, species: side ? 9 : 6, level: 50, types: ['normal'], stats: STATS, moves: moves.map(mv), ...ov })
  const s = createBattle({ seed: 3, mode: '1v1', terrain: 'grass', sides: [{ name: 'A', team: [mk('a1', 0, aMoves, o.a)] }, { name: 'B', team: [mk('b1', 1, bMoves, o.b)] }] })
  s.started = true
  return s
}
const used = (uid, move) => ({ t: 'move', uid, move, targets: ['b1'] })

test('a damaging move that misses twice in a row is counted; a hit or another move resets it', () => {
  const s = battle(['flamethrower', 'tackle'], ['tackle'])
  for (let i = 0; i < MISS_STREAK_LIMIT; i++) trackProgress(s, [used('a1', 'flamethrower'), { t: 'miss', uid: 'a1', target: 'b1', reason: 'accuracy' }])
  assert.equal(s.missStreak.a1.flamethrower, MISS_STREAK_LIMIT)
  trackProgress(s, [used('a1', 'tackle'), { t: 'miss', uid: 'a1', target: 'b1', reason: 'dodge' }])
  assert.equal(s.missStreak.a1.tackle, 1)
  assert.equal(s.missStreak.a1.flamethrower, MISS_STREAK_LIMIT, 'other moves do not reset it')
  trackProgress(s, [used('a1', 'flamethrower'), { t: 'damage', uid: 'b1', by: 'a1', amount: 12 }])
  assert.equal(s.missStreak.a1.flamethrower, 0)
})

test('status moves and immune hits never count as misses', () => {
  const s = battle(['recover', 'tackle'], ['tackle'])
  trackProgress(s, [used('a1', 'recover'), { t: 'miss', uid: 'a1', target: 'b1', reason: 'accuracy' }])
  trackProgress(s, [used('a1', 'tackle'), { t: 'immune', uid: 'b1' }])
  assert.deepEqual(s.missStreak?.a1 ?? {}, {})
})

test('auto stops repeating a move that missed twice and picks another damaging move', () => {
  const s = battle(['flamethrower', 'tackle'], ['tackle'])
  const cfg = defaultAutoConfig()
  const first = decideAutoCommands(s, cfg).commands[0].use.move
  assert.ok(MOVES[first].cls !== 'status')
  s.missStreak = { a1: { [first]: MISS_STREAK_LIMIT } }
  const next = decideAutoCommands(s, cfg).commands[0].use.move
  assert.notEqual(next, first)
  assert.ok(MOVES[next].cls !== 'status', next)
})

test('a miss streak of one does not change the choice', () => {
  const s = battle(['flamethrower', 'tackle'], ['tackle'])
  const first = decideAutoCommands(s, defaultAutoConfig()).commands[0].use.move
  s.missStreak = { a1: { [first]: MISS_STREAK_LIMIT - 1 } }
  assert.equal(decideAutoCommands(s, defaultAutoConfig()).commands[0].use.move, first)
})

test('idle turns count turns where nobody loses HP and reset on any damage', () => {
  const s = battle(['recover'], ['recover'])
  for (let i = 0; i < 3; i++) trackProgress(s, [{ t: 'turn', n: i }])
  assert.equal(s.idleTurns, 3)
  trackProgress(s, [{ t: 'damage', uid: 'a1', amount: 0, blocked: 4 }])
  assert.equal(s.idleTurns, 4, 'a fully blocked hit is not progress')
  trackProgress(s, [{ t: 'damage', uid: 'a1', amount: 5, cause: 'poison' }])
  assert.equal(s.idleTurns, 0)
})

test('a stalemate ends by remaining HP share, or a draw when level, and says why', () => {
  const s = battle(['recover'], ['recover'])
  s.idleTurns = IDLE_LIMIT - 1
  assert.equal(result(s), null)
  s.idleTurns = IDLE_LIMIT
  assert.deepEqual(result(s), { winner: 'draw', turns: 0, stalemate: true })
  s.sides[1].team[0].hp = 100
  assert.equal(stalemateWinner(s), 0)
  assert.equal(result(s).winner, 0)
  s.sides[0].team[0].hp = 50
  assert.equal(result(s).winner, 1)
})

test('two Pokémon with only support moves finish by themselves long before the turn cap', () => {
  const s = battle(['recover'], ['recover'], { b: { stats: { ...STATS, hp: 200 } } })
  s.sides[1].team[0].hp = 150
  let turns = 0
  while (!s.over && turns < 100) {
    stepMut(s, [{ uid: 'a1', move: 'stay', use: { move: 'recover', target: null } }, { uid: 'b1', move: 'stay', use: { move: 'recover', target: null } }])
    turns++
  }
  assert.ok(s.over, 'battle ended')
  assert.ok(turns <= IDLE_LIMIT + 1, `ended after ${turns} turns`)
  assert.equal(s.over.stalemate, true)
})
