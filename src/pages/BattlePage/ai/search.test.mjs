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
    for (let i = 0; i < seed % 4 && !s.over && s.phase === 'command'; i++) stepMut(s, [...randomPolicy(s, 0, rng), ...randomPolicy(s, 1, rng)])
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
  // S1: a faster foe now strikes before the slower one can sidestep, so speed wins some type-disadvantaged races
  assert.ok(wins / N >= 0.75, `won ${wins}/${N}`)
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
  // S1: melee reach is fixed at the start of the turn, so the one-ply heuristic no longer blunders into reach; Task 9 re-tunes
  assert.ok(wins / played >= 0.5, `AI won ${wins}/${played}`)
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

test('the AI pulls a doomed Pokémon out for a resistant reserve, and is repeatable', () => {
  const mk = (seed) => {
    const s = battle({ a: team([6, 9], 50, 0, 1, 2), b: team([9], 50, 1, 1, 1), seed })
    const mine = s.sides[0].team.find((c) => c.species === 6)
    mine.hp = Math.floor(mine.maxHp * 0.2)
    s.sides[0].active = [mine.uid]
    return s
  }
  const a = chooseCommands(mk(3), 0, { evals: 120, budgetMs: 2000, seed: 3 })
  const b = chooseCommands(mk(3), 0, { evals: 120, budgetMs: 2000, seed: 3 })
  assert.deepEqual(a, b)
  assert.doesNotThrow(() => step(mk(3), [...a, ...heuristic(mk(3), 1)]))
})
test('gym leaders use the same switching, never to an unavailable Pokémon', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = battle({ a: team(POOL, 45, 0, seed, 3), b: team(POOL, 45, 1, seed + 9, 3), seed })
    const cmds = chooseCommands(s, 1, { evals: 40, seed })
    for (const c of cmds.filter((x) => x.switch)) {
      const to = s.sides[1].team.find((m) => m.uid === c.switch)
      assert.ok(to && !to.fainted && !s.sides[1].active.includes(to.uid), `seed ${seed}`)
    }
    assert.doesNotThrow(() => step(s, [...heuristic(s, 0), ...cmds]), `seed ${seed}`)
  }
})

test('with a dodge rate the AI does not dodge a straight shot every single turn: aligned shooters connect a fair share of the time', async () => {
  const { createBattle, makeCombatant } = await import('../engine/state.mjs')
  const { stepMut } = await import('../engine/turn.mjs')
  const { MOVES } = await import('../data/battle-data.mjs')
  const { energyCost } = await import('../engine/constants.mjs')
  const mv = (id) => ({ id, energyCost: energyCost(MOVES[id].pp) })
  let sidesteps = 0
  let hits = 0
  const N = 120
  for (let seed = 1; seed <= N; seed++) {
    const shooter = makeCombatant({ uid: 'a', side: 0, species: 150, level: 24, types: ['psychic'], stats: { hp: 94, atk: 65, def: 56, spa: 96, spd: 49, spe: 75 }, moves: [mv('psybeam')] })
    const foe = makeCombatant({ uid: 'b', side: 1, species: 3, level: 24, types: ['grass', 'poison'], stats: { hp: 300, atk: 60, def: 60, spa: 60, spd: 60, spe: 10 }, moves: [mv('tackle'), mv('vine-whip')] })
    const s = createBattle({ seed, mode: '1v1', sides: [{ name: 'A', team: [shooter] }, { name: 'B', team: [foe] }], terrain: 'grass', startCol: 1 })
    const ai = chooseCommands(structuredClone(s), 1, { evals: 150, budgetMs: 100, seed, dodgeRate: 0.5 })
    if (ai[0].move === 'left' || ai[0].move === 'right') sidesteps++
    const ev = stepMut(s, [{ uid: 'a', move: 'stay', use: { move: 'psybeam', target: 'b' } }, ...ai])
    if (ev.some((e) => e.t === 'damage' && e.uid === 'b' && !e.cause)) hits++
  }
  assert.ok(sidesteps / N < 0.7, `sidestepped ${sidesteps}/${N}`)
  // a 1st sidestep now only grazes (70% acc x 0..25% dmg) and spam is blocked, so the AI sidesteps less often by design
  assert.ok(sidesteps / N > 0.05, `still dodges sometimes: ${sidesteps}/${N}`)
  assert.ok(hits / N > 0.25, `the straight shot connected ${hits}/${N}`)
})

