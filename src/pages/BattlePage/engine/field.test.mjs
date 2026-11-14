import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { createBattle, findCombatant, makeCombatant } from './state.mjs'
import { applyFieldEffect, applyHazards, blocksPriority, defaultFieldForArena, defenseMod, isGrounded, screenMod, setTerrain, setWeather, statusImmune, terrainPowerMod, terrainTargetMod, weatherDamageMod } from './field.mjs'
import { endOfTurn } from './residual.mjs'
import { useMove } from './move.mjs'
import { energyCost } from './constants.mjs'

const mv = (id) => ({ id, energyCost: energyCost(MOVES[id].pp) })
const duel = (a = {}, b = {}) =>
  createBattle({
    seed: 1,
    mode: '1v1',
    sides: [
      { name: 'A', team: [makeCombatant({ uid: 'a', side: 0, species: 1, types: ['normal'], stats: { hp: 160, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }, moves: ['rain-dance', 'sunny-day', 'sandstorm', 'tailwind', 'trick-room', 'stealth-rock', 'electric-terrain', 'reflect', 'tackle'].map(mv), ...a })] },
      { name: 'B', team: [makeCombatant({ uid: 'b', side: 1, species: 1, types: ['normal'], stats: { hp: 160, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }, ...b })] },
    ],
    terrain: 'grass',
  })
const A = (s) => findCombatant(s, 'a')
const B = (s) => findCombatant(s, 'b')
const use = (s, id, uid = 'a') => { const ev = []; useMove(s, findCombatant(s, uid), id, uid === 'a' ? 'b' : 'a', ev); return ev }
const turns = (s, n) => { const ev = []; for (let i = 0; i < n; i++) endOfTurn(s, ev); return ev }

