import test from 'node:test'
import assert from 'node:assert/strict'
import { REGIONS } from '../../data/regions.mjs'
import { LIGHT, PALETTES } from './artBible.mjs'

const HEX = /^#[0-9a-f]{6}$/i
const KEYS = ['sand', 'grassTop', 'grassEdge', 'soil', 'rockLight', 'rockDark', 'trunk', 'water', 'waterDeep', 'foam']

test('every region has a complete biome palette of #rrggbb colours', () => {
  for (const r of REGIONS) {
    const p = PALETTES[r.id]
    assert.ok(p, r.id)
    for (const k of KEYS) assert.match(p[k], HEX, `${r.id}.${k}`)
    assert.equal(p.strata.length, 4)
    assert.equal(p.foliage.length, 3)
    for (const c of [...p.strata, ...p.foliage, p.sky.top, p.sky.mid, p.sky.low]) assert.match(c, HEX, r.id)
  }
})

test('light rig is warm key plus cool fill with a normalised sun direction', () => {
  const [x, y, z] = LIGHT.sunDir
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-6)
  for (const c of [LIGHT.sun, LIGHT.sky, LIGHT.ground, LIGHT.fog]) assert.match(c, HEX)
  assert.ok(LIGHT.sunIntensity > LIGHT.fillIntensity)
})
