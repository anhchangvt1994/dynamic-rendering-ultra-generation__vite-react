import test from 'node:test'
import assert from 'node:assert/strict'
import { benchView } from './benchView.mjs'

const a = { uid: 'a', hp: 100, fainted: false, volatile: {} }
const b = { uid: 'b', hp: 80, fainted: false }
const c = { uid: 'c', hp: 0, fainted: true }
const state = { sides: [{ active: ['a'], team: [a, b, c] }], field: {} }

test('living reserves are selectable; fainted reserves remain visible with a reason', () => {
  const v = benchView(state, a, ['b'])
  assert.deepEqual(v.members.map(m => [m.uid, m.reason]), [['b', null], ['c', 'Đã ngất']])
  assert.equal(v.reason, null)
})
test('no healthy reserve is explained instead of hiding the bench', () => {
  const v = benchView({ ...state, sides: [{ active: ['a'], team: [a, c] }] }, a, [])
  assert.equal(v.members.length, 1)
  assert.equal(v.reason, 'Không còn Pokémon dự bị đủ sức chiến đấu.')
})
test('a trapped Pokémon explains why living reserves cannot come in', () => {
  const v = benchView(state, { ...a, volatile: { trapped: 'foe' } }, [])
  assert.match(v.reason, /giữ chân/)
  assert.equal(v.members[0].reason, v.reason)
})
test('a reserve selected by an ally is visible but unavailable', () => {
  const v = benchView(state, a, ['b'], new Set(['b']))
  assert.match(v.members[0].reason, /đồng đội/)
})
test('a team without reserves still has an explanation', () => {
  assert.equal(benchView({ ...state, sides: [{ active: ['a'], team: [a] }] }, a, []).reason, 'Đội hình không có Pokémon dự bị.')
})
