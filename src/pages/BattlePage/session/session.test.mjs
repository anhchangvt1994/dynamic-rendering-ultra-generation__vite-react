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

test('opening entry effects are visible before first commands and are emitted only once', () => {
  const built = setup(mine(1))
  built.sides[1].team[0].ability = 'intimidate'
  for (const side of built.sides) for (const member of side.team) member.hp = member.maxHp = member.stats.hp = 10000
  // Intimidate acts after the player's entry (which resets its boosts).
  built.sides[1].team[0].stats.spe = 1
  const s = createSession(built, 3)
  assert.equal(s.state.started, true)
  assert.equal(s.state.sides[0].team[0].boosts.atk, -1)
  assert.throws(() => s.submit(0, [], []), /bad_command/)
  const first = s.submit(0, commandsForSide(s.state, 0), commandsForSide(s.state, 1))
  assert.equal(first.events.filter(e => e.t === 'switchIn').length, 2)
  assert.equal(s.turn, 1)
  const beforeStale = structuredClone(s.state)
  assert.equal(s.submit(0, [], []).stale, true)
  assert.deepEqual(s.state, beforeStale)
  assert.equal(s.result(), null, 'high-HP fixture must reach the second turn')
  assert.equal(s.phase, 'command')
  const second = s.submit(s.turn, commandsForSide(s.state, 0), commandsForSide(s.state, 1))
  assert.equal(second.events.filter(e => e.t === 'switchIn').length, 0, 'opening is not replayed on the next turn')
})

test('first-turn paths are chosen after entry weather changes mobility, without a bad_command retry', () => {
  const built = setup(mine(1))
  built.sides[0].team[0].stats.spe = 90
  built.sides[1].team[0].stats.spe = 60
  built.sides[1].team[0].ability = 'swiftswim'
  // Player sets rain on entry: the opponent becomes faster before either side plans.
  built.sides[0].team[0].ability = 'drizzle'
  const s = createSession(built, 3)
  assert.equal(s.state.field.weather, 'rain')
  assert.ok(s.legal('p1').paths.every(path => path.length <= 1), 'rain-boosted foe makes the player too slow for a two-cell path')
  const player = commandsForSide(s.state, 0)
  const enemy = commandsForSide(s.state, 1)
  assert.doesNotThrow(() => s.submit(0, player, enemy))
  assert.equal(s.turn, 1)
})

