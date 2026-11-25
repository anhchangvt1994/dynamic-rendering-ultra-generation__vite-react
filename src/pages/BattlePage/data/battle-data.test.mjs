import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES, SPECIES } from './battle-data.mjs'
import { TYPE_CHART, TYPES } from './typechart.mjs'

test('moves: every move a Pokémon can carry, including those Gen 9 dropped', () => {
  const n = Object.keys(MOVES).length
  assert.ok(n >= 790 && n <= 830, `moves ${n}`)
  for (const id of ['miracle-eye', 'pursuit', 'return', 'snatch', 'cut', 'psywave']) assert.ok(MOVES[id], id)
  for (const id of Object.keys(MOVES)) assert.match(id, /^[a-z0-9-]+$/)
})
test('moves carry the engine fields', () => {
  const f = MOVES.flamethrower
  assert.equal(f.type, 'fire')
  assert.equal(f.cls, 'special')
  assert.equal(f.power, 90)
  assert.equal(f.acc, 100)
  assert.equal(f.spatial, 'line')
  assert.ok(f.secondary.some((s) => s.chance === 10 && s.status === 'brn'))
  assert.equal(MOVES['extreme-speed'].priority, 2)
  assert.equal(MOVES.earthquake.spatial, 'area')
  assert.equal(MOVES['aerial-ace'].spatial, 'homing')
  assert.equal(MOVES.tackle.spatial, 'melee')
  assert.equal(MOVES['swords-dance'].spatial, 'none')
  assert.deepEqual(MOVES['swords-dance'].effect.boosts, { atk: 2 })
  assert.deepEqual(MOVES['double-edge'].recoil, [33, 100])
  assert.deepEqual(MOVES['bullet-seed'].multihit, [2, 5])
  assert.deepEqual(MOVES['giga-drain'].drain, [1, 2])
  assert.equal(MOVES['seismic-toss'].fixed, 'level')
  assert.equal(MOVES.fissure.ohko, true)
  assert.equal(MOVES['rain-dance'].effect.weather, 'raindance')
  assert.equal(MOVES.protect.priority, 4)
  assert.equal(MOVES.slash.crit, 2)
})
test('spatial classes roughly match the research counts', () => {
  const c = {}
  for (const m of Object.values(MOVES)) c[m.spatial] = (c[m.spatial] ?? 0) + 1
  assert.ok(c.area >= 40 && c.area <= 80, `area ${c.area}`)
  assert.ok(c.homing >= 90 && c.homing <= 140, `homing ${c.homing}`)
  assert.ok(c.melee >= 150 && c.melee <= 280, `melee ${c.melee}`)
  assert.ok(c.line + c.long >= 80 && c.line + c.long <= 140, `line ${c.line + c.long}`)
})
test('type chart', () => {
  assert.equal(TYPES.length, 18)
  assert.equal(TYPE_CHART.electric.ground, 0)
  assert.equal(TYPE_CHART.fire.grass, 2)
  assert.equal(TYPE_CHART.water.dragon, 0.5)
  assert.equal(TYPE_CHART.fairy.dragon, 2)
  assert.equal(TYPE_CHART.dragon.fairy, 0)
  assert.equal(TYPE_CHART.normal.ghost, 0)
  assert.equal(TYPE_CHART.ghost.normal, 0)
  assert.equal(TYPE_CHART.steel.fairy, 2)
})
test('species', () => {
  assert.equal(Object.keys(SPECIES).length, 1025)
  assert.deepEqual(SPECIES[6].types, ['fire', 'flying'])
  assert.equal(SPECIES[150].legendary, true)
  assert.equal(SPECIES[151].legendary, true)
  assert.equal(SPECIES[793].legendary, true, 'ultra beast')
  assert.equal(SPECIES[25].legendary, false)
  assert.ok(SPECIES[6].weight > 0)
  assert.equal(SPECIES[122].sd, 'mrmime')
  assert.equal(SPECIES[250].sd, 'hooh')
  assert.equal(SPECIES[474].sd, 'porygonz')
  assert.equal(SPECIES[1005].sd, 'roaringmoon')
  assert.deepEqual(SPECIES[25].base, [35, 55, 40, 50, 50, 90])
  assert.deepEqual(SPECIES[25].abilities, ['static'])
  assert.ok(SPECIES[1].abilities.includes('overgrow'))
})
