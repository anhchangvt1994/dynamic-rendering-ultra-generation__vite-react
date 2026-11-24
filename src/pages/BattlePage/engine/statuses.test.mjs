import test from 'node:test'
import assert from 'node:assert/strict'
import { cureStatus, confuse, inflictStatus } from './effects.mjs'
import { endOfTurn } from './residual.mjs'
import { effectiveSpeed } from './order.mjs'
import { A, B, duel, has, use } from './testkit.mjs'
import { MAX_TURNS, MIN_TURNS } from './statuses.mjs'

const turnsOf = (seed, status) => {
  const s = duel({ seed })
  inflictStatus(s, A(s), status, [], null)
  let n = 0
  while (status in A(s).statuses) {
    endOfTurn(s, [])
    n++
    assert.ok(n <= MAX_TURNS + 1)
  }
  return n
}

test('several adverse statuses can be held together; the same one never stacks', () => {
  const s = duel()
  const ev = []
  assert.equal(inflictStatus(s, A(s), 'brn', ev, null), true)
  assert.equal(inflictStatus(s, A(s), 'par', ev, null), true)
  assert.equal(inflictStatus(s, A(s), 'slp', ev, null), true)
  assert.equal(inflictStatus(s, A(s), 'psn', ev, null), true)
  assert.equal(inflictStatus(s, A(s), 'brn', ev, null), false)
  assert.equal(inflictStatus(s, A(s), 'tox', ev, null), false, 'only one kind of poison at a time')
  assert.deepEqual(Object.keys(A(s).statuses).sort(), ['brn', 'par', 'psn', 'slp'])
  assert.equal(ev.filter((e) => e.t === 'status').length, 4)
})

test('freeze and confusion coexist', () => {
  const s = duel()
  assert.equal(inflictStatus(s, A(s), 'frz', [], null), true)
  assert.equal(confuse(s, A(s), []), true)
  assert.ok('frz' in A(s).statuses && A(s).volatile.confusion > 0)
})

test('type and ability immunities still hold', () => {
  const s = duel({ a: { types: ['fire'] }, b: { types: ['steel'] } })
  assert.equal(inflictStatus(s, A(s), 'brn', [], null), false)
  assert.equal(inflictStatus(s, B(s), 'psn', [], null), false)
  assert.equal(inflictStatus(s, B(s), 'brn', [], null), true)
})

test('every status lasts 2–7 turns from the seeded RNG and ends with a cure event', () => {
  const seen = new Set()
  for (let seed = 1; seed <= 200; seed++) for (const st of ['brn', 'par', 'slp', 'frz', 'psn']) {
    const n = turnsOf(seed, st)
    assert.ok(n >= MIN_TURNS && n <= MAX_TURNS, `${st} ${n}`)
    seen.add(n)
  }
  assert.deepEqual([...seen].sort(), [2, 3, 4, 5, 6, 7])
  const s = duel()
  inflictStatus(s, A(s), 'brn', [], null)
  const ev = []
  for (let i = 0; i < 8; i++) endOfTurn(s, ev)
  assert.equal(ev.filter((e) => e.t === 'cure' && e.status === 'brn').length, 1)
})

test('the same seed gives the same durations', () => {
  assert.equal(turnsOf(7, 'slp'), turnsOf(7, 'slp'))
  const all = new Set(Array.from({ length: 50 }, (_, i) => turnsOf(i + 1, 'slp')))
  assert.ok(all.size > 1)
})

test('expiry removes only the expired status', () => {
  const s = duel()
  A(s).statuses = { brn: 1, par: 5 }
  const ev = []
  endOfTurn(s, ev)
  assert.deepEqual(Object.keys(A(s).statuses), ['par'])
  assert.deepEqual(ev.filter((e) => e.t === 'cure').map((e) => e.status), ['brn'])
})

test('burn and poison both hurt at the end of the turn, each exactly once', () => {
  const s = duel()
  A(s).statuses = { brn: 5, psn: 5 }
  const ev = []
  endOfTurn(s, ev)
  const hits = ev.filter((e) => e.t === 'damage' && e.uid === 'a')
  assert.deepEqual(hits.map((e) => [e.cause, e.amount]), [['poison', 25], ['burn', 12]])
})

test('paralysis halves speed together with other statuses', () => {
  const s = duel()
  const base = effectiveSpeed(s, A(s))
  A(s).statuses = { par: 5, brn: 5 }
  assert.equal(effectiveSpeed(s, A(s)), Math.floor(base / 2))
})

test('curing removes one status or all of them, each with its own event', () => {
  const s = duel()
  A(s).statuses = { brn: 3, par: 3, psn: 3 }
  const ev = []
  cureStatus(A(s), ev, 'par')
  assert.deepEqual(Object.keys(A(s).statuses).sort(), ['brn', 'psn'])
  cureStatus(A(s), ev)
  assert.deepEqual(A(s).statuses, {})
  assert.deepEqual(ev.filter((e) => e.t === 'cure').map((e) => e.status), ['par', 'brn', 'psn'])
})

test('frozen or asleep, a Pokémon may still choose a step (it may thaw or wake when it acts)', async () => {
  const { legalMoves } = await import('./grid.mjs')
  const s = duel()
  A(s).statuses = { frz: 5 }
  assert.ok(legalMoves(s, A(s)).length > 1)
  A(s).statuses = { slp: 5 }
  assert.ok(legalMoves(s, A(s)).length > 1)
})
