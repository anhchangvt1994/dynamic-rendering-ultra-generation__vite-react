import test from 'node:test'
import assert from 'node:assert/strict'
import { statusChips } from '../engine/preview.mjs'
import { GLYPHS, iconOf } from './conditionIcons.mjs'

const mon = (o) => ({ boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 }, volatile: {}, statuses: {}, ...o })

test('every chip the engine can show gets its own picture, never words', () => {
  const chips = [
    ...['brn', 'par', 'psn', 'tox', 'slp', 'frz'].flatMap((status) => statusChips(mon({ statuses: { [status]: 4 } }))),
    ...statusChips(mon({ volatile: { confusion: 2, leechSeed: 'x', trap: 3, protect: true, focusEnergy: true } })),
    ...statusChips(mon({ boosts: { atk: 2, def: -1, spa: 1, spd: -2, spe: 3, acc: 1, eva: -1 } })),
  ]
  assert.ok(chips.length >= 17)
  const icons = chips.map((c) => iconOf(c).icon)
  for (const id of icons) assert.ok(GLYPHS[id]?.parts.length, id)
  assert.equal(new Set(icons).size, icons.length, 'each condition has a distinct glyph')
})

test('stat stages are a direction and 1–3 chevrons', () => {
  assert.deepEqual(iconOf({ kind: 'buff', label: 'Công +2' }), { icon: 'atk', dir: 'up', steps: 2 })
  assert.deepEqual(iconOf({ kind: 'debuff', label: 'Tốc độ −1' }), { icon: 'spe', dir: 'down', steps: 1 })
  assert.deepEqual(iconOf({ kind: 'buff', label: 'Thủ +6' }), { icon: 'def', dir: 'up', steps: 3 })
  assert.deepEqual(iconOf({ kind: 'status', label: 'Độc' }), { icon: 'psn', dir: null, steps: 0 })
})
test('stat chips carry the real multiplier', async () => {
  const { duel, A } = await import('../engine/testkit.mjs')
  const s = duel()
  A(s).boosts.atk = 1
  A(s).boosts.eva = -1
  const chips = statusChips(A(s))
  assert.equal(chips.find((c) => /Công/.test(c.label)).factor, '×1.5')
  assert.equal(chips.find((c) => /Né/.test(c.label)).factor, '×0.75')
})
