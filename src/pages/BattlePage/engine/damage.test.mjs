import test from 'node:test'
import assert from 'node:assert/strict'
import { baseDamage, computeDamage, typeEffectiveness } from './damage.mjs'

const input = { level: 50, power: 90, atk: 100, def: 100, rand: 0, crit: false, stab: 4096, effectiveness: 1, burn: false, spread: false, weather: 4096, other: [] }

test('base damage', () => {
  assert.equal(baseDamage(50, 90, 100, 100), 41)
})
test('modifiers in the official order', () => {
  assert.equal(computeDamage(input), 41)
  assert.equal(computeDamage({ ...input, stab: 6144 }), 61)
  assert.equal(computeDamage({ ...input, stab: 6144, effectiveness: 2 }), 122)
  assert.equal(computeDamage({ ...input, crit: true }), 61)
  assert.equal(computeDamage({ ...input, rand: 15 }), 34)
  assert.equal(computeDamage({ ...input, burn: true }), 20)
  assert.equal(computeDamage({ ...input, effectiveness: 0.5 }), 20)
  assert.equal(computeDamage({ ...input, effectiveness: 0.25 }), 10)
  assert.equal(computeDamage({ ...input, effectiveness: 4 }), 164)
  assert.equal(computeDamage({ ...input, spread: true }), 31)
  assert.equal(computeDamage({ ...input, weather: 6144 }), 61)
  assert.equal(computeDamage({ ...input, other: [6144, 6144] }), mod(41, 9216))
})
test('a non-immune hit always deals at least 1', () => {
  assert.equal(computeDamage({ ...input, power: 1, atk: 1, def: 999, level: 1, effectiveness: 0.25 }), 1)
})
test('immunity deals 0', () => {
  assert.equal(computeDamage({ ...input, effectiveness: 0 }), 0)
})
test('type effectiveness multiplies over both types', () => {
  assert.equal(typeEffectiveness('electric', ['water', 'flying']), 4)
  assert.equal(typeEffectiveness('ground', ['flying']), 0)
  assert.equal(typeEffectiveness('fire', ['water', 'rock']), 0.25)
  assert.equal(typeEffectiveness('normal', ['rock', 'ghost']), 0)
  assert.equal(typeEffectiveness('fire', ['grass']), 2)
  assert.equal(typeEffectiveness('fire', []), 1)
})

function mod(v, n) {
  return Math.floor((v * n + 2047) / 4096)
}
