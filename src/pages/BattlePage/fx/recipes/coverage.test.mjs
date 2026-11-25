import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../../data/battle-data.mjs'
import { MAX_PARTICLES } from '../gpu/common.mjs'
import { MATERIALS } from '../materials.mjs'
import { ARCHETYPES, archetypeRecipe } from './archetypes.mjs'
import { recipeFor } from './index.mjs'

test('every archetype renders with every material inside the particle and draw-call budgets', () => {
  for (const arch of ARCHETYPES) {
    for (const [type, mat] of Object.entries(MATERIALS)) {
      const r = archetypeRecipe(arch, mat, { id: `${arch}-${type}`, type, cls: arch.match(/power-up|dance|shield|heal|terrain|weather/) ? 'status' : 'special', spatial: 'line', power: 80, effect: {} })
      assert.ok(r.tracks.length >= 2, `${arch}/${type}`)
      const particles = r.tracks.filter((t) => t.primitive === 'particles').reduce((n, t) => n + (t.params.count ?? 0), 0)
      assert.ok(particles <= MAX_PARTICLES / 8, `${arch}/${type}: ${particles} particles`)
      assert.ok(r.tracks.filter((t) => t.primitive === 'vfx').length <= 6, `${arch}/${type}: too many set-pieces`)
      assert.ok(r.tracks.every((t) => ['cast', 'travel', 'impact', 'after'].includes(t.phase)), `${arch}/${type}`)
    }
  }
})

test('a status move picks the archetype of the effect it really has', () => {
  const pick = (id) => recipeFor(id).archetype
  assert.equal(pick('rain-dance'), 'weather')
  assert.equal(pick('grassy-terrain'), 'terrain')
  assert.equal(pick('recover'), 'heal')
  assert.equal(pick('protect'), 'shield')
  assert.equal(pick('swords-dance'), 'dance')
  assert.equal(pick('calm-mind'), 'power-up')
  for (const id of ['rain-dance', 'grassy-terrain', 'recover', 'protect', 'calm-mind']) {
    assert.ok(MOVES[id], id)
    assert.equal(recipeFor(id).tier === 'S' || recipeFor(id).tier === 'B', true, id)
  }
})

test('two different types never share the same material set', () => {
  const sig = (m) => [m.color, m.accent, m.particle, m.trail].join('|')
  const seen = new Map()
  for (const [type, m] of Object.entries(MATERIALS)) {
    assert.ok(!seen.has(sig(m)), `${type} duplicates ${seen.get(sig(m))}`)
    seen.set(sig(m), type)
    assert.ok(!new Set([...seen.values()]).has(undefined))
  }
  assert.equal(seen.size, 18)
})
