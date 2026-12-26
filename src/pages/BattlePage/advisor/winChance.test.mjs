import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { makeCombatant } from '../engine/state.mjs'
import { playSessionEncounter } from './sessionSimulate.mjs'
import { WIN_CHANCE, winChanceJobs, winChanceEligibility, summarizeWinChance, runWinChanceJobs, estimateWinChance, workerCount } from './winChance.mjs'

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

test('valid battle teams can simulate without the research size, level or item restrictions', () => {
  const at = (...levels) => levels.map((level, i) => ({ uid: `p${i}`, species: 25, level, item: null }))
  assert.equal(winChanceEligibility([]), 'empty')
  assert.equal(winChanceEligibility(null), 'empty')
  assert.equal(winChanceEligibility(at(1)), null)
  assert.equal(winChanceEligibility(at(40, 40, 40)), null)
  assert.equal(winChanceEligibility(at(27, 30, 40, 46)), null)
  assert.equal(winChanceEligibility(at(27, 30, 40, 46, 46, 27)), null)
  assert.equal(winChanceEligibility(at(26, 40, 40, 40)), null)
  assert.equal(winChanceEligibility(at(40, 40, 40, 100)), null)
  assert.equal(winChanceEligibility(at(0)), 'level')
  assert.equal(winChanceEligibility(at(101)), 'level')
  const held = at(40, 40, 40, 40); held[1].item = 'leftovers'
  assert.equal(winChanceEligibility(held), null)
})

test('the target is a win within the cap: draws and timeouts are non-wins', () => {
  const s = summarizeWinChance([0, 0, 1, 'draw', 'timeout', 0, 1, 1])
  assert.deepEqual({ ...s, low: undefined, high: undefined }, { samples: 8, wins: 3, timeouts: 1, probability: 3 / 8, percent: 38, low: undefined, high: undefined })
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
  assert.deepEqual({ ...s, low: undefined, high: undefined }, { samples: 32, wins: 8, timeouts: 0, probability: 0.25, percent: 25, low: undefined, high: undefined })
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

test('the sampling range is a 95% Wilson interval that always contains the estimate and stays within 0-100', () => {
  const half = summarizeWinChance([...Array(16).fill(0), ...Array(16).fill(1)])
  assert.equal(half.percent, 50)
  assert.equal(half.low, 34, 'Wilson 16/32: 0.5 - 0.164')
  assert.equal(half.high, 66)
  const none = summarizeWinChance(Array(32).fill(1))
  assert.equal(none.low, 0)
  assert.ok(none.high > 0 && none.high < 15, 'zero wins of 32 is still not certain: ' + none.high)
  const all = summarizeWinChance(Array(32).fill(0))
  assert.equal(all.high, 100)
  assert.ok(all.low > 85 && all.low < 100)
  for (let w = 0; w <= 32; w++) {
    const r = summarizeWinChance([...Array(w).fill(0), ...Array(32 - w).fill(1)])
    assert.ok(r.low <= r.percent && r.percent <= r.high, w + ' wins')
  }
})

test('more workers never change the answer, only the time', async () => {
  const jobs = Array.from({ length: 32 }, (_, i) => ({ i }))
  const run = (workers) => estimateWinChance({ jobs, workers, createWorker: () => fakeWorker((self, msg) => queueMicrotask(() => self.onmessage({ data: { outcomes: msg.jobs.map((j) => (j.i % 3 === 0 ? 0 : 1)) } }))) })
  const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(run))
  assert.deepEqual([b, c, d], [a, a, a])
})

test('worker count follows the device but stays between 2 and 4', () => {
  assert.equal(workerCount(undefined), 2)
  assert.equal(workerCount(1), 2)
  assert.equal(workerCount(2), 2)
  assert.equal(workerCount(4), 3)
  assert.equal(workerCount(8), 4)
  assert.equal(workerCount(32), 4)
})
