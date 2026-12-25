import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { makeCombatant } from '../engine/state.mjs'
import { playSessionEncounter } from './sessionSimulate.mjs'
import { WIN_CHANCE, winChanceJobs, winChanceEligibility, summarizeWinChance, runWinChanceJobs, estimateWinChance } from './winChance.mjs'

const member = (uid, species, types, moves, level = 40) =>
  makeCombatant({ uid, side: 0, species, level, types, stats: { hp: 120, atk: 90, def: 80, spa: 90, spd: 80, spe: 85 }, moves: moves.map((id) => MOVES[id]) })
const team = () => [member('p1', 25, ['electric'], ['thunderbolt', 'protect']), member('p2', 6, ['fire', 'flying'], ['flamethrower', 'earthquake'], 43)]
const gym = GYMS[0]

test('the registered estimator: 32 Auto draws per gym, 150-turn cap, independent roster and battle seeds', () => {
  assert.equal(WIN_CHANCE.draws, 32)
  assert.equal(WIN_CHANCE.maxTurns, 150)
  assert.equal(WIN_CHANCE.deadlineMs, 30000)
  const t = team()
  const jobs = winChanceJobs({ gymId: gym.id, team: t })
  assert.equal(jobs.length, 32)
  for (const j of jobs) {
    assert.deepEqual({ kind: j.pick.kind, id: j.pick.id }, { kind: 'gym', id: gym.id })
    assert.equal(j.maxTurns, 150)
    assert.equal(j.playerLevel, 42)
    assert.equal(j.mapContext.regionId, gym.region)
    assert.ok(Number.isSafeInteger(j.seed) && j.seed >= 0 && j.seed < 2 ** 32)
    assert.ok(Number.isSafeInteger(j.pick.rosterSeed) && j.pick.rosterSeed >= 0 && j.pick.rosterSeed < 2 ** 32)
    assert.notEqual(j.playerTeam, t, 'team is cloned per draw')
  }
  assert.equal(new Set(jobs.map((j) => j.seed)).size, 32)
  assert.equal(new Set(jobs.map((j) => j.pick.rosterSeed)).size, 32)
  assert.deepEqual(winChanceJobs({ gymId: gym.id, team: team() }).map((j) => j.seed), jobs.map((j) => j.seed), 'same team and gym give the same draws')
  assert.notDeepEqual(winChanceJobs({ gymId: GYMS[1].id, team: team() }).map((j) => j.seed), jobs.map((j) => j.seed))
  assert.throws(() => winChanceJobs({ gymId: 'nowhere', team: t }), /gym/i)
})

test('only teams like the evaluated ones are estimated: 4-6 Pokémon at level 27-46 without held items', () => {
  const at = (...levels) => levels.map((level, i) => ({ uid: `p${i}`, species: 25, level, item: null }))
  assert.equal(winChanceEligibility([]), 'empty')
  assert.equal(winChanceEligibility(null), 'empty')
  assert.equal(winChanceEligibility(at(1)), 'team-size')
  assert.equal(winChanceEligibility(at(40, 40, 40)), 'team-size')
  assert.equal(winChanceEligibility(at(27, 30, 40, 46)), null)
  assert.equal(winChanceEligibility(at(27, 30, 40, 46, 46, 27)), null)
  assert.equal(winChanceEligibility(at(26, 40, 40, 40)), 'level')
  assert.equal(winChanceEligibility(at(40, 40, 40, 47)), 'level')
  const held = at(40, 40, 40, 40); held[1].item = 'leftovers'
  assert.equal(winChanceEligibility(held), 'held-item')
})

test('the target is a win within the cap: draws and timeouts are non-wins', () => {
  const s = summarizeWinChance([0, 0, 1, 'draw', 'timeout', 0, 1, 1])
  assert.deepEqual(s, { samples: 8, wins: 3, timeouts: 1, probability: 3 / 8, percent: 38 })
  assert.throws(() => summarizeWinChance([]), /outcome/i)
  assert.throws(() => summarizeWinChance([0, 2]), /outcome/i)
})

test('the worker handler plays the real session simulator for each draw', () => {
  const jobs = winChanceJobs({ gymId: gym.id, team: team() }).slice(0, 2)
  const out = runWinChanceJobs(jobs)
  assert.deepEqual(out, jobs.map((j) => playSessionEncounter(j).winner))
  for (const w of out) assert.ok([0, 1, 'draw', 'timeout'].includes(w))
})

function fakeWorker(script) {
  const w = { posted: [], terminated: false, onmessage: null, onerror: null }
  w.postMessage = (msg) => { w.posted.push(msg); script(w, msg) }
  w.terminate = () => { w.terminated = true }
  return w
}

test('the client splits draws across workers and summarizes every outcome', async () => {
  const jobs = Array.from({ length: 32 }, (_, i) => ({ i }))
  const made = []
  const s = await estimateWinChance({
    jobs,
    workers: 2,
    createWorker: () => { const w = fakeWorker((self, msg) => queueMicrotask(() => self.onmessage({ data: { outcomes: msg.jobs.map((j) => (j.i % 4 === 0 ? 0 : 1)) } }))); made.push(w); return w },
  })
  assert.equal(made.length, 2)
  assert.deepEqual(made.map((w) => w.posted[0].jobs.length), [16, 16])
  assert.ok(made.every((w) => w.terminated))
  assert.deepEqual(s, { samples: 32, wins: 8, timeouts: 0, probability: 0.25, percent: 25 })
})

test('the client enforces the deadline and stops the workers instead of showing a partial estimate', async () => {
  const made = []
  await assert.rejects(estimateWinChance({
    jobs: [{}, {}],
    workers: 2,
    deadlineMs: 20,
    createWorker: () => { const w = fakeWorker(() => {}); made.push(w); return w },
  }), (e) => e.code === 'deadline')
  assert.ok(made.every((w) => w.terminated))
})

test('a worker failure or a wrong-sized answer rejects and stops every worker', async () => {
  const made = []
  await assert.rejects(estimateWinChance({
    jobs: [{}, {}, {}, {}],
    workers: 2,
    createWorker: () => { const w = fakeWorker((self) => queueMicrotask(() => self.onerror({ message: 'boom' }))); made.push(w); return w },
  }), (e) => e.code === 'worker')
  assert.ok(made.every((w) => w.terminated))
  await assert.rejects(estimateWinChance({
    jobs: [{}, {}],
    workers: 1,
    createWorker: () => fakeWorker((self) => queueMicrotask(() => self.onmessage({ data: { outcomes: [0] } }))),
  }), (e) => e.code === 'worker')
})

test('a worker that cannot start leaves no other worker running', async () => {
  const made = []
  let calls = 0
  await assert.rejects(estimateWinChance({
    jobs: [{}, {}],
    workers: 2,
    createWorker: () => { if (calls++ === 0) throw Error('no workers here'); const w = fakeWorker(() => {}); made.push(w); return w },
  }), (e) => e.code === 'worker')
  assert.ok(made.every((w) => w.terminated), 'no live worker after a rejected estimate')
})

test('an aborted estimate stops its workers', async () => {
  const made = []
  const ctl = new AbortController()
  const p = estimateWinChance({ jobs: [{}, {}], workers: 2, signal: ctl.signal, createWorker: () => { const w = fakeWorker(() => {}); made.push(w); return w } })
  ctl.abort()
  await assert.rejects(p, (e) => e.code === 'aborted')
  assert.ok(made.every((w) => w.terminated))
})
