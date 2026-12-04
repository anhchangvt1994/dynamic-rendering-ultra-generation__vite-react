import test from 'node:test'
import assert from 'node:assert/strict'
import { OCEAN_D, seabedY, reefSites, waterTone } from './reef.mjs'

const S = reefSites()
const n = (k) => S.filter((s) => s.kind === k).length
test('the sea is one block: deep seabed at the wall, shelving up under the island', () => {
  assert.ok(OCEAN_D >= 28)
  assert.equal(seabedY(1), -OCEAN_D + 0.4)
  assert.equal(seabedY(0.95), -OCEAN_D + 0.4)
  assert.ok(seabedY(0.9) > seabedY(0.95) && seabedY(0.87) > seabedY(0.9))
  assert.ok(seabedY(0.86) >= -3.6 && seabedY(0.86) < -3.3, 'meets the island edge below the terrain floor')
})
test('reef: every creature kind, grouped in a few clusters around the wall, small total', () => {
  assert.ok(n('fish') >= 5 && n('turtle') === 1 && n('crab') >= 2 && n('shrimp') >= 2 && n('coral') >= 5 && n('seaweed') >= 6 && n('starfish') >= 2 && n('jelly') >= 3)
  assert.ok(S.length <= 40, `crowded: ${S.length}`)
  assert.deepEqual(reefSites(), S)
})
test('every site is near the wall; swimmers float, the rest rest on the floor', () => {
  for (const s of S) {
    assert.ok(s.rf >= 0.95 && s.rf <= 0.97, `${s.kind} rf ${s.rf}`)
    const floor = seabedY(s.rf)
    if (['fish', 'turtle', 'jelly'].includes(s.kind)) assert.ok(s.y > floor + 4 && s.y < -4, `${s.kind} swims`)
    else assert.ok(Math.abs(s.y - floor) < 1.2, `${s.kind} rests`)
  }
})
test('the angular spread covers the front of the island, not one pocket', () => {
  const angs = S.map((s) => s.a)
  assert.ok(Math.max(...angs) - Math.min(...angs) > 2.2)
})
test('water tone is one gradient: surface, wall and floor share it', () => {
  const top = waterTone(0), bot = waterTone(1)
  assert.match(top, /^#[0-9a-f]{6}$/i)
  assert.notEqual(top, bot)
  assert.equal(waterTone(0), waterTone(-3))
  assert.equal(waterTone(1), waterTone(5))
})

test('seabed never shares a plane with the block cap (that coplanar pair flickered)', () => {
  assert.ok(seabedY(1) > -OCEAN_D + 0.2)
  assert.ok(seabedY(0.86) < -3.3, 'island closing floor sits below the terrain floor (-3.2)')
})
