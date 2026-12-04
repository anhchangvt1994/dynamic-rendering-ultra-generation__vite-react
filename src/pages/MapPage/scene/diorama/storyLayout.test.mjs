import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import { layoutKanto } from './kantoLayout.mjs'
import { storyLayout, pathTiles } from './storyLayout.mjs'
import { walkable } from './kantoTerrain.mjs'
const L = layoutKanto(layoutRegion(REGIONS[0]))
test('terrain tiles are unique across overlapping paths and fit their sampled ground', () => {
  const p={width:2.5,points:[{x:0,z:0},{x:2,z:0}]}
  const a=pathTiles([p,p])
  assert.equal(a.length,2)
  assert.equal(new Set(a.map(t=>`${t.x}:${t.z}`)).size,a.length)
  for(const t of a) assert.equal(t.corners.length,4)
})
test('story scenes are deterministic, distinct and grounded, keeping town centers clear', () => {
  const a = storyLayout(L)
  assert.deepEqual(a, storyLayout(L))
  assert.deepEqual(a.scenes.map(s => s.kind).sort(), ['camp', 'garden', 'harbor', 'market'])
  for (const s of a.scenes) {
    assert.ok(walkable(s.x, s.z), s.kind)
    assert.ok(L.towns.every(t => Math.hypot(t.x-s.x,t.z-s.z) >= 15), s.kind)
    assert.ok(L.houses.every(h => Math.hypot(h.x-s.x,h.z-s.z) >= 15), s.kind)
  }
})
test('trails avoid houses and scene interiors and report every missing connection', () => {
  const a = storyLayout(L)
  assert.deepEqual(a.unconnected, [], 'all requested connections must exist')
  for (const p of a.paths) for (const q of p.points) {
    assert.ok(L.houses.every(h => Math.hypot(h.x-q.x,h.z-q.z) >= 5*h.s), 'path crosses house')
    assert.ok(a.scenes.every(s => Math.hypot(s.x-q.x,s.z-q.z) >= 11), 'path crosses scene props')
  }
  assert.ok(a.transitions.some(t => t.kind === 'bridge'))
  assert.ok(a.transitions.some(t => t.kind === 'stairs'))
})

test('every house has a front-door path and routed trails never cross water', () => {
  const a = storyLayout(L)
  assert.equal(a.paths.filter(p => p.kind === 'door').length, L.houses.length)
  assert.ok(a.paths.some(p => p.kind === 'trail'))
  for (const p of a.paths) {
    assert.ok(p.points.length >= 2)
    for (const q of p.points) assert.ok(walkable(q.x,q.z), `${p.kind} ${q.x},${q.z}`)
  }
})
