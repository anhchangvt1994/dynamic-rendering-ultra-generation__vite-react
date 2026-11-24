import test from 'node:test'
import assert from 'node:assert/strict'
import { FREE, challengeStates, lockOf, ORDER } from './unlock.mjs'

test('a ladder opens one rung at a time', () => {
  assert.deepEqual(lockOf('kanto-misty', new Set()), { need: 'kanto-brock' })
  assert.equal(lockOf('kanto-brock', new Set()), null)
  assert.equal(lockOf('kanto-misty', new Set(['kanto-brock'])), null)
  assert.deepEqual(lockOf('kanto-lorelei', new Set()), { need: 'kanto-giovanni' })
  assert.deepEqual(lockOf('kanto-blue-champion', new Set(['kanto-lance'])), null)
  assert.deepEqual(lockOf('galar-leon-champion', new Set()), { need: 'galar-raihan' })
  assert.equal(lockOf('kanto-lorelei', new Set(['kanto-lorelei'])), null, 'a beaten opponent is never locked')
})

test('free challenges: first gym, fifth gym, second Elite Four member', () => {
  assert.ok(['kanto-brock', 'kanto-koga', 'kanto-bruno', 'johto-chuck', 'johto-karen', 'alola-hapu', 'alola-kahili', 'galar-opal', 'paldea-poppy'].every((id) => FREE.includes(id)))
  assert.ok(!FREE.some((id) => id.startsWith('galar') && /leon/.test(id)))
  for (const id of FREE) assert.equal(lockOf(id, new Set()), null, id)
})

test('challenge states normalize gym: keys and classify every leader kind through lockOf', () => {
  const states = challengeStates(['gym:kanto-brock'])
  assert.equal(states.get('kanto-brock'), null)
  assert.equal(states.get('kanto-misty'), null)
  assert.deepEqual(states.get('kanto-lorelei'), { need: 'kanto-giovanni' })
  assert.equal(states.get('kanto-bruno'), null)
  assert.deepEqual(states.get('galar-leon-champion'), { need: 'galar-raihan' })
})

test('every opponent is on exactly one ladder', () => {
  const all = Object.values(ORDER).flat()
  assert.equal(all.length, new Set(all).size)
  assert.equal(all.length, 104)
})
