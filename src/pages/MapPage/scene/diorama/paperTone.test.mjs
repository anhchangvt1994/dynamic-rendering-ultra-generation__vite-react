import test from 'node:test'
import assert from 'node:assert/strict'
import { Color } from 'three'
import { REGIONS } from '../../data/regions.mjs'

test('paperTone keeps each region its own hue but mutes it to printed-paper pigment', async () => {
  const { paperTone } = await import('./paperTone.mjs')
  for (const r of REGIONS) for (const k of ['grass', 'rock', 'water']) {
    const src = new Color(r.palette[k]).getHSL({}), out = new Color(paperTone(r.palette[k])).getHSL({})
    const dh = Math.min(Math.abs(src.h - out.h), 1 - Math.abs(src.h - out.h))
    assert.match(paperTone(r.palette[k]), /^#[0-9a-f]{6}$/i)
    assert.ok(dh < 0.03 || src.s < 0.1, `${r.id}.${k} hue ${dh}`)
    assert.ok(out.s <= Math.max(0.55, src.s * 0.75) + 1e-6, `${r.id}.${k} muted`)
    assert.ok(out.l >= 0.35 && out.l <= 0.85, `${r.id}.${k} value ${out.l}`)
  }
  const sat = (id) => new Color(paperTone(REGIONS.find(r => r.id === id).palette.grass)).getHSL({}).s
  assert.notEqual(paperTone('#ffa6c8'), paperTone('#9fe8b0'), 'islands stay distinguishable')
  assert.ok(sat('kalos') > 0.05)
})
