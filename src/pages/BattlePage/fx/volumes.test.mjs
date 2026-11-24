import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { moveVisual } from './moveVisuals.mjs'
import { KIND_OF, STYLE_ADD, STYLE_OF, VOL_FRAG, volumeFor } from './volumes.mjs'

const ctx = { from: { x: 100, y: 200 }, to: { x: 420, y: 160 }, unit: 56 }

test('every type has a painted style, and every style an additive weight in 0..1', () => {
  for (const m of Object.values(MOVES)) assert.ok(STYLE_OF[m.type] != null, m.type)
  for (const a of STYLE_ADD) assert.ok(a >= 0 && a <= 1)
  assert.ok(new Set(Object.values(STYLE_OF)).size >= 13, 'types share too few looks')
})

test('a stream, a cast and an impact each get a finite box that covers their anchors', () => {
  for (const id of ['flamethrower', 'thunderbolt', 'hydro-pump', 'psychic', 'ice-beam', 'earthquake']) {
    const look = moveVisual(id)
    for (const phase of ['cast', 'travel', 'impact']) {
      const v = volumeFor(look, phase, 0.5, ctx)
      if (!v) continue
      assert.ok(v.box.every(Number.isFinite) && v.box[2] > 0 && v.box[3] > 0, `${id} ${phase}`)
      const [x, y, w, h] = v.box
      const anchor = phase === 'impact' ? ctx.to : ctx.from
      assert.ok(anchor.x >= x && anchor.x <= x + w && anchor.y >= y && anchor.y <= y + h, `${id} ${phase} box misses its anchor`)
    }
  }
})

test('paths without a stream and impacts without a fill get sprites only', () => {
  assert.equal(volumeFor({ ...moveVisual('tackle'), path: 'orbs' }, 'travel', 0.5, ctx), null)
  assert.equal(volumeFor({ ...moveVisual('tackle'), impact: 'dome' }, 'impact', 0.5, ctx), null)
  assert.ok(Object.values(KIND_OF).every((k) => k >= 0 && k <= 6))
})

test('the fragment shader has a branch for every style and every impact kind', () => {
  assert.ok(VOL_FRAG.includes('void main()') && VOL_FRAG.includes('castFx') && VOL_FRAG.includes('travelFx') && VOL_FRAG.includes('impactFx'))
  for (const n of ['12.5', '11.5', '10.5', '9.5', '8.5', '7.5', '6.5', '5.5', '4.5', '3.5', '2.5', '1.5', '0.5']) assert.ok(VOL_FRAG.includes(n), n)
})
