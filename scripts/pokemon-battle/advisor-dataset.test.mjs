import test from 'node:test'
import assert from 'node:assert/strict'
import { FEATURES } from '../../src/pages/BattlePage/advisor/features.mjs'
import { isHeldTeam, rowsForTeam } from './advisor-dataset.mjs'
import { buildRealTeam, randomSpec } from './random-team.mjs'

test('half the teams carry items: odd seeds do, even seeds do not', () => {
  assert.equal(isHeldTeam(3), true)
  assert.equal(isHeldTeam(4), false)
})

test('a roster is reproducible and shaped like a real line-up', () => {
  const a = randomSpec(3)
  assert.deepEqual(a, randomSpec(3))
  assert.ok(a.ids.length >= 4 && a.ids.length <= 6 && a.level >= 30 && a.level <= 44)
  const team = buildRealTeam({ ids: a.ids, level: a.level, jitter: a.jit })
  assert.equal(team.length, a.ids.length)
  assert.ok(team.every((c) => c.item === null))
  assert.ok(buildRealTeam({ ids: a.ids, level: a.level, jitter: a.jit, heldSeed: 3 }).every((c) => typeof c.item === 'string'))
})

test('a dataset row has the features, the outcome and its identity, and the same team gives the same rows', () => {
  const rows = rowsForTeam({ teamSeed: 3, subset: 'even', limit: 2 })
  assert.equal(rows.length, 2)
  for (const r of rows) {
    assert.equal(r.features.length, FEATURES.length)
    assert.ok(r.features.every(Number.isFinite))
    assert.ok(r.win === 0 || r.win === 1)
    assert.equal(r.teamSeed, 3)
    assert.equal(r.held, true)
    assert.ok(r.gymId && r.kind)
  }
  assert.deepEqual(rowsForTeam({ teamSeed: 3, subset: 'even', limit: 2 }), rows)
})
