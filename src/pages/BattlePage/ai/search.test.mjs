import test from 'node:test'
import assert from 'node:assert/strict'
import { activeOf } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'
import { step } from '../engine/index.mjs'
import { chooseCommands } from './search.mjs'
import { heuristic, battle, play, rngOf, randomPolicy, speciesPool, team } from './aikit.mjs'

const POOL = speciesPool({ types: [], level: 40 })

test('the AI never answers with a command the engine refuses', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const rng = rngOf(seed)
    const double = seed % 3 === 0
    const s = battle({ a: team(POOL, 40, 0, seed, double ? 3 : 2), b: team(POOL, 40, 1, seed + 500, double ? 3 : 2), seed, mode: double ? '2v2' : '1v1' })
    for (let i = 0; i < seed % 4; i++) stepMut(s, [...randomPolicy(s, 0, rng), ...randomPolicy(s, 1, rng)])
    if (s.over || s.phase !== 'command') continue
    const mine = chooseCommands(s, 0, { evals: 30, seed })
    assert.equal(mine.length, activeOf(s, 0).length)
    assert.doesNotThrow(() => step(s, [...mine, ...heuristic(s, 1)]), `seed ${seed}`)
  }
})
test('a type advantage wins almost every match against random play', () => {
  let wins = 0
  const N = 40
  for (let g = 1; g <= N; g++) {
    const s = battle({ a: team([9], 50, 0, g), b: team([6], 50, 1, g), seed: g })
    const rng = rngOf(g)
    if (play(s, [(st, side, turn) => chooseCommands(st, side, { evals: 40, seed: g * 100 + turn }), (st, side) => randomPolicy(st, side, rng)]) === 0) wins++
  }
  assert.ok(wins / N >= 0.9, `won ${wins}/${N}`)
})
test('the hard AI beats the one-ply heuristic more often than not', () => {
  let wins = 0
  let played = 0
  for (let g = 1; g <= 20; g++) {
    for (const aiSide of [0, 1]) {
      const species = [POOL[(g * 7) % POOL.length], POOL[(g * 13 + 5) % POOL.length]]
      const other = [POOL[(g * 11 + 3) % POOL.length], POOL[(g * 17 + 1) % POOL.length]]
      const s = battle({ a: team(aiSide === 0 ? species : other, 40, 0, g), b: team(aiSide === 0 ? other : species, 40, 1, g + 50), seed: g })
      const policies = [heuristic, heuristic]
      policies[aiSide] = (st, side, turn) => chooseCommands(st, side, { evals: 60, seed: g * 1000 + turn })
      const w = play(s, policies)
      if (w !== 'draw') {
        played++
        if (w === aiSide) wins++
      }
    }
  }
  assert.ok(played >= 30, `decisive ${played}`)
  assert.ok(wins / played >= 0.6, `AI won ${wins}/${played}`)
})
test('a tiny time budget still returns quickly', () => {
  const s = battle({ a: team(POOL, 40, 0, 3, 2), b: team(POOL, 40, 1, 4, 2) })
  const t0 = performance.now()
  const cmds = chooseCommands(s, 0, { evals: 100000, budgetMs: 50 })
  assert.ok(performance.now() - t0 < 150, `took ${performance.now() - t0}ms`)
  assert.ok(cmds.length === 1)
})
test('the same seed gives the same commands', () => {
  const s = battle({ a: team(POOL, 40, 0, 3, 2), b: team(POOL, 40, 1, 4, 2) })
  const a = chooseCommands(s, 0, { evals: 60, budgetMs: 1e9, seed: 9 })
  const b = chooseCommands(s, 0, { evals: 60, budgetMs: 1e9, seed: 9 })
  assert.deepEqual(a, b)
})
