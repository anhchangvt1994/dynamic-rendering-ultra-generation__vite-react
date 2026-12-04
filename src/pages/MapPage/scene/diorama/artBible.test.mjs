import test from 'node:test'
import assert from 'node:assert/strict'
import { Color } from 'three'
import { GROUND, HOUSE_TONES } from './artBible.mjs'

const HEX = /^#[0-9a-f]{6}$/i
test('house tones carry every colour a house needs, so annex and thatch follow the wall/roof', () => {
  assert.equal(HOUSE_TONES.length, 4)
  for (const t of HOUSE_TONES) for (const k of ['wall', 'roof', 'top', 'trim', 'thatch']) assert.match(t[k], HEX, k)
})
test('ground tokens are hex colours', () => {
  for (const k of ['grass', 'grassEdge', 'sand', 'meadow']) assert.match(GROUND[k], HEX, k)
})

const hsl = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
  const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1))
  return { s, l }
}
test('Kanto uses printed paper greens rather than neon pigment', () => {
  for (const c of [GROUND.grass, GROUND.meadow, ...PALETTES.kanto.foliage]) {
    assert.ok(hsl(c).s >= 0.2 && hsl(c).s <= 0.65, `paper pigment ${c}`)
    assert.ok(hsl(c).l >= 0.35 && hsl(c).l <= 0.8, `paper value ${c}`)
  }
})

import { FRESH, PALETTES, HOENN } from './artBible.mjs'
test('all regional grass, rock and water keep their hue while muting to printed paper', () => {
  for (const [id, p] of Object.entries(PALETTES)) for (const k of ['sand', 'grassTop', 'grassEdge', 'soil', 'rockLight', 'rockDark', 'trunk', 'water', 'waterDeep']) {
    assert.match(p[k], HEX, `${id}.${k}`)
    const c = new Color(p[k]).getHSL({})
    assert.ok(c.l >= 0.3 && c.l <= 0.9, `${id}.${k} value`)
  }
  assert.equal(PALETTES.hoenn.water, HOENN.sea)
})

test('Kanto cliffs and water use muted kraft and painted paper pigments', () => {
  for (const c of [...PALETTES.kanto.strata, PALETTES.kanto.water, PALETTES.kanto.waterDeep]) assert.ok(hsl(c).s <= 0.55 && hsl(c).l >= 0.3, `paper pigment ${c}`)
  assert.ok(hsl(FRESH.shadow).l >= 0.55, 'shadow stays light')
  assert.ok(FRESH.lift >= 0.18)
  for (const k of ['sand', 'rim']) assert.match(FRESH[k], HEX, k)
})
