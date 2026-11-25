import test from 'node:test'
import assert from 'node:assert/strict'
import { lookOf, isAnimatedSize } from './battleLook.mjs'
import { sizeOf } from '../../BagPage/individuals/display.mjs'

const look = { v: 3, palette: 'ember', shift: [], marks: null }

test('only the player’s own individuals have a look; wild and trainer Pokémon keep the plain sprite', () => {
  assert.equal(lookOf({ uid: 'w1', side: 1, build: null }), null)
  assert.equal(lookOf({ uid: 'u1', side: 0, build: { appearance: null } }), null)
  const mine = lookOf({ uid: 'u1', side: 0, build: { appearance: look } })
  assert.equal(mine.appearance, look)
})

test('the individual’s size sets how much of the cell it fills, capped so a huge one stays in its cell', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't']
  for (const id of ids) {
    const { fill } = lookOf({ uid: id, side: 0, build: { appearance: look } })
    assert.equal(fill, Math.min(1.02, Math.round(0.92 * sizeOf(id).scale * 1000) / 1000))
    assert.ok(fill >= 0.73 && fill <= 1.02)
  }
})

test('the built animation is 512 px, the still artwork 475 px: only the animation lines up with the rig', () => {
  assert.equal(isAnimatedSize({ width: 512, height: 512 }), true)
  assert.equal(isAnimatedSize({ width: 475, height: 475 }), false)
  assert.equal(isAnimatedSize(null), false)
})
