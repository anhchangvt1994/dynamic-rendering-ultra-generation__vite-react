import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { createBattle, makeCombatant } from './state.mjs'
import { legalCommands, stepMut } from './turn.mjs'
import { energyCost } from './constants.mjs'
import { A, duel } from './testkit.mjs'
import { boostFactor, sourceOfCause } from './source.mjs'

const mv = (id) => ({ id, energyCost: energyCost(MOVES[id].pp) })
const STATS = { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }
const fighter = (uid, side, o = {}) => makeCombatant({ uid, side, species: 25, level: 50, types: ['normal'], stats: STATS, moves: [mv('tackle')], ...o })
const KINDS = ['move', 'ability', 'item', 'terrain', 'weather', 'side', 'status', 'volatile', 'field']
const TRACKED = new Set(['heal', 'damage', 'boost', 'status', 'cure'])

function play(id, seed, mode) {
  const a = [fighter('a', 0, { moves: [mv(id), mv('tackle')], item: 'leftovers', ability: 'speedboost' }), fighter('a2', 0, { species: 4, item: 'sitrusberry' }), fighter('a3', 0, { species: 7 })]
  const b = [fighter('b', 1, { item: 'rockyhelmet' }), fighter('b2', 1, { species: 19, ability: 'intimidate' }), fighter('b3', 1, { species: 16 })]
  const s = createBattle({ seed, mode, sides: [{ name: 'A', team: a }, { name: 'B', team: b }], terrain: 'grass', startCol: 1 })
  const all = []
  for (let t = 0; t < 3 && !s.over; t++) {
    if (s.phase === 'replace') {
      all.push(...stepMut(s, s.pending.map((p) => ({ replace: { side: p.side, uid: s.sides[p.side].team.find((c) => !c.fainted && !s.sides[p.side].active.includes(c.uid)).uid } }))))
      continue
    }
    if (t === 1) s.sides[0].team[0].statuses = { brn: 2 }
    for (const side of s.sides) for (const c of side.team) c.energy = 100
    const cmds = s.sides.flatMap((x) => x.active).filter((uid) => !s.sides.some((x) => x.team.some((c) => c.uid === uid && c.fainted))).map((uid) => {
      const l = legalCommands(s, uid)
      const use = l.uses.find((u) => u.move === id) ?? l.uses[0]
      return { uid, move: 'stay', ...(use ? { use } : {}) }
    })
    all.push(...stepMut(s, cmds))
  }
  return all
}

test('every heal, damage, boost, status and cure event across every move names its source', () => {
  const missing = new Set()
  for (const id of Object.keys(MOVES)) {
    for (const [seed, mode] of [[1, '1v1'], [2, '2v2']]) {
      for (const e of play(id, seed, mode)) {
        if (!TRACKED.has(e.t)) continue
        if (!KINDS.includes(e.source?.kind) || !e.source?.id) missing.add(`${id}: ${e.t}${e.cause ? `(${e.cause})` : ''}`)
      }
    }
  }
  assert.deepEqual([...missing].slice(0, 40), [])
})
test('Grassy Terrain healing is sourced to the terrain; burn damage to the status; Leftovers to the item', () => {
  assert.deepEqual(sourceOfCause('grassy'), { kind: 'terrain', id: 'grassy' })
  assert.deepEqual(sourceOfCause('burn'), { kind: 'status', id: 'brn' })
  assert.deepEqual(sourceOfCause('leftovers'), { kind: 'item', id: 'leftovers' })
  assert.deepEqual(sourceOfCause('sand'), { kind: 'weather', id: 'sand' })
  const s = duel()
  s.started = true
  s.field.terrain = 'grassy'
  s.field.terrainTurns = 5
  A(s).hp = 100
  const ev = stepMut(s, [{ uid: 'a' }, { uid: 'b' }])
  const heal = ev.find((e) => e.t === 'heal' && e.uid === 'a')
  assert.deepEqual(heal.source, { kind: 'terrain', id: 'grassy' })
})
test('a move hit is sourced to the move that dealt it', () => {
  const s = duel()
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'tackle', target: 'b' } }, { uid: 'b' }])
  assert.deepEqual(ev.find((e) => e.t === 'damage' && e.uid === 'b').source, { kind: 'move', id: 'tackle' })
})
test('a boost reports the real multiplier: +1 attack is ×1.5, −1 evasion ×0.75', () => {
  assert.equal(boostFactor('atk', 1), 1.5)
  assert.equal(boostFactor('atk', -2), 0.5)
  assert.equal(boostFactor('eva', -1), 0.75)
  assert.equal(boostFactor('acc', 2), 5 / 3)
  const s = duel()
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'swords-dance', target: null } }, { uid: 'b' }])
  const b = ev.find((e) => e.t === 'boost' && e.uid === 'a')
  assert.equal(b.factor, 2)
  assert.deepEqual(b.source, { kind: 'move', id: 'swords-dance' })
})

import { isSpecificSource } from './source.mjs'
test('isSpecificSource rejects generic sources', () => {
  assert.equal(isSpecificSource({ kind: 'move', id: 'boost' }), false)
  assert.equal(isSpecificSource({ kind: 'move', id: 'swords-dance' }), true)
  assert.equal(isSpecificSource({ kind: 'move', id: 'not-a-move' }), false)
  assert.equal(isSpecificSource({ kind: 'terrain', id: 'grassy' }), true)
  assert.equal(isSpecificSource({ kind: 'item', id: 'leftovers' }), true)
  assert.equal(isSpecificSource(null), false)
})
test('no event of any move uses a generic source', () => {
  const generic = new Set()
  const WATCHED = new Set([...TRACKED, 'volatileEnd', 'statShare'])
  for (const id of Object.keys(MOVES)) {
    for (const [seed, mode] of [[1, '1v1'], [2, '2v2']]) {
      for (const e of play(id, seed, mode)) {
        if (!WATCHED.has(e.t)) continue
        if (!isSpecificSource(e.source)) generic.add(`${id}: ${e.t} ${JSON.stringify(e.source)}`)
      }
    }
  }
  assert.deepEqual([...generic].slice(0, 30), [])
})
