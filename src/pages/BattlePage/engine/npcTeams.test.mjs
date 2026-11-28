import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES, SPECIES } from '../data/battle-data.mjs'
import { GYM_TEAMS, teamForGym } from '../data/gymTeams.mjs'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { generateNpcTeam, speciesPool } from './npcTeams.mjs'

const POOL = speciesPool({ types: ['water', 'bug'], level: 30 })

test('the species pool matches types and level, never legendaries', () => {
  assert.ok(POOL.length >= 10)
  for (const id of POOL) {
    assert.ok(SPECIES[id].types.some((t) => ['water', 'bug'].includes(t)))
    assert.equal(SPECIES[id].legendary, false)
  }
})
test('preferred player species lead NPC pools so repeat opponents can be counter-picked', () => {
  const prefer = [25, 1, 2]
  const pool = speciesPool({ types: [], level: 40, prefer })
  assert.deepEqual(pool.slice(0, 3), prefer)
  assert.ok(pool.length > prefer.length)
  const deduped = speciesPool({ types: [], level: 40, prefer: [25, 25, 1, 25] })
  assert.equal(deduped.filter((id) => id === 25).length, 1, 'overlapping prefer entries are deduplicated')
})

test('an NPC team is fixed by its seed', () => {
  const make = () => generateNpcTeam({ seed: 7, species: POOL, playerLevel: 30, count: 4, side: 1, prefix: 'n' })
  assert.deepEqual(make(), make())
  assert.notDeepEqual(make(), generateNpcTeam({ seed: 8, species: POOL, playerLevel: 30, count: 4, side: 1, prefix: 'n' }))
})
test('levels stay within ±3 of the player and 5..100; species are distinct', () => {
  for (const level of [5, 30, 99]) {
    const team = generateNpcTeam({ seed: level, species: POOL, playerLevel: level, count: 6, side: 1, prefix: 'n' })
    assert.equal(team.length, 6)
    assert.equal(new Set(team.map((c) => c.species)).size, 6)
    for (const c of team) assert.ok(c.level >= Math.max(5, level - 3) && c.level <= Math.min(100, level + 3), `level ${c.level} vs ${level}`)
  }
})
test('every move is real and supported, and each Pokémon can hurt', () => {
  for (let seed = 1; seed <= 40; seed++) {
    for (const c of generateNpcTeam({ seed, species: POOL, playerLevel: 40, count: 3, side: 1, prefix: 'n' })) {
      assert.ok(c.moves.length >= 1 && c.moves.length <= 4)
      for (const m of c.moves) {
        assert.ok(MOVES[m.id] && !MOVES[m.id].unsupported, m.id)
      }
      assert.ok(c.moves.some((m) => MOVES[m.id].cls !== 'status' && MOVES[m.id].power > 0))
      assert.ok(c.stats.hp > 0 && c.hp === c.stats.hp)
      assert.ok(c.ability === null || typeof c.ability === 'string')
    }
  }
})
test('a Pokémon prefers moves of its own types', () => {
  const [c] = generateNpcTeam({ seed: 3, species: [6], playerLevel: 50, count: 1, side: 1, prefix: 'n' })
  assert.ok(c.moves.filter((m) => c.types.includes(MOVES[m.id].type)).length >= 2)
})
test('canon gym rosters are valid and cover Kanto', () => {
  const kanto = GYMS.filter((g) => g.region === 'kanto' && g.kind === 'gym')
  assert.equal(kanto.length, 8)
  for (const g of kanto) {
    const roster = GYM_TEAMS[g.id]
    assert.ok(roster, g.id)
    for (const m of roster.species) {
      assert.ok(SPECIES[m.id], `${g.id} species ${m.id}`)
      assert.ok(m.moves.length >= 1 && m.moves.length <= 4)
      for (const mv of m.moves) assert.ok(MOVES[mv] && !MOVES[mv].unsupported, `${g.id}: ${mv}`)
    }
  }
})
test('teamForGym keeps canon final forms, and themes the rest by type', () => {
  const surge = teamForGym(GYMS.find((g) => g.id === 'kanto-lt-surge'), { playerLevel: 10, seed: 1, side: 1 })
  assert.ok(surge.some((c) => c.species === 26))
  const other = teamForGym(GYMS.find((g) => g.id === 'johto-falkner'), { playerLevel: 20, seed: 1, side: 1 })
  assert.equal(other.length, 4)
  assert.ok(other.filter((c) => c.types.includes('flying')).length >= 2)
})
