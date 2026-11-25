import test from 'node:test'
import assert from 'node:assert/strict'
import { STAT_IDS, STAT_STYLE } from './stats.mjs'

test('seven stats each have a distinct color and icon', () => {
  assert.deepEqual(STAT_IDS, ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva'])
  const colors = new Set()
  const icons = new Set()
  for (const k of STAT_IDS) {
    const s = STAT_STYLE[k]
    assert.match(s.color, /^#[0-9a-f]{6}$/i, k)
    assert.ok(s.icon && typeof s.icon === 'string', k)
    colors.add(s.color.toLowerCase())
    icons.add(s.icon)
  }
  assert.equal(colors.size, 7)
  assert.equal(icons.size, 7)
})
