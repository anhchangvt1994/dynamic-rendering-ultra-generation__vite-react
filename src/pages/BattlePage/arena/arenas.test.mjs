import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../MapPage/data/regions.mjs'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { layoutRegion } from '../../MapPage/layout.mjs'
import { TYPES } from '../fx/moveFx.mjs'
import { EFFECTS } from '../fx/registry.mjs'
import { defaultFieldForArena } from '../engine/field.mjs'
import { ARENAS, ARENA_IDS, arenaForGym, arenaForType, arenaForZone, fieldFor } from './arenas.mjs'
import { terrainTint, weatherEffects } from './weatherFx.mjs'

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
const HEX = /^#[0-9a-f]{6}$/i

test('eight arenas, each with tile colours, a sky and props', () => {
  assert.deepEqual([...ARENA_IDS].sort(), ['cave', 'city', 'desert', 'grass', 'gym', 'snow', 'volcano', 'water'])
  for (const id of ARENA_IDS) {
    const a = ARENAS[id]
    assert.ok(a.name.length > 2)
    assert.equal(a.tile.length, 3)
    assert.ok(a.tile.every((c) => HEX.test(c)), id)
    assert.ok(a.foeTile.every((c) => HEX.test(c)), id)
    assert.equal(a.sky.length, 2)
    assert.ok(a.sky.every((c) => HEX.test(c)))
    assert.ok(a.props.length >= 3, id)
    assert.ok(a.ambient === null || a.ambient in EFFECTS, id)
  }
})
test('dark ink text stays readable on every sky', () => {
  for (const id of ARENA_IDS) for (const sky of ARENAS[id].sky) assert.ok(contrast('#3b2a52', sky) >= 4.5, `${id} ${sky}: ${contrast('#3b2a52', sky).toFixed(1)}`)
})
test('every zone kind the map can produce has an arena, mountains depend on the region', () => {
  const kinds = new Set()
  for (const r of REGIONS) for (const z of layoutRegion(r).zones) kinds.add(z.kind)
  kinds.add('town')
  for (const k of kinds) for (const r of REGIONS) assert.ok(ARENA_IDS.includes(arenaForZone(k, r.id)), `${k}/${r.id}`)
  assert.equal(arenaForZone('mountain', 'hoenn'), 'volcano')
  assert.equal(arenaForZone('mountain', 'sinnoh'), 'snow')
  assert.equal(arenaForZone('lake', 'kanto'), 'water')
  assert.equal(arenaForZone('town', 'kanto'), 'city')
})
test('gyms and types pick a fitting arena', () => {
  for (const t of TYPES) assert.ok(ARENA_IDS.includes(arenaForType(t)), t)
  assert.equal(arenaForType('water'), 'water')
  assert.equal(arenaForType('fire'), 'volcano')
  assert.equal(arenaForType('ice'), 'snow')
  for (const g of GYMS) assert.ok(ARENA_IDS.includes(arenaForGym(g)), g.id)
  assert.equal(arenaForGym(GYMS.find((g) => g.kind === 'champion')), 'gym')
})
test('an arena starts with the field the engine expects', () => {
  for (const id of ARENA_IDS) assert.deepEqual(fieldFor(id), defaultFieldForArena(id))
  assert.deepEqual(fieldFor('volcano'), { weather: 'sun' })
  assert.deepEqual(fieldFor('grass'), {})
})
test('weather and terrain visuals use effects we ship', () => {
  for (const w of ['sun', 'rain', 'sand', 'snow']) {
    const list = weatherEffects(w)
    assert.ok(list.length >= 1, w)
    for (const e of list) assert.ok(e.id in EFFECTS, `${w}: ${e.id}`)
  }
  assert.deepEqual(weatherEffects(null), [])
  for (const t of ['electric', 'grassy', 'misty', 'psychic']) assert.match(terrainTint(t), HEX)
  assert.equal(terrainTint(null), null)
})

test('every arena has a surface style the screen can draw, and the four main ones are distinct', () => {
  const SURFACES = new Set(['water', 'lava', 'rock', 'grass', 'sand', 'snow', 'stone', 'floor'])
  for (const id of ARENA_IDS) assert.ok(SURFACES.has(ARENAS[id].surface), id)
  assert.equal(ARENAS.water.surface, 'water')
  assert.equal(ARENAS.volcano.surface, 'lava')
  assert.equal(ARENAS.cave.surface, 'rock')
  assert.equal(ARENAS.grass.surface, 'grass')
})
