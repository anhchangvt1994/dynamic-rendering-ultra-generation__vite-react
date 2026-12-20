import test from 'node:test'
import assert from 'node:assert/strict'
import * as pilot from './item-pilot.mjs'
import { loadPlayerSeed } from './player-fixture.mjs'

test('legalTeam excludes unavailable, high-level, duplicate and unsupported initial moves', () => {
  const rows = new Map([[25, [
    { move: 'thunderbolt', method: 'machine', level: 0 },
    { move: 'thunder', method: 'level-up', level: 90 },
    { move: 'quick-attack', method: 'level-up', level: 1 },
    { move: 'quick-attack', method: 'level-up', level: 2 },
    { move: 'not-real', method: 'level-up', level: 1 },
  ]]])
  const t = pilot.legalTeam({ ids: [25], level: 30, jitter: [0] }, rows)
  assert.deepEqual(t[0].moves.map(m => m.id), ['quick-attack'])
  assert.equal(t[0].item, null)
  assert.throws(() => pilot.legalTeam({ ids: [25], level: 30 }, new Map([[25, []]])), /moves/i)
})

test('fresh experiment population has supported legal moves and disjoint decision/evaluation seeds', () => {
  const learnsets = loadPlayerSeed()
  for (const id of pilot.PROTOCOL.teams) {
    const team = pilot.teamFor(id, learnsets)
    for (const c of team) for (const m of c.moves) assert.ok(c.build.battleLearnset.some(r => r.move === m.id && r.method === 'level-up' && r.level <= c.level))
    const seeds = ['decision', 'evaluation'].flatMap(split => Array.from({ length: split === 'decision' ? 2 : 8 }, (_, i) => pilot.experimentSeed(id, 'kanto-brock', split, i)))
    assert.equal(new Set(seeds).size, 10)
  }
})

test('case filter depends only on decision seeds, changes one item and never mutates team', () => {
  const team = pilot.legalTeam({ ids: [25], level: 30, jitter: [0] }, new Map([[25, [{ move: 'thunderbolt', method: 'level-up', level: 1 }]]]))
  const before = structuredClone(team)
  const decision = new Set([0, 1].map(i => pilot.experimentSeed(1960001, 'kanto-brock', 'decision', i)))
  let calls = 0
  const play = input => {
    calls++
    const changed = input.playerTeam[0].item === 'magnet'
    assert.equal(input.pick.rosterSeed, pilot.experimentSeed(1960001, 'kanto-brock', 'roster', 0))
    return { winner: decision.has(input.seed) ? (changed ? 0 : 1) : (changed ? 1 : 0), turns: 1, policyVersion: 2 }
  }
  const row = pilot.evaluateCase({ teamId: 1960001, gymId: 'kanto-brock', team }, play)
  assert.equal(row.accept, true)
  assert.deepEqual(row.change, { uid: 'p1', itemId: 'magnet' })
  assert.equal(calls, 20)
  assert.equal(row.filtered, 0)
  assert.equal(row.unchanged, 1)
  assert.deepEqual(team, before)
})

test('ties abstain and missing proposals do not play duplicated unchanged branches', () => {
  const team = pilot.teamFor(1960001, loadPlayerSeed())
  const tied = pilot.evaluateCase({ teamId: 1960001, gymId: 'kanto-brock', team }, () => ({ winner: 'draw', turns: 1, policyVersion: 2 }))
  assert.equal(tied.accept, false)
  assert.equal(tied.filtered, tied.unchanged)
  assert.throws(() => pilot.evaluateCase({ teamId: 1960001, gymId: 'kanto-brock', team }, () => ({ blocked: 'bad' })), /battle/i)
})

test('summary rejects incomplete/duplicate cases and computes gains on complete team clusters', () => {
  assert.throws(() => pilot.summarize([]), /incomplete/i)
  const rows = pilot.PROTOCOL.teams.flatMap(teamId => pilot.PROTOCOL.gyms.map(gymId => ({ teamId, gymId, unchanged: 0, qualitative: 0, filtered: 1, accept: true, decisionMs: 10, battles: 20, timeouts: 0 })))
  const result = pilot.summarize(rows)
  assert.equal(result.gates.pass, true)
  assert.equal(result.gainUnchanged.mean, 1)
  assert.equal(result.gainQualitative.low, 1)
  assert.equal(result.clusters, 24)
  assert.throws(() => pilot.summarize([...rows.slice(1), rows[1]]), /duplicate|incomplete/i)
})