test('sun and rain scale Fire and Water', () => {
  const s = duel()
  setWeather(s, 'sun', 5, [])
  assert.equal(weatherDamageMod(s, 'fire'), 6144)
  assert.equal(weatherDamageMod(s, 'water'), 2048)
  assert.equal(weatherDamageMod(s, 'grass'), 4096)
  setWeather(s, 'rain', 5, [])
  assert.equal(weatherDamageMod(s, 'water'), 6144)
  assert.equal(weatherDamageMod(s, 'fire'), 2048)
})
test('weather moves set weather for five turns, eight with the matching rock, and it ends', () => {
  const s = duel()
  const ev = use(s, 'rain-dance')
  assert.equal(s.field.weather, 'rain')
  assert.equal(s.field.weatherTurns, 5)
  turns(s, 4)
  assert.equal(s.field.weather, 'rain')
  turns(s, 1)
  assert.equal(s.field.weather, null)
  const t = duel({ item: 'damprock' })
  use(t, 'rain-dance')
  assert.equal(t.field.weatherTurns, 8)
  assert.ok(ev.some((e) => e.t === 'weather'))
})
test('sandstorm chips 1/16 except Rock, Ground and Steel; snow does not chip', () => {
  const s = duel({}, { types: ['rock'] })
  setWeather(s, 'sand', 5, [])
  turns(s, 1)
  assert.equal(A(s).hp, 160 - 10)
  assert.equal(B(s).hp, 160)
  const t = duel()
  setWeather(t, 'snow', 5, [])
  turns(t, 1)
  assert.equal(A(t).hp, 160)
})
test('snow raises Ice Defense and sand raises Rock Sp.Def by half', () => {
  const s = duel({}, { types: ['ice'] })
  setWeather(s, 'snow', 5, [])
  assert.equal(defenseMod(s, B(s), 'physical'), 6144)
  assert.equal(defenseMod(s, B(s), 'special'), 4096)
  const t = duel({}, { types: ['rock'] })
  setWeather(t, 'sand', 5, [])
  assert.equal(defenseMod(t, B(t), 'special'), 6144)
})
test('Electric Terrain: +30% Electric from grounded users, no sleep', () => {
  const s = duel({ types: ['electric'] })
  setTerrain(s, 'electric', 5, [])
  assert.equal(terrainPowerMod(s, A(s), 'electric'), 5325)
  assert.equal(terrainPowerMod(s, A(s), 'fire'), 4096)
  assert.equal(statusImmune(s, B(s), 'slp'), true)
  assert.equal(statusImmune(s, B(s), 'par'), false)
  const f = duel({ types: ['flying', 'electric'] })
  setTerrain(f, 'electric', 5, [])
  assert.equal(terrainPowerMod(f, A(f), 'electric'), 4096, 'not grounded')
})
test('Grassy Terrain heals grounded Pokémon 1/16 and halves Earthquake', () => {
  const s = duel({ hp: 100 }, { hp: 100 })
  setTerrain(s, 'grassy', 5, [])
  turns(s, 1)
  assert.equal(A(s).hp, 110)
  assert.equal(terrainTargetMod(s, B(s), MOVES.earthquake), 2048)
  assert.equal(terrainTargetMod(s, B(s), MOVES.tackle), 4096)
})
test('Misty Terrain blocks status and halves Dragon moves; Psychic Terrain blocks priority', () => {
  const s = duel()
  setTerrain(s, 'misty', 5, [])
  assert.equal(statusImmune(s, B(s), 'brn'), true)
  assert.equal(terrainTargetMod(s, B(s), { type: 'dragon', id: 'x' }), 2048)
  const p = duel()
  setTerrain(p, 'psychic', 5, [])
  assert.equal(blocksPriority(p, A(p), B(p), { priority: 1 }), true)
  assert.equal(blocksPriority(p, A(p), B(p), { priority: 0 }), false)
})
test('terrains expire after five turns, eight with Terrain Extender', () => {
  const s = duel()
  setTerrain(s, 'grassy', 5, [])
  turns(s, 5)
  assert.equal(s.field.terrain, null)
  const t = duel({ item: 'terrainextender' })
  use(t, 'electric-terrain')
  assert.equal(t.field.terrainTurns, 8)
})
test('grounded: Flying and Levitate float, Air Balloon floats until popped', () => {
  const s = duel({ types: ['flying'] }, { ability: 'levitate' })
  assert.equal(isGrounded(s, A(s)), false)
  assert.equal(isGrounded(s, B(s)), false)
  const t = duel({ item: 'airballoon' })
  assert.equal(isGrounded(t, A(t)), false)
  A(t).itemUsed = true
  assert.equal(isGrounded(t, A(t)), true)
})
test('Trick Room toggles; Tailwind lasts four turns on its own side', () => {
  const s = duel()
  use(s, 'trick-room')
  assert.equal(s.field.trickRoom, 5)
  use(s, 'trick-room')
  assert.equal(s.field.trickRoom, 0)
  use(s, 'tailwind')
  assert.deepEqual(s.field.tailwind, [4, 0])
  turns(s, 4)
  assert.deepEqual(s.field.tailwind, [0, 0])
})
test('Reflect halves physical damage (not on crits), Light Clay stretches it', () => {
  const s = duel()
  use(s, 'reflect')
  assert.equal(s.field.screens[0].reflect, 5)
  assert.equal(screenMod(s, 0, 'physical', false), 2048)
  assert.equal(screenMod(s, 0, 'physical', true), 4096)
  assert.equal(screenMod(s, 0, 'special', false), 4096)
  const t = duel({ item: 'lightclay' })
  use(t, 'reflect')
  assert.equal(t.field.screens[0].reflect, 8)
})
test('entry hazards: Stealth Rock by type matchup, Heavy-Duty Boots ignore them', () => {
  const s = duel()
  use(s, 'stealth-rock')
  assert.equal(s.field.hazards[1].stealthrock, 1)
  const fire = B(s)
  fire.types = ['fire']
  const ev = []
  applyHazards(s, fire, ev)
  assert.equal(fire.hp, 160 - 40) // 160 × 2 / 8
  const boots = duel()
  boots.field.hazards[1].stealthrock = 1
  B(boots).item = 'heavydutyboots'
  applyHazards(boots, B(boots), [])
  assert.equal(B(boots).hp, 160)
})
test('arena defaults', () => {
  assert.deepEqual(defaultFieldForArena('volcano'), { weather: 'sun' })
  assert.deepEqual(defaultFieldForArena('snow'), { weather: 'snow' })
  assert.deepEqual(defaultFieldForArena('grass'), {})
})
