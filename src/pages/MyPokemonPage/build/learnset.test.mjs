import test from 'node:test'
import assert from 'node:assert/strict'
import { projectLearnset } from './learnset.mjs'
import { fetchLearnset } from './client.mjs'

test('player learnsets exclude unavailable machine moves but retain other methods and metadata', () => {
  const rows = [
    { move: 'tackle', method: 'level', level: 1 },
    { move: 'protect', method: 'machine', level: null },
    { move: 'surf', method: 'machine', level: null },
    { move: 'wish', method: 'egg', level: null },
  ]
  const before = structuredClone(rows)
  assert.deepEqual(projectLearnset(rows, [{ item_id: 'hm-water', move: 'surf' }]), [
    { move: 'tackle', method: 'level', level: 1, item: undefined },
    { move: 'surf', method: 'machine', level: null, item: 'hm-water' },
    { move: 'wish', method: 'egg', level: null, item: undefined },
  ])
  assert.deepEqual(rows, before)
  assert.deepEqual(projectLearnset([], []), [])
})

test('server loader applies player filtering and keeps move reference data', async () => {
  // In-memory transport only: exercise the real loader/projection, no database access.
  const supabase = { from(table) {
    return { select() {
      if (table === 'pokemon_machines') return Promise.resolve({ data: [{ item_id: 'hm-water', move: 'surf' }] })
      if (table === 'pokemon_learnset') return { eq: () => Promise.resolve({ data: [
        { move: 'protect', method: 'machine', level: 0 },
        { move: 'surf', method: 'machine', level: 0 },
      ] }) }
      return { in: () => Promise.resolve({ data: [
        { move: 'surf', type: 'water', power: 90, accuracy: 100, pp: 15, damage_class: 'special' },
      ] }) }
    } }
  } }
  const result = await fetchLearnset({ mode: 'server', supabase }, 25)
  assert.deepEqual(result.learnset, [{ move: 'surf', method: 'machine', level: 0, item: 'hm-water' }])
  assert.deepEqual(result.moves.surf, { type: 'water', power: 90, accuracy: 100, pp: 15, damageClass: 'special' })
})
