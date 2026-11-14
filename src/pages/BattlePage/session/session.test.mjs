import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { commandsForSide } from '../ai/policy.mjs'
import { makeCombatant } from '../engine/state.mjs'
import { buildEncounter } from '../encounter.mjs'
import { createSession } from './session.mjs'
import { createAiClient } from './aiClient.mjs'
import { handle } from './aiProtocol.mjs'

const mine = (n, level = 30) => Array.from({ length: n }, (_, i) => makeCombatant({ uid: `p${i + 1}`, side: 0, species: 25, level, types: ['electric'], stats: { hp: 90, atk: 70, def: 60, spa: 80, spd: 60, spe: 90 }, moves: [{ id: 'thunderbolt', energyCost: 7 }, { id: 'quick-attack', energyCost: 5 }, { id: 'tackle', energyCost: 5 }] }))
const setup = (team, pick = { kind: 'pokemon', id: '19' }, seed = 3) => buildEncounter({ pick, playerTeam: team, playerLevel: 30, seed, mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: 'kanto' } })

test('a whole battle can be played through the session', () => {
  const s = createSession(setup(mine(2)), 3)
  let turns = 0
  while (!s.result() && turns < 150) {
    if (s.phase === 'replace') {
      s.submitReplacement(s.turn, s.pending()[0].options[0])
      continue
    }
    const r = s.submit(s.turn, commandsForSide(s.state, 0), commandsForSide(s.state, 1))
    assert.equal(r.stale, false)
    turns++
  }
  assert.ok(s.result())
  assert.ok(turns > 1)
})
test('a turn that was already played is refused instead of played twice', () => {
  const s = createSession(setup(mine(1)), 4)
  const turn = s.turn
  const first = s.submit(turn, commandsForSide(s.state, 0), commandsForSide(s.state, 1))
  assert.equal(first.stale, false)
  const hp = JSON.stringify(s.state.sides)
  const again = s.submit(turn, commandsForSide(s.state, 0), commandsForSide(s.state, 1))
  assert.equal(again.stale, true)
  assert.equal(JSON.stringify(s.state.sides), hp)
  assert.equal(s.turn, turn + 1)
})
test('a replacement phase only accepts a replacement and offers the reserves', () => {
  const team = mine(3)
  team[0].hp = 1
  const e = setup(team)
  e.sides[1].team[0].stats.atk = 999
  e.sides[1].team[0].stats.spe = 999
  const s = createSession(e, 5)
  s.submit(0, commandsForSide(s.state, 0), commandsForSide(s.state, 1))
  assert.equal(s.phase, 'replace')
  const [p] = s.pending()
  assert.deepEqual(p.options.sort(), ['p2', 'p3'])
  assert.throws(() => s.submit(s.turn, [], []), /bad_command/)
  s.submitReplacement(s.turn, 'p3')
  assert.equal(s.state.sides[0].active[0], 'p3')
  assert.equal(s.phase, 'command')
})
test('the opponent is answered for by the engine-simulating AI and the win-rate estimate leaves the state alone', async () => {
  const s = createSession(setup(mine(1)), 6)
  const ai = createAiClient({})
  const before = JSON.stringify(s.state)
  const { commands, source } = await ai.choose(s.state, 1, { evals: 30, seed: 1 })
  assert.equal(source, 'local')
  assert.equal(commands.length, 1)
  const w = await ai.winrate(s.state, { games: 20, seed: 2 })
  assert.ok(Math.abs(w.p0 + w.p1 + w.draws - 1) < 1e-9)
  assert.equal(JSON.stringify(s.state), before)
})

test('the worker protocol answers choose and winrate, and turns bad input into an error', () => {
  const s = createSession(setup(mine(1)), 7)
  const state = JSON.parse(JSON.stringify(s.state))
  const c = handle({ id: 1, type: 'choose', state, side: 1, opts: { evals: 30 } })
  assert.equal(c.type, 'commands')
  assert.equal(c.id, 1)
  assert.doesNotThrow(() => s.submit(0, commandsForSide(s.state, 0), c.commands))
  const w = handle({ id: 2, type: 'winrate', state, games: 10, seed: 1 })
  assert.equal(w.type, 'winrate')
  assert.ok(Math.abs(w.p0 + w.p1 + w.draws - 1) < 1e-9)
  assert.equal(handle({ id: 3, type: 'nope' }).type, 'error')
  assert.equal(handle({ id: 4, type: 'choose', state: { broken: true }, side: 1 }).type, 'error')
  assert.equal(handle(null).type, 'error')
})

test('a slow worker falls back to the one-ply policy after the deadline (never stuck thinking)', async () => {
  const worker = { postMessage() {}, onmessage: null, terminate() {} }
  const ai = createAiClient({ worker, deadlineMs: 40 })
  const s = createSession(setup(mine(1)), 8)
  const t0 = performance.now()
  const r = await ai.choose(s.state, 1)
  assert.equal(r.source, 'fallback')
  assert.ok(r.commands.length === 1)
  assert.ok(performance.now() - t0 < 400)
  assert.equal(await ai.winrate(s.state, { games: 5 }), null)
})
test('a worker that answers is used; one that errors falls back', async () => {
  const good = { terminate() {}, onmessage: null, postMessage(m) { queueMicrotask(() => this.onmessage({ data: handle(m) })) } }
  const aiGood = createAiClient({ worker: good, deadlineMs: 2000 })
  const s = createSession(setup(mine(1)), 9)
  assert.equal((await aiGood.choose(JSON.parse(JSON.stringify(s.state)), 1, { evals: 20 })).source, 'worker')
  const broken = { terminate() {}, onmessage: null, postMessage() { throw new Error('cloned badly') } }
  assert.equal((await createAiClient({ worker: broken }).choose(s.state, 1)).source, 'fallback')
  const crashing = { terminate() {}, onmessage: null, onerror: null, postMessage() { queueMicrotask(() => this.onerror?.(new Error('boom'))) } }
  const aiCrash = createAiClient({ worker: crashing, deadlineMs: 2000 })
  assert.equal((await aiCrash.choose(s.state, 1)).source, 'fallback')
})
test('disposing the client frees waiting requests and terminates the worker', async () => {
  let ended = false
  const worker = { postMessage() {}, onmessage: null, terminate() { ended = true } }
  const ai = createAiClient({ worker, deadlineMs: 5000 })
  const s = createSession(setup(mine(1)), 10)
  const p = ai.choose(s.state, 1)
  ai.dispose()
  assert.equal((await p).source, 'fallback')
  assert.equal(ended, true)
})
