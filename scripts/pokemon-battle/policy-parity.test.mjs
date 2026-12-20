import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'
import { buildEncounter } from '../../src/pages/BattlePage/encounter.mjs'
import { aiLevel, scaleLevel } from '../../src/pages/BattlePage/ai/levels.mjs'
import { decideAutoCommands, decideAutoReplacement } from '../../src/pages/BattlePage/engine/auto.mjs'
import { defaultAutoConfig } from '../../src/pages/BattlePage/auto/schema.mjs'
import { selectOpeningFormation } from '../../src/pages/BattlePage/auto/formation.mjs'
import { planEmergencyAuto } from '../../src/pages/BattlePage/session/emergencyAuto.mjs'
import { createSession } from '../../src/pages/BattlePage/session/session.mjs'
import { handle } from '../../src/pages/BattlePage/session/aiProtocol.mjs'
import { playSessionEncounter } from '../../src/pages/BattlePage/advisor/sessionSimulate.mjs'
import { buildRealTeam, randomSpec } from './random-team.mjs'

/**
 * A reference driver written straight from what the battle screen does (index.tsx, useBattle.aiFor, GameSheet's Auto
 * runner) using only the primitives. It deliberately imports NOTHING from livePolicy.mjs or sessionSimulate.mjs, so
 * agreement with playSessionEncounter means the shared helpers reproduce the screen's sequence, not that a function
 * agrees with itself.
 */
function referenceBattle({ pick, playerTeam, playerLevel, seed, mapContext, prepare = null }) {
  const cfg = defaultAutoConfig()
  const built = buildEncounter({ pick, playerTeam: structuredClone(playerTeam), playerLevel, seed, mapContext })
  if (built.blocked) return { blocked: built.blocked }
  const form0 = selectOpeningFormation(built.sides[0].team, built.sides[1].team, built.mode, cfg, { startCol: 1 })
  const open0 = form0?.activeUids?.length ? { active: form0.activeUids, positions: form0.positions } : null
  const form1 = built.ai !== 'wild'
    ? selectOpeningFormation(built.sides[1].team, built.sides[0].team, built.mode, { rolesByPokemon: built.enemyRoles }, { startCol: 1 })
    : null
  const open1 = form1?.activeUids?.length ? { active: form1.activeUids, positions: form1.positions } : null
  const opening = open0 || open1 ? [open0, open1] : null
  const session = createSession({ ...built, ...(opening ? { opening } : {}), autoConfig: cfg, pick }, seed)
  prepare?.(session)
  const state = session.state
  const events = []
  const lastSwitched = {}
  const level = scaleLevel(aiLevel(built.ai), 1)
  let swaps = 0
  while (state.turn < 150 && !state.over) {
    if (state.phase === 'replace') {
      const picks = decideAutoReplacement(state, session.pending(), cfg)
      events.push(session.submitReplacement(session.turn, picks).events)
      continue
    }
    for (const swap of planEmergencyAuto(state, new Map())) {
      try { session.replaceMove(swap.uid, swap.slot, swap.moveId); swaps++ } catch { /* deferred/invalid */ }
    }
    const turnAtDispatch = session.turn
    const activeIdsAtDispatch = [...state.sides[0].active]
    const mine = decideAutoCommands(structuredClone(state), cfg, { lastSwitched })
    const answer = handle({
      id: turnAtDispatch, type: 'choose', state: structuredClone(state), side: 1,
      opts: { ...level, tactical: true, lastSwitched: session.enemyLastSwitched(), config: { rolesByPokemon: state.tacticalRoles }, seed: seed + turnAtDispatch },
    })
    events.push(session.submit(turnAtDispatch, mine.commands, answer.commands).events)
    for (const cmd of mine.commands) {
      if ('switch' in cmd && cmd.switch) {
        const slot = activeIdsAtDispatch.indexOf(cmd.uid)
        if (slot >= 0) lastSwitched[slot] = turnAtDispatch + 1
      }
    }
  }
  return { events, winner: state.over?.winner ?? 'timeout', swaps, turns: state.turn }
}

function simulatedBattle(input) {
  const events = []
  let swaps = 0
  const out = playSessionEncounter({
    ...input,
    observe: (session) => {
      input.prepare?.(session)
      const submit = session.submit
      const submitReplacement = session.submitReplacement
      const replaceMove = session.replaceMove
      session.submit = (...a) => { const r = submit(...a); events.push(r.events); return r }
      session.submitReplacement = (...a) => { const r = submitReplacement(...a); events.push(r.events); return r }
      session.replaceMove = (...a) => { const r = replaceMove(...a); swaps++; return r }
    },
  })
  return { events, winner: out.winner, swaps, turns: out.turns }
}

const teamInput = (teamSeed, pick, mapContext, seed) => {
  const spec = randomSpec(teamSeed)
  return {
    pick, seed, mapContext,
    playerTeam: buildRealTeam({ ids: spec.ids, level: spec.level, jitter: spec.jit, heldSeed: teamSeed % 2 === 1 ? teamSeed : null }),
    playerLevel: spec.level,
  }
}
const gymCase = (teamSeed, gymId, seed) => {
  const g = GYMS.find((x) => x.id === gymId)
  return teamInput(teamSeed, { kind: 'gym', id: gymId }, { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: g.region }, seed)
}
const npcCase = (teamSeed, cls, seed) => teamInput(teamSeed, { kind: 'npc', id: 'parity-npc' },
  { gyms: GYMS, npcs: [{ id: 'parity-npc', name: 'Parity', cls, regionId: 'kanto' }], zoneKind: 'route', regionId: 'kanto' }, seed)
