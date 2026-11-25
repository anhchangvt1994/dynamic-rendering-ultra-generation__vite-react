import test from 'node:test'
import assert from 'node:assert/strict'
import { ARENAS } from '../arena/arenas.mjs'
import { DECAL_KINDS, MATERIALS, MOTIONS, PARTICLE_KINDS, TRAIL_KINDS, contrast, materialFor } from './materials.mjs'

const TYPES = ['fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy', 'normal']

test('18 types, every field set, no two types share more than one of particle/trail/decal/motion', () => {
  assert.deepEqual(Object.keys(MATERIALS).sort(), [...TYPES].sort())
  for (const t of TYPES) {
    const m = MATERIALS[t]
    assert.match(m.color, /^#[0-9a-f]{6}$/i, t)
    assert.match(m.accent, /^#[0-9a-f]{6}$/i, t)
    assert.ok(PARTICLE_KINDS.includes(m.particle), `${t}.particle=${m.particle}`)
    assert.ok(TRAIL_KINDS.includes(m.trail), `${t}.trail=${m.trail}`)
    assert.ok(m.decal === null || DECAL_KINDS.includes(m.decal), `${t}.decal=${m.decal}`)
    assert.ok(MOTIONS.includes(m.motion), `${t}.motion=${m.motion}`)
    assert.equal(typeof m.glow, 'number')
  }
  for (let i = 0; i < TYPES.length; i++) {
    for (let j = i + 1; j < TYPES.length; j++) {
      const a = MATERIALS[TYPES[i]]
      const b = MATERIALS[TYPES[j]]
      let shared = 0
      for (const k of ['particle', 'trail', 'decal', 'motion']) if (a[k] != null && a[k] === b[k]) shared++
      assert.ok(shared <= 1, `${TYPES[i]} and ${TYPES[j]} share ${shared} attributes`)
    }
  }
})

test('materialFor keeps ≥ 3:1 contrast against every arena tile background', () => {
  for (const [id, arena] of Object.entries(ARENAS)) {
    const bg = arena.tile[0]
    for (const t of TYPES) {
      const m = materialFor(t, arena)
      const c = contrast(m.color, bg)
      assert.ok(c >= 3, `${t} on ${id} (${bg}): color ${m.color} contrast ${c.toFixed(2)} < 3`)
    }
  }
})
