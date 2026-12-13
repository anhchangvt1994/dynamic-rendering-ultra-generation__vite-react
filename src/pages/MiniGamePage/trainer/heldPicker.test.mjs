import test from 'node:test'
import assert from 'node:assert/strict'
import { pickerOptions } from './heldPicker.mjs'

const people = [
  { id: 'a', speciesId: 25, nickname: 'Sparky', heldItem: 'focussash' },
  { id: 'b', speciesId: 6, nickname: null, heldItem: 'lifeorb' },
  { id: 'c', speciesId: 9, nickname: null, heldItem: null },
]
const labelOf = (p) => p.nickname ?? `#${p.speciesId}`

test('an item in stock is offered with how many copies are left', () => {
  const out = pickerOptions({ held: { leftovers: 2 }, individuals: people, currentId: 'c', labelOf })
  assert.deepEqual(out.find((o) => o.id === 'leftovers'), { id: 'leftovers', name: 'Leftovers', hint: 'Hồi 1/16 HP mỗi lượt.', left: 2 })
})

test('an item that is out of stock but worn by another Pokémon says who has it (the server moves it)', () => {
  const out = pickerOptions({ held: {}, individuals: people, currentId: 'c', labelOf })
  assert.deepEqual(out.find((o) => o.id === 'lifeorb')?.usedBy, { id: 'b', label: '#6' })
  assert.equal(out.find((o) => o.id === 'lifeorb')?.left, 0)
  assert.deepEqual(out.find((o) => o.id === 'focussash')?.usedBy, { id: 'a', label: 'Sparky' })
})

test('the item this Pokémon already carries is marked mine and not offered as a move', () => {
  const out = pickerOptions({ held: {}, individuals: people, currentId: 'a', labelOf })
  const mine = out.find((o) => o.id === 'focussash')
  assert.equal(mine.mine, true)
  assert.equal(mine.usedBy, undefined)
})

test('an item that exists nowhere, or with an unknown id, is not offered', () => {
  const out = pickerOptions({ held: { 'removed-item': 3 }, individuals: [{ id: 'x', speciesId: 1, heldItem: 'removed-item' }], currentId: 'c', labelOf })
  assert.deepEqual(out, [])
})

test('options are ordered best tier first, then by name', () => {
  const out = pickerOptions({ held: { leftovers: 1, lifeorb: 1, charcoal: 1, focussash: 1 }, individuals: [], currentId: 'c', labelOf })
  assert.deepEqual(out.map((o) => o.id), ['focussash', 'lifeorb', 'charcoal', 'leftovers'])
})
