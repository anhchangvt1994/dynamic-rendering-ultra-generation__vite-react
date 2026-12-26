import test from 'node:test'
import assert from 'node:assert/strict'
import { applyMoveChanges, inverseChanges, undoChanges } from './moveApply.mjs'

/** An account that behaves like pokemon_set_move: one move per call, no duplicate inside a Pokémon. */
function account(builds, failOn = () => false) {
  const db = structuredClone(builds)
  const log = []
  return {
    db, log,
    readMoves: async (uid) => [...db[uid]],
    setMove: async (uid, slot, move) => {
      if (failOn(uid, slot, move, log.length)) throw Error('Mất kết nối')
      if (move && db[uid].some((m, i) => m === move && i !== slot)) throw Error('duplicate')
      log.push([uid, slot, move])
      db[uid][slot] = move
    },
  }
}
const members = () => [
  { uid: 'a', before: ['tackle', 'bite', null, null], after: ['surf', 'bite', 'ice-beam', null], changes: [{ slot: 0, from: 'tackle', to: 'surf' }, { slot: 2, from: null, to: 'ice-beam' }] },
  { uid: 'b', before: ['pound', null, null, null], after: ['pound', null, null, null], changes: [] },
  { uid: 'c', before: ['growl', 'leer', null, null], after: ['growl', 'psychic', null, null], changes: [{ slot: 1, from: 'leer', to: 'psychic' }] },
]
const start = () => Object.fromEntries(members().map((m) => [m.uid, m.before]))

test('writes only the changed slots, and undo restores them, empty slots included', async () => {
  const acc = account(start())
  await applyMoveChanges(acc, members())
  assert.deepEqual(acc.log, [['a', 0, 'surf'], ['a', 2, 'ice-beam'], ['c', 1, 'psychic']])
  assert.deepEqual(acc.db.a, ['surf', 'bite', 'ice-beam', null])
  await applyMoveChanges(acc, inverseChanges(members()))
  assert.deepEqual(acc.db, start())
})

test('a moveset changed meanwhile refuses everything before the first write', async () => {
  const acc = account({ ...start(), c: ['growl', 'surf', null, null] })
  await assert.rejects(applyMoveChanges(acc, members()), (e) => e.code === 'stale' && /đã đổi/.test(e.message))
  assert.deepEqual(acc.log, [])
})

test('a failure half way puts back what was written', async () => {
  const acc = account(start(), (uid, slot, move) => move === 'psychic')
  await assert.rejects(applyMoveChanges(acc, members()), (e) => e.code === 'reverted' && /Mất kết nối/.test(e.message))
  assert.deepEqual(acc.db, start())
})

test('a failure whose repair also fails says which Pokémon kept new moves', async () => {
  let broken = false
  const acc = account(start(), (uid, slot, move) => { if (move === 'psychic') broken = true; return broken })
  await assert.rejects(applyMoveChanges(acc, members()), (e) => e.code === 'partial' && e.uids.join() === 'a')
  assert.deepEqual(acc.db.a, ['surf', 'bite', 'ice-beam', null])
})

test('a write whose answer was lost is repaired too', async () => {
  const acc = account(start())
  const real = acc.setMove
  let once = true
  acc.setMove = async (uid, slot, move) => { await real(uid, slot, move); if (move === 'psychic' && once) { once = false; throw Error('timeout') } }
  await assert.rejects(applyMoveChanges(acc, members()), (e) => e.code === 'reverted')
  assert.deepEqual(acc.db, start())
})

test('a failed undo never says the old set was kept: nothing changed since the press', async () => {
  const acc = account(start())
  await applyMoveChanges(acc, members())
  const now = structuredClone(acc.db)
  const real = acc.setMove
  acc.setMove = async (uid, slot, move) => { if (move === 'leer') throw Error('Mất kết nối'); return real(uid, slot, move) }
  await assert.rejects(applyMoveChanges(acc, inverseChanges(members())), (e) => e.code === 'reverted' && !/cũ/.test(e.message) && /vẫn như trước khi bấm/.test(e.message))
  assert.deepEqual(acc.db, now)
})

test('a cancelled request writes nothing', async () => {
  const acc = account(start())
  const ctl = new AbortController(); ctl.abort()
  await assert.rejects(applyMoveChanges(acc, members(), { signal: ctl.signal }), (e) => e.code === 'aborted')
  assert.deepEqual(acc.log, [])
})

test('undo puts back what can be learned now, empty slots too, and names what cannot', async () => {
  const acc = account(start())
  await applyMoveChanges(acc, members())
  const rows = (...list) => list.map(([move, reason]) => ({ move, reason }))
  const { back, kept } = undoChanges(members(), new Map([['a', rows(['tackle', 'Cần cấp 40'])], ['c', rows(['leer', null])]]))
  assert.deepEqual(kept, [{ uid: 'a', move: 'tackle', reason: 'Cần cấp 40' }])
  await applyMoveChanges(acc, back)
  assert.deepEqual(acc.db, { a: ['surf', 'bite', null, null], b: start().b, c: start().c })
  assert.deepEqual(undoChanges(members(), new Map()).kept.map((k) => k.reason), ['Loài này không học được', 'Loài này không học được'])
})

test('a move that could not be learned back is replaced last, so an earlier failure never costs it', async () => {
  const acc = account({ a: ['bubble', 'growl', null, null], c: ['leer', null, null, null] })
  const list = [
    { uid: 'a', before: ['bubble', 'growl', null, null], after: ['surf', 'bite', null, null], changes: [{ slot: 0, from: 'bubble', to: 'surf', lost: 'Cần cấp 40' }, { slot: 1, from: 'growl', to: 'bite', lost: null }] },
    { uid: 'c', before: ['leer', null, null, null], after: ['pound', null, null, null], changes: [{ slot: 0, from: 'leer', to: 'pound', lost: null }] },
  ]
  await applyMoveChanges(acc, list)
  assert.deepEqual(acc.log.map((x) => x[2]), ['bite', 'pound', 'surf'])
})

test('undo still works when evolving dropped one of the new moves, but not over a move picked by hand', async () => {
  const rows = new Map([['a', [{ move: 'tackle', reason: null }]], ['c', [{ move: 'leer', reason: null }]]])
  const dropped = account({ ...start(), a: [null, 'bite', 'ice-beam', null], c: ['growl', 'psychic', null, null] })
  await applyMoveChanges(dropped, undoChanges(members(), rows, new Map(Object.entries(dropped.db))).back)
  assert.deepEqual(dropped.db, start())
  const picked = account({ ...start(), a: ['cut', 'bite', 'ice-beam', null], c: ['growl', 'psychic', null, null] })
  await assert.rejects(applyMoveChanges(picked, undoChanges(members(), rows, new Map(Object.entries(picked.db))).back), (e) => e.code === 'stale')
})

test('a failed undo leaves a slot emptied by evolving empty again, not half undone', async () => {
  const rows = new Map([['a', [{ move: 'tackle', reason: null }]], ['c', [{ move: 'leer', reason: null }]]])
  const now = { ...start(), a: [null, 'bite', 'ice-beam', null], c: ['growl', 'psychic', null, null] }
  const acc = account(now, (uid, slot, move) => move === 'leer' || move === 'surf') // surf can no longer be learned
  await assert.rejects(applyMoveChanges(acc, undoChanges(members(), rows, new Map(Object.entries(now))).back), (e) => e.code === 'reverted')
  assert.deepEqual(acc.db, now)
})
