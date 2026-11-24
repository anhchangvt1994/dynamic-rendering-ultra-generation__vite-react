import test from 'node:test'
import assert from 'node:assert/strict'
import { retainHover } from './hoverState.mjs'

const pokemon = { kind: 'pokemon', id: '25' }

test('a miss without a previous hit stays unhovered', () => {
  assert.equal(retainHover(null, null, false), null)
})

test('a miss while the pointer is still on the previous target keeps it', () => {
  assert.equal(retainHover(pokemon, null, true), pokemon)
})

test('a miss once the pointer has left the previous target clears it', () => {
  assert.equal(retainHover(pokemon, null, false), null)
})

test('a new target replaces the previous one', () => {
  const npc = { kind: 'npc', id: 'trainer-1' }
  assert.equal(retainHover(pokemon, npc, true), npc)
})