const wildCase = (teamSeed, id, seed) => teamInput(teamSeed, { kind: 'pokemon', id }, { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: 'kanto' }, seed)

// Controlled acceptance states isolate rare policy branches without searching more random datasets.
const oneGym = gymCase(950001, 'kanto-brock', 12345)
oneGym.playerTeam = oneGym.playerTeam.slice(0, 1)
const emergencyCase = {
  ...gymCase(950001, 'kanto-brock', 12345),
  prepare(session) {
    const s = session.state
    for (const c of s.sides[0].team) {
      c.types = ['psychic']
      c.moves = [{ id: 'psychic', energyCost: 10 }, { id: 'reflect', energyCost: 10 }]
      c.build = { ...c.build, moves: ['psychic', 'reflect'], battleLearnset: [{ move: 'focus-blast' }] }
    }
    for (const c of s.sides[1].team) c.types = ['dark', 'ice']
  },
}
const doubleKoCase = {
  ...gymCase(950002, 'kanto-brock', 12345),
  prepare(session) {
    const s = session.state
    s.started = true
    for (const uid of s.sides[0].active) {
      const c = s.sides[0].team.find((x) => x.uid === uid)
      c.fainted = true
      c.hp = 0
    }
    assert.equal(s.sides[0].active.length, 2)
    s.pending = s.sides[0].active.map((_, slot) => ({ side: 0, slot }))
    s.phase = 'replace'
  },
}
const capCase = {
  ...gymCase(950002, 'kanto-brock', 12345),
  prepare(session) {
    session.state.started = true
    session.state.turn = 149
    for (const side of session.state.sides) for (const c of side.team) c.hp = c.maxHp = 1000000
  },
}

const CASES = [
  ['genuine 1v1 gym', oneGym],
  ['accepted player emergency swap', emergencyCase],
  ['two simultaneous player vacancies with reserves', doubleKoCase],
  ['150 completed command-turn cap', capCase],
  ['gym 1v1/2v2 (brock)', gymCase(950001, 'kanto-brock', 12345)],
  ['gym with default weather (misty, rain)', gymCase(950002, 'kanto-misty', 777)],
  ['gym with default weather (blaine, sun)', gymCase(950003, 'kanto-blaine', 4242)],
  ['elite four (lorelei)', gymCase(950001, 'kanto-lorelei', 99)],
  ['champion', gymCase(950002, 'kanto-blue-champion', 31337)],
  ['gym, held items on the team', gymCase(950005, 'kanto-sabrina', 2024)],
  ['gym, second seed of the same pair', gymCase(950005, 'kanto-sabrina', 2025)],
  ['npc trainer (bug-catcher)', npcCase(950004, 'bug-catcher', 555)],
  ['npc trainer (hiker)', npcCase(950006, 'hiker', 556)],
  ['wild pokemon', wildCase(950001, 19, 8)],
  ['wild legendary (2v1)', wildCase(950002, 144, 9)],
]

let totalReplacements = 0
let totalWeather = 0
let totalSwaps = 0
for (const [name, input] of CASES) {
  test(`parity: ${name}`, () => {
    const ref = referenceBattle(input)
    const sim = simulatedBattle(input)
    assert.ok([0, 1, 'draw', 'timeout'].includes(ref.winner))
    assert.equal(sim.winner, ref.winner)
    assert.equal(JSON.stringify(sim.events), JSON.stringify(ref.events), 'the event streams of the two drivers differ')
    assert.equal(sim.swaps, ref.swaps)
    assert.equal(sim.turns, ref.turns)
    if (input === oneGym) assert.equal(buildEncounter(input).mode, '1v1')
    if (input === emergencyCase) {
      assert.ok(sim.swaps > 0, 'a real session.replaceMove must accept an emergency swap')
      assert.ok(ref.events.flat().some((e) => e.t === 'move' && e.move === 'focus-blast'), 'the replacement move must actually execute')
    }
    if (input === doubleKoCase) assert.equal(ref.events[0].filter((e) => e.t === 'switchIn' && e.side === 0).length, 2)
    if (input === capCase) {
      assert.equal(sim.turns, 150)
      assert.equal(sim.winner, 'timeout')
      assert.equal(ref.events.filter((es) => es.some((e) => e.t === 'turn')).length, 1)
    }
    const played = ref.events.length
    assert.ok(played > 0 && played < 150, 'the battle must actually play turns and finish under the cap')
    const text = JSON.stringify(ref.events)
    totalReplacements += text.split('"t":"needReplacement"').length - 1
    totalWeather += text.split('"t":"weather"').length - 1
    totalSwaps += ref.swaps
  })
}

test('the parity cases really exercise replacements after a faint and the arena weather', () => {
  assert.ok(totalReplacements > 0, 'no Pokemon fainted and needed a replacement in any parity case')
  assert.ok(totalWeather > 0, 'no weather event in any parity case')
})

test('the parity suite actually exercises accepted emergency swaps', () => {
  assert.ok(totalSwaps > 0)
})
