import test from 'node:test'
import assert from 'node:assert/strict'
import { pilotJobs, sampleArgs, measureBattle } from './probability-throughput.mjs'

test('pilot has 192 unique cases and disjoint roster/battle seed domains', () => {
  const jobs = pilotJobs()
  assert.equal(jobs.length, 192)
  assert.equal(new Set(jobs.map(x => JSON.stringify(x))).size, 192)
  const roster = new Set(), battle = new Set()
  for (const job of jobs) {
    const args = sampleArgs(job, [])
    roster.add(args.pick.rosterSeed); battle.add(args.seed)
    assert.notEqual(args.pick.rosterSeed, args.seed)
  }
  assert.equal(roster.size, 192); assert.equal(battle.size, 192)
  assert.equal([...roster].some(x => battle.has(x)), false)
})
test('sampling clones input and derives changing rosters for repeated pre-ticket draws', () => {
  const team = [{ level: 50, moves: [{ id: 'tackle' }] }], before = structuredClone(team)
  const [a,b] = pilotJobs()
  const first = sampleArgs(a, team), second = sampleArgs(b, team)
  assert.notEqual(first.pick.rosterSeed, second.pick.rosterSeed)
  first.playerTeam[0].moves[0].id = 'changed'
  assert.deepEqual(team, before)
})
test('measurement keeps timeout visible and rejects blocked/invalid results', () => {
  const job = pilotJobs()[0]
  for (const winner of [0,1,'draw','timeout']) {
    const row = measureBattle(job, [], () => ({ winner, turns: 150 }))
    assert.equal(row.winner, winner)
    assert.ok(row.ms >= 0)
  }
  assert.throws(() => measureBattle(job, [], () => ({ blocked: 'bad' })), /Invalid/)
  assert.throws(() => measureBattle(job, [], () => ({ winner: undefined })), /Invalid/)
  assert.throws(() => measureBattle(job, [], () => { throw Error('engine crash') }), /engine crash/)
})
