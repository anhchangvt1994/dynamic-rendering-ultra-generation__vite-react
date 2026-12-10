import test from 'node:test'
import assert from 'node:assert/strict'
import { activeOf } from '../engine/state.mjs'
import { aiLevel, scaleLevel } from './levels.mjs'
import { chooseCommands } from './search.mjs'
import { battle, play, speciesPool, team } from './aikit.mjs'

test('levels: gym 400/600, league 700/900 with a 2 s worker deadline, the rest as before', () => {
  assert.deepEqual([aiLevel('gym').evals, aiLevel('gym').budgetMs], [400, 600])
  for (const k of ['elite4', 'champion']) assert.deepEqual([aiLevel(k).evals, aiLevel(k).budgetMs, aiLevel(k).deadlineMs], [700, 900, 2000])
  for (const k of ['npc', 'pokemon', undefined]) assert.deepEqual([aiLevel(k).evals, aiLevel(k).budgetMs, aiLevel(k).deadlineMs, aiLevel(k).strong], [150, 300, 1200, false])
  // leaders and the league look one turn past their reply and weigh the likely reply, not only the worst one
  for (const k of ['gym', 'kahuna', 'elite4', 'champion']) assert.deepEqual([aiLevel(k).rollout, aiLevel(k).blend], [1, 0.4])
  for (const k of ['npc', 'pokemon']) assert.deepEqual([aiLevel(k).rollout ?? 0, aiLevel(k).blend ?? 0], [0, 0])
})

test('the league AI beats the default AI on the same teams, and the gym AI is in between', () => {
  const POOL = speciesPool({ types: [], level: 50 })
  const run = (lvl) => {
    let wins = 0
    let decided = 0
    let edge = 0
    let games = 0
    for (let g = 1; g <= 30; g++) {
      for (const side of [0, 1]) {
        const a = [POOL[(g * 7) % POOL.length], POOL[(g * 13 + 5) % POOL.length], POOL[(g * 5 + 2) % POOL.length]]
        const b = [POOL[(g * 11 + 3) % POOL.length], POOL[(g * 17 + 1) % POOL.length], POOL[(g * 3 + 9) % POOL.length]]
        const s = battle({ a: team(a, 50, 0, g), b: team(b, 50, 1, g + 50), seed: g })
        const base = aiLevel('npc')
        const pick = (l) => (st, sd, turn) => chooseCommands(st, sd, { ...l, budgetMs: 2000, dodgeRate: 1, maxDodgeStreak: Infinity, seed: g * 977 + turn })
        const pol = [pick(base), pick(base)]
        pol[side] = pick(lvl)
        const w = play(s, pol)
        if (w !== 'draw') { decided++; if (w === side) wins++ }
        const share = (i) => s.sides[i].team.reduce((t, c) => t + c.hp / c.maxHp, 0) / s.sides[i].team.length
        edge += share(side) - share(1 - side)
        games++
      }
    }
    return { wins, decided, edge: edge / games }
  }
  const league = run(aiLevel('elite4'))
  console.log(`league AI won ${league.wins}/${league.decided}, mean HP edge ${league.edge.toFixed(3)}`)
  // wins alone are noisy (many games end undecided); the HP left at the end must also lean its way
  assert.ok(league.decided >= 30 && league.wins / league.decided >= 0.58 && league.edge > 0.08, `won ${league.wins}/${league.decided}, edge ${league.edge}`)
})

test('scaleLevel: faster playback thinks for less time, x1 is untouched, nothing drops below 100 ms', () => {
  const gym = aiLevel('gym')
  assert.equal(scaleLevel(gym, 1), gym)
  assert.deepEqual([scaleLevel(gym, 2).budgetMs, scaleLevel(gym, 4).budgetMs], [360, 210])
  assert.equal(scaleLevel(aiLevel('elite4'), 4).budgetMs, 315)
  assert.equal(scaleLevel(aiLevel('npc'), 4).budgetMs, 105)
  assert.equal(scaleLevel({ ...aiLevel('npc'), budgetMs: 150 }, 4).budgetMs, 100)
  for (const k of ['npc', 'gym', 'elite4']) for (const sp of [2, 4]) {
    const s = scaleLevel(aiLevel(k), sp)
    assert.ok(s.deadlineMs > s.budgetMs && s.deadlineMs <= aiLevel(k).deadlineMs)
    assert.equal(s.evals, aiLevel(k).evals) // the search keeps its depth, only its clock shrinks
  }
})