test('the AI can never dodge more than two turns in a row, and dodges well under half of all turns', async () => {
  const { createBattle, makeCombatant } = await import('../engine/state.mjs')
  const { MOVES } = await import('../data/battle-data.mjs')
  const { energyCost } = await import('../engine/constants.mjs')
  const mv = (id) => ({ id, energyCost: energyCost(MOVES[id].pp) })
  let longest = 0
  let dodged = 0
  let turns = 0
  for (let seed = 1; seed <= 40; seed++) {
    const shooter = makeCombatant({ uid: 'a', side: 0, species: 150, level: 24, types: ['psychic'], stats: { hp: 9999, atk: 65, def: 56, spa: 96, spd: 49, spe: 75 }, moves: [mv('psybeam')] })
    const foe = makeCombatant({ uid: 'b', side: 1, species: 3, level: 24, types: ['grass', 'poison'], stats: { hp: 9999, atk: 60, def: 60, spa: 60, spd: 60, spe: 10 }, moves: [mv('tackle'), mv('vine-whip')] })
    const s = createBattle({ seed, mode: '1v1', sides: [{ name: 'A', team: [shooter] }, { name: 'B', team: [foe] }], terrain: 'grass', startCol: 1 })
    let run = 0
    for (let t = 0; t < 12 && !s.over; t++) {
      s.sides[0].team[0].energy = 100 // energy is not what is being measured here
      s.sides[1].team[0].energy = 100
      const ai = chooseCommands(structuredClone(s), 1, { evals: 60, budgetMs: 50, seed: seed * 31 + t, dodgeRate: 0.4, maxDodgeStreak: 2 })
      stepMut(s, [{ uid: 'a', move: 'stay', use: { move: 'psybeam', target: 'b' } }, ...ai])
      turns++
      const lateral = ai[0].move === 'left' || ai[0].move === 'right'
      run = lateral ? run + 1 : 0
      dodged += lateral ? 1 : 0
      longest = Math.max(longest, run)
      // put the foe back on its lane so every turn is an independent test of the dodge
      s.sides[1].team[0].pos = { lane: 1, col: 1 }
    }
  }
  assert.ok(longest <= 2, `longest dodge streak ${longest}`)
  assert.ok(dodged / turns < 0.45, `dodged ${dodged}/${turns} turns`)
})

// --- S1 ---
import { duel } from '../engine/testkit.mjs'
import { rankCommands } from './policy.mjs'


test('a fast AI Pokémon considers two-cell paths', () => {
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 100 } } })
  assert.ok(rankCommands(s, 'a').some((r) => Array.isArray(r.cmd.move) && r.cmd.move.length === 2))
  const even = duel()
  assert.ok(rankCommands(even, 'a').every((r) => !Array.isArray(r.cmd.move)))
})
test('the AI never issues an illegal command under the new order (seeded turns, 1v1 and 2v2)', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const double = seed % 2 === 0
    const s = battle({ a: team(POOL, 40, 0, seed, double ? 3 : 2), b: team(POOL, 40, 1, seed + 900, double ? 3 : 2), seed, mode: double ? '2v2' : '1v1' })
    for (let t = 0; t < 8 && !s.over; t++) {
      if (s.phase !== 'command') { stepMut(s, replacementCommandsOf(s)); continue }
      const cmds = [...chooseCommands(s, 0, { evals: 20, seed: seed * 31 + t }), ...heuristic(s, 1)]
      assert.doesNotThrow(() => stepMut(s, cmds), `seed ${seed} turn ${t}`)
    }
  }
})
import { replacementCommands as replacementCommandsOf } from './policy.mjs'

test('balance: always dodging no longer beats the one-ply AI by a wide margin (was 68% before S1)', () => {
  const PREFER = ['left', 'right', 'stay']
  const dodge = (state, side) => {
    const base = heuristic(state, side)
    return activeOf(state, side).map((c, i) => {
      const l = legalCommands(state, c.uid)
      let dir = PREFER.find((d) => l.moves.includes(d)) ?? 'stay'
      if (dir !== 'stay' && base[i].use && !l.stepUses.some((u) => u.move === base[i].use.move && u.target === base[i].use.target)) dir = 'stay'
      return { ...base[i], move: dir }
    })
  }
  let wins = 0
  let decisive = 0
  for (let g = 1; g <= 40; g++) {
    const species = [POOL[(g * 7) % POOL.length], POOL[(g * 13 + 5) % POOL.length], POOL[(g * 19 + 2) % POOL.length]]
    for (const mine of [0, 1]) {
      const s = battle({ a: team(species, 40, 0, g), b: team(species, 40, 1, g), seed: g * 2 + mine })
      const pol = [heuristic, heuristic]
      pol[mine] = dodge
      const w = play(s, pol)
      if (w !== 'draw') { decisive++; if (w === mine) wins++ }
    }
  }
  console.log(`always-dodge won ${wins}/${decisive}`)
  assert.ok(wins / decisive < 0.65, `always-dodge won ${wins}/${decisive}`)
})
import { legalCommands } from '../engine/turn.mjs'
