import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { A, B, duel, has, use } from './testkit.mjs'

test('Psych Up is playable and copies the foe stat stages onto the user', () => {
  assert.ok(!MOVES['psych-up'].unsupported)
  const s = duel()
  B(s).boosts.atk = 2
  B(s).boosts.spe = 1
  B(s).boosts.def = -1
  A(s).boosts.spa = 3 // replaced, not added to
  const ev = use(s, 'a', 'psych-up')
  assert.deepEqual({ atk: A(s).boosts.atk, spe: A(s).boosts.spe, def: A(s).boosts.def, spa: A(s).boosts.spa }, { atk: 2, spe: 1, def: -1, spa: 0 })
  assert.ok(has(ev, 'boost', { uid: 'a', stat: 'atk', stages: 2 }))
  assert.ok(has(ev, 'boost', { uid: 'a', stat: 'spa', stages: -3 }))
  assert.equal(B(s).boosts.atk, 2, 'the foe keeps its own stages')
})

test('Psych Up with nothing to copy fails visibly instead of silently doing nothing', () => {
  const s = duel()
  const ev = use(s, 'a', 'psych-up')
  assert.ok(has(ev, 'fail', { uid: 'a', reason: 'psychup' }))
})
