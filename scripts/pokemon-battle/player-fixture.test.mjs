import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePlayerSeed, loadPlayerSeed, attachPlayerLearnsets } from './player-fixture.mjs'
import { buildRealTeam } from './random-team.mjs'
import { planEmergencyAuto } from '../../src/pages/BattlePage/session/emergencyAuto.mjs'
import { playSessionEncounter } from '../../src/pages/BattlePage/advisor/sessionSimulate.mjs'
import { MOVES } from '../../src/pages/BattlePage/data/battle-data.mjs'

const sql = `insert into public.pokemon_learnset (species, move, method, level) values
(25, 'psychic', 'level-up', 1), (25, 'focus-blast', 'machine', null), (25, 'protect', 'machine', null)
on conflict do nothing;
insert into public.pokemon_machines (item_id, move) values ('tm-fighting', 'focus-blast') on conflict do nothing;`

test('seed fixture applies player TM availability, preserves team and rejects missing species', () => {
  const data = parsePlayerSeed(sql)
  const team = buildRealTeam({ ids: [25], level: 40 })
  team[0].build = { nickname: 'fixture', battleLearnset: [{ move: 'stale' }] }
  const before = structuredClone(team)
  const ready = attachPlayerLearnsets(team, data)
  assert.deepEqual(ready[0].build.battleLearnset.map(r => r.move), ['psychic', 'focus-blast'])
  assert.deepEqual(team, before)
  assert.equal(ready[0].build.nickname, 'fixture')
  ready[0].build.battleLearnset[0].move = 'changed'
  assert.equal(attachPlayerLearnsets(team, data)[0].build.battleLearnset[0].move, 'psychic')
  assert.throws(() => attachPlayerLearnsets(buildRealTeam({ ids: [6], level: 40 }), data), /learnset.*6/i)
})

test('seed fixture refuses missing sections or unparsed tuples instead of silently dropping data', () => {
  assert.throws(() => parsePlayerSeed(''), /seed/i)
  assert.throws(() => parsePlayerSeed(sql.replace("(25, 'psychic', 'level-up', 1)", "(25, 'psychic', 'level-up', broken)")), /seed/i)
})

test('committed seed exposes Bulbasaur tackle but not machine-only acid-spray without a TM', () => {
  const ready = attachPlayerLearnsets(buildRealTeam({ ids: [1], level: 40 }), loadPlayerSeed())
  const moves = ready[0].build.battleLearnset.map(r => r.move)
  assert.ok(moves.includes('tackle'))
  assert.ok(!moves.includes('acid-spray'))
})

test('fixture lets player emergency Auto change and execute a move inside the session simulator', () => {
  const team = buildRealTeam({ ids: [25], level: 40 })
  team[0].moves = [MOVES.psychic]
  const ready = attachPlayerLearnsets(team, parsePlayerSeed(sql))
  let planned, change, executed = false
  const result = playSessionEncounter({
    pick: { kind: 'pokemon', id: 19 }, playerTeam: ready, playerLevel: 40, seed: 11,
    mapContext: { gyms: [], npcs: [], zoneKind: 'grass', regionId: 'kanto' },
    observe(session) {
      session.state.started = true
      const foe = session.state.sides[1].team[0]
      foe.types = ['dark']; foe.hp = foe.maxHp = 5000
      planned = planEmergencyAuto(session.state)
      const replace = session.replaceMove
      session.replaceMove = (...args) => { change = args; return replace(...args) }
      const submit = session.submit
      session.submit = (...args) => {
        const r = submit(...args)
        executed ||= r.events.some(e => e.t === 'move' && e.uid === ready[0].uid && e.move === 'focus-blast')
        return r
      }
    },
  })
  assert.deepEqual(planned, [{ uid: 'p1', slot: 0, moveId: 'focus-blast' }])
  assert.deepEqual(change, ['p1', 0, 'focus-blast'])
  assert.ok(executed)
  assert.ok([0, 1, 'draw', 'timeout'].includes(result.winner))
  assert.equal(ready[0].moves[0].id, 'psychic')
})
