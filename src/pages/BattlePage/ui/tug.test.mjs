import test from 'node:test'
import assert from 'node:assert/strict'
import { tugFrom } from './tug.mjs'

test('the bar leans toward whoever is more likely to win', () => {
  const t = tugFrom({ p0: 0.6, p1: 0.4, draws: 0 })
  assert.equal(t.redPct, 60)
  assert.equal(t.bluePct, 40)
  assert.match(t.label, /Đỏ nhỉnh hơn 20%/)
})
test('equal chances give a centred bar', () => {
  const t = tugFrom({ p0: 0.45, p1: 0.45, draws: 0.1 })
  assert.equal(t.redPct, 50)
  assert.match(t.label, /Cân bằng/)
})
test('draws are left out of the shares', () => {
  const t = tugFrom({ p0: 0.3, p1: 0.1, draws: 0.6 })
  assert.equal(t.redPct, 75)
  assert.equal(t.bluePct, 25)
})
test('the bar never fully disappears: shares are kept between 5 and 95', () => {
  assert.equal(tugFrom({ p0: 1, p1: 0, draws: 0 }).redPct, 95)
  assert.equal(tugFrom({ p0: 0, p1: 1, draws: 0 }).redPct, 5)
  assert.equal(tugFrom({ p0: 1, p1: 0, draws: 0 }).bluePct, 5)
})
test('blue leading is announced for blue; no data is neutral and still computing', () => {
  assert.match(tugFrom({ p0: 0.2, p1: 0.8, draws: 0 }).label, /Xanh chiếm ưu thế/)
  const none = tugFrom(null)
  assert.equal(none.redPct, 50)
  assert.match(none.label, /Đang tính/)
  assert.equal(tugFrom({ p0: 0, p1: 0, draws: 1 }).redPct, 50)
})
test('the player may be side 1', () => {
  const t = tugFrom({ p0: 0.2, p1: 0.8, draws: 0 }, 1)
  assert.equal(t.redPct, 80)
  assert.equal(t.label, 'Đỏ chiếm ưu thế')
})

test('a lopsided bar is called what it is, not "100% ahead"', () => {
  assert.equal(tugFrom({ p0: 0.05, p1: 0.95, draws: 0 }).label, 'Xanh áp đảo')
  assert.equal(tugFrom({ p0: 0.95, p1: 0.05, draws: 0 }).label, 'Đỏ áp đảo')
  assert.equal(tugFrom({ p0: 0.2, p1: 0.8, draws: 0 }).label, 'Xanh chiếm ưu thế')
  assert.match(tugFrom({ p0: 0.4, p1: 0.6, draws: 0 }).label, /Xanh nhỉnh hơn 20%/)
  assert.equal(tugFrom({ p0: 0.52, p1: 0.48, draws: 0 }).label, 'Cân bằng')
})