test('a whole battle can be played through the session', () => {
  // S1: a faster Pokémon now strikes before the foe can sidestep, so a level-30 team ends it in one turn; a weak team plays several
  const s = createSession(setup(mine(2, 5)), 3)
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

test('every real battle opens on the second column from the net, so there is room to advance and to retreat', () => {
  for (const [team, mode] of [[mine(1), '1v1'], [mine(2), '2v2']]) {
    const s = createSession(setup(team), 3)
    for (const c of [0, 1].flatMap((side) => s.state.sides[side].active.map((uid) => s.state.sides[side].team.find((x) => x.uid === uid)))) {
      assert.equal(c.pos.col, 1, `${mode}: ${c.uid} starts on column 2`)
    }
  }
})

test('when only the opponent loses its Pokémon, the AI replaces it itself and the player is never asked', () => {
  const foes = Array.from({ length: 3 }, (_, i) => makeCombatant({ uid: `f${i + 1}`, side: 1, species: 19, level: 30, types: ['normal'], stats: { hp: 90, atk: 70, def: 60, spa: 80, spd: 60, spe: 50 }, moves: [{ id: 'tackle', energyCost: 5 }] }))
  const setupOwn = { mode: '1v1', sides: [{ name: 'Bạn', team: mine(2) }, { name: 'Địch', team: foes }], arena: 'grass', field: {} }
  const s = createSession(setupOwn, 5)
  s.state.sides[1].team[0].hp = 1 // the first foe falls to any hit
  s.state.sides[0].team[0].stats.spe = 999
  const r = s.submit(0, [{ uid: 'p1', move: 'stay', use: { move: 'thunderbolt', target: 'f1' } }], [{ uid: 'f1', move: 'stay', use: { move: 'tackle', target: 'p1' } }])
  assert.ok(r.events.some((e) => e.t === 'faint' && e.uid === 'f1'))
  assert.equal(s.phase, 'command', 'no replacement prompt: the engine is back to taking commands')
  assert.deepEqual(s.pending(), [])
  assert.equal(s.state.sides[1].active[0], 'f2')
  assert.ok(r.events.some((e) => e.t === 'switchIn' && e.uid === 'f2'), 'the switch-in is part of the replayed events')
})

test('two of your Pokémon fainting together: both slots are filled, whatever the player picked', () => {
  const faintBoth = () => {
    const e = setup(mine(4), { kind: 'gym', id: 'kanto-brock' })
    e.sides[0].team.forEach((c) => { c.stats.hp = c.hp = c.maxHp = 9999 })
    const s = createSession(e, 9)
    s.submit(s.turn, commandsForSide(s.state, 0), commandsForSide(s.state, 1))
    for (const uid of s.state.sides[0].active) s.state.sides[0].team.find((c) => c.uid === uid).fainted = true
    s.state.pending = s.state.sides[0].active.map((_, slot) => ({ side: 0, slot }))
    s.state.phase = 'replace'
    return s
  }
  // a list: one pick per slot
  let s = faintBoth()
  const asked = s.pending()
  assert.equal(asked.length, 2)
  s.submitReplacement(s.turn, ['p3', 'p4'])
  assert.deepEqual([...s.state.sides[0].active].sort(), ['p3', 'p4'])
  assert.equal(s.phase, 'command')
  // a single uid used to be given to both slots and throw: the second slot now takes the best reserve left
  s = faintBoth()
  assert.doesNotThrow(() => s.submitReplacement(s.turn, 'p3'))
  assert.equal(new Set(s.state.sides[0].active).size, 2)
  assert.ok(s.state.sides[0].active.includes('p3'))
  assert.equal(s.phase, 'command')
  // garbage and repeats are replaced too
  s = faintBoth()
  assert.doesNotThrow(() => s.submitReplacement(s.turn, ['p3', 'p3']))
  assert.equal(new Set(s.state.sides[0].active).size, 2)
})

test('session initializes tacticalRoles and updates them on setRoles', () => {
  const s = createSession(setup(mine(2)), 14)
  assert.ok(s.state.tacticalRoles?.p1?.primary)
  const r0 = s.revision
  s.setRoles({ rolesByPokemon: { p1: { primary: 'tank', secondary: null } } })
  assert.equal(s.state.tacticalRoles.p1.primary, 'tank')
  assert.ok(s.revision > r0)
})

test('session submitReplacement places entrants at requested non-colliding role coordinates', () => {
  const e15 = setup(mine(4), { kind: 'gym', id: 'kanto-brock' })
  e15.sides[0].team.forEach((c) => { c.stats.hp = c.hp = c.maxHp = 9999 })
  const s = createSession(e15, 15)
  s.submit(s.turn, commandsForSide(s.state, 0), commandsForSide(s.state, 1))
  for (const uid of s.state.sides[0].active) s.state.sides[0].team.find((c) => c.uid === uid).fainted = true
  s.state.pending = s.state.sides[0].active.map((_, slot) => ({ side: 0, slot }))
  s.state.phase = 'replace'
  s.submitReplacement(s.turn, [{ uid: 'p3', pos: { lane: 1, col: 0 } }, { uid: 'p4', pos: { lane: 2, col: 2 } }])
  assert.deepEqual(s.state.sides[0].team.find((c) => c.uid === 'p3').pos, { lane: 1, col: 0 })
  assert.deepEqual(s.state.sides[0].team.find((c) => c.uid === 'p4').pos, { lane: 2, col: 2 })
})

test('session replaceMove isolates mutation from encounter, keeps turn, increments revision, and allows same-turn use', () => {
  const learn = [{ move: 'focus-blast' }, { move: 'psychic' }, { move: 'reflect' }]
  const originalBuildMoves = ['psychic', 'future-sight', 'zen-headbutt', 'reflect']
  const alakazam = makeCombatant({
    uid: 'p1', side: 0, species: 65, level: 50, types: ['psychic'],
    stats: { hp: 130, atk: 50, def: 60, spa: 150, spd: 110, spe: 140 },
    moves: [{ id: 'psychic', energyCost: 10 }, { id: 'future-sight', energyCost: 10 }, { id: 'zen-headbutt', energyCost: 10 }, { id: 'reflect', energyCost: 10 }],
    build: { moves: [...originalBuildMoves], battleLearnset: learn },
  })
  const pikachu = makeCombatant({
    uid: 'p2', side: 0, species: 25, level: 50, types: ['electric'],
    stats: { hp: 120, atk: 80, def: 60, spa: 80, spd: 70, spe: 120 },
    moves: [{ id: 'thunderbolt', energyCost: 10 }],
    build: { moves: ['thunderbolt'], battleLearnset: [{ move: 'thunderbolt' }] },
  })
  const enc = setup([alakazam], { kind: 'pokemon', id: '1002' }, 11)
  enc.sides[1].team[0].types = ['dark', 'ice']
  enc.sides[1].team[0].hp = 300
  const encSnapshot = JSON.stringify(enc)
  const s = createSession(enc, 11)
  const rev0 = s.revision
  assert.equal(s.turn, 0)
  const res = s.replaceMove('p1', 3, 'focus-blast')
  assert.deepEqual(res, { uid: 'p1', slot: 3, from: 'reflect', to: 'focus-blast' })
  assert.equal(s.turn, 0)
  assert.ok(s.revision > rev0)
  assert.deepEqual(enc.sides[0].team[0].build.moves, originalBuildMoves)
  assert.equal(JSON.stringify(enc), encSnapshot)
  assert.deepEqual(s.state.sides[0].team[0].build.moves, originalBuildMoves)

  // Immediate same-turn use
  const r = s.submit(0, [{ uid: 'p1', move: 'stay', use: { move: 'focus-blast', target: s.state.sides[1].active[0] } }], commandsForSide(s.state, 1))
  assert.equal(r.stale, false)
  assert.ok(r.events.some((e) => e.t === 'move' && e.uid === 'p1' && e.move === 'focus-blast'))

  // Fresh session starts from saved moves
  const s2 = createSession(enc, 11)
  assert.deepEqual(s2.state.sides[0].team[0].moves.map((m) => m.id), originalBuildMoves)
})

test('session replaceMove rejects side-1, inactive, replace-phase, over-state, and switch-back reuse atomically', () => {
  const learn = [{ move: 'focus-blast' }, { move: 'psychic' }]
  const p1 = makeCombatant({
    uid: 'p1', side: 0, species: 65, level: 50, types: ['psychic'],
    stats: { hp: 130, atk: 50, def: 60, spa: 150, spd: 110, spe: 140 },
    moves: [{ id: 'psychic', energyCost: 10 }, { id: 'reflect', energyCost: 10 }],
    build: { moves: ['psychic', 'reflect'], battleLearnset: learn },
  })
  const p2 = makeCombatant({
    uid: 'p2', side: 0, species: 25, level: 50, types: ['electric'],
    stats: { hp: 120, atk: 80, def: 60, spa: 80, spd: 70, spe: 120 },
    moves: [{ id: 'thunderbolt', energyCost: 10 }],
    build: { moves: ['thunderbolt'], battleLearnset: [{ move: 'thunderbolt' }, { move: 'tackle' }] },
  })
  const enc = setup([p1, p2], { kind: 'pokemon', id: '215' }, 12)
  enc.sides[1].team[0].types = ['dark', 'ice']
  const s = createSession(enc, 12)
  const foeUid = s.state.sides[1].active[0]
  const rev0 = s.revision
  assert.throws(() => s.replaceMove(foeUid, 0, 'tackle'), { code: 'bad_emergency_move' })
  assert.throws(() => s.replaceMove('p2', 0, 'tackle'), { code: 'bad_emergency_move' })
  assert.equal(s.revision, rev0)

  // Use it on p1, switch p1 out then back in, confirm still spent
  s.replaceMove('p1', 1, 'focus-blast')
  const rev1 = s.revision
  s.submit(0, [{ uid: 'p1', move: 'stay', switch: 'p2' }], commandsForSide(s.state, 1))
  s.submit(1, [{ uid: 'p2', move: 'stay', switch: 'p1' }], commandsForSide(s.state, 1))
  assert.throws(() => s.replaceMove('p1', 0, 'focus-blast'), { code: 'bad_emergency_move' })

  // Replace-phase and over-state reject
  s.state.phase = 'replace'
  assert.throws(() => s.replaceMove('p1', 0, 'focus-blast'), { code: 'bad_emergency_move' })
  s.state.phase = 'command'
  s.state.over = { winner: 0, turns: 2 }
  assert.throws(() => s.replaceMove('p1', 0, 'focus-blast'), { code: 'bad_emergency_move' })
  assert.ok(rev1 > rev0)
})

test('aiProtocol and aiClient chooseAuto run off-thread via worker and fall back locally on error/missing worker', async () => {
  const s = createSession(setup(mine(2), { kind: 'gym', id: 'kanto-brock' }), 20)
  const r = handle({ id: 7, type: 'auto', state: s.state, config: { v: 1 }, opts: { maxJoints: 6, maxReplies: 2 } })
  assert.equal(r.id, 7)
  assert.equal(r.type, 'auto')
  assert.ok(Array.isArray(r.result?.commands) && r.result.commands.length === 2)

  // Local client (no worker)
  const localAi = createAiClient()
  const loc = await localAi.chooseAuto(s.state, { v: 1 }, { maxJoints: 6, maxReplies: 2 })
  assert.equal(loc.source, 'local')
  assert.equal(loc.commands.length, 2)

  // Worker client + error fallback
  let disposed = false
  let failNext = false
  const fakeWorker = {
    onmessage: null,
    onerror: null,
    postMessage(msg) {
      if (failNext) queueMicrotask(() => this.onerror?.(new Error('boom')))
      else queueMicrotask(() => this.onmessage?.({ data: handle(msg) }))
    },
    terminate() { disposed = true },
  }
  const workerAi = createAiClient({ worker: fakeWorker, deadlineMs: 500 })
  const wRes = await workerAi.chooseAuto(s.state, { v: 1 }, { maxJoints: 6, maxReplies: 2 })
  assert.equal(wRes.source, 'worker')
  assert.deepEqual(wRes.commands, loc.commands)
  failNext = true
  const fbRes = await workerAi.chooseAuto(s.state, { v: 1 }, { maxJoints: 6, maxReplies: 2 })
  assert.equal(fbRes.source, 'fallback')
  assert.equal(fbRes.commands.length, 2)

  // Disposing mid-flight returns null without running synchronous fallback
  let pendingTrigger = null
  const slowWorker = {
    onmessage: null,
    onerror: null,
    postMessage() { pendingTrigger = () => {} },
    terminate() {},
  }
  const slowAi = createAiClient({ worker: slowWorker, deadlineMs: 500 })
  const pendingP = slowAi.chooseAuto(s.state, { v: 1 }, { maxJoints: 6, maxReplies: 2 })
  assert.ok(pendingTrigger !== null)
  slowAi.dispose()
  assert.equal(await slowAi.chooseAuto(s.state, { v: 1 }, { maxJoints: 6, maxReplies: 2 }), null)
  workerAi.dispose()
  assert.equal(disposed, true)
})

test('side-1 emergency swap applies before AI chooses commands and side-1 lastSwitched prevents switch ping-pong', () => {
  const darkFoe = makeCombatant({
    uid: 'p1', side: 0, species: 1002, level: 50, types: ['dark', 'ice'],
    stats: { hp: 260, atk: 120, def: 90, spa: 90, spd: 90, spe: 130 },
    moves: [{ id: 'crunch', energyCost: 10 }],
  })
  const immuneAlakazam = makeCombatant({
    uid: 'n1', side: 1, species: 65, level: 50, types: ['psychic'],
    stats: { hp: 200, atk: 50, def: 70, spa: 150, spd: 100, spe: 120 },
    moves: [{ id: 'psychic', energyCost: 10 }, { id: 'reflect', energyCost: 10 }],
  })
  const reserve = makeCombatant({
    uid: 'n2', side: 1, species: 68, level: 50, types: ['fighting'],
    stats: { hp: 300, atk: 140, def: 100, spa: 60, spd: 90, spe: 80 },
    moves: [{ id: 'close-combat', energyCost: 10 }],
  })
  const enc = { mode: '1v1', sides: [{ name: 'Bạn', team: [darkFoe] }, { name: 'Địch', team: [immuneAlakazam, reserve] }], arena: 'grass', field: {}, ai: 'npc' }
  const s = createSession(enc, 21)
  // Before AI picks commands, side 1's emergency move swap must already be reflected in state.moves!
  assert.ok(s.state.sides[1].team[0].moves.some((m) => m.id !== 'psychic' && m.id !== 'reflect'), 'side 1 swapped out immune moves before command phase')
  const h = handle({ id: 9, type: 'choose', state: s.state, side: 1, opts: { tactical: true, lastSwitched: s.enemyLastSwitched(), maxJoints: 6, maxReplies: 2 } })
  assert.doesNotThrow(() => s.submit(0, [{ uid: 'p1', move: 'stay', use: { move: 'crunch', target: 'n1' } }], h.commands))
  // Switching updates enemyLastSwitched for that slot
  const s2 = createSession(enc, 22)
  s2.submit(0, [{ uid: 'p1', move: 'stay', use: { move: 'crunch', target: 'n1' } }], [{ uid: 'n1', move: 'stay', switch: 'n2' }])
  assert.equal(s2.enemyLastSwitched()[0], 1)
})


test('Auto searches go to their own worker, so they do not queue behind the opponent search and win-rate', async () => {
  const seen = { main: [], auto: [] }
  const make = (name) => ({ terminate() { seen[name].push('end') }, onmessage: null, onerror: null, postMessage(m) { seen[name].push(m.type); queueMicrotask(() => this.onmessage({ data: handle(m) })) } })
  const s = createSession(setup(mine(1)), 11)
  const ai = createAiClient({ worker: make('main'), autoWorker: make('auto'), deadlineMs: 2000 })
  const state = () => JSON.parse(JSON.stringify(s.state))
  await ai.choose(state(), 1, { evals: 20 })
  await ai.winrate(state(), { games: 5 })
  const auto = await ai.chooseAuto(state(), {}, {})
  assert.equal(auto.source, 'worker')
  assert.deepEqual(seen.main.filter((t) => t !== 'end'), ['choose', 'winrate'])
  assert.deepEqual(seen.auto.filter((t) => t !== 'end'), ['auto'])
  ai.dispose()
  assert.deepEqual([seen.main.at(-1), seen.auto.at(-1)], ['end', 'end'])
})
test('a crash in one worker only fails its own requests', async () => {
  const main = { terminate() {}, onmessage: null, onerror: null, postMessage() {} }
  const auto = { terminate() {}, onmessage: null, onerror: null, postMessage() { queueMicrotask(() => this.onerror?.(new Error('boom'))) } }
  const s = createSession(setup(mine(1)), 12)
  const ai = createAiClient({ worker: main, autoWorker: auto, deadlineMs: 60 })
  const [a, w] = await Promise.all([ai.chooseAuto(JSON.parse(JSON.stringify(s.state)), {}, {}), ai.winrate(s.state, { games: 5 })])
  assert.equal(a.source, 'fallback') // its worker died: answered locally
  assert.equal(w, null) // the other worker never answered: the deadline, not the crash, ended it
})
