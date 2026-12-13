import test from 'node:test'
import assert from 'node:assert/strict'
import { makeCombatant } from '../engine/state.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { FEATURES, isComplete, matchupFeatures, memberContribution } from './features.mjs'

const mk = (uid, { level = 50, types = ['normal'], stats = 100, spe, moves = ['earthquake'], side = 0, item = null } = {}) =>
  makeCombatant({
    uid, side, species: 1, level, types, item,
    stats: { hp: stats, atk: stats, def: stats, spa: stats, spd: stats, spe: spe ?? stats },
    moves: moves.map((id) => MOVES[id]),
  })
const f = (name, team, foes, ctx = {}) => matchupFeatures(team, foes, ctx)[FEATURES.indexOf(name)]

test('feature vector is aligned with FEATURES and finite', () => {
  const v = matchupFeatures([mk('a')], [mk('x', { side: 1 })], {})
  assert.equal(v.length, FEATURES.length)
  assert.ok(v.every(Number.isFinite))
})

test('a far stronger team has a positive turnsRatio and the weaker side a negative one', () => {
  const strong = [mk('a', { level: 60, stats: 150 }), mk('b', { level: 60, stats: 150 })]
  const weak = [mk('x', { level: 30, stats: 60, side: 1 }), mk('y', { level: 30, stats: 60, side: 1 })]
  assert.ok(f('turnsRatio', strong, weak) > 0.5)
  assert.ok(f('turnsRatio', weak.map((c) => ({ ...c, side: 0 })), strong.map((c) => ({ ...c, side: 1 }))) < -0.5)
})

test('a super-effective move raises typeEdge, an immunity lowers it', () => {
  const me = [mk('a', { types: ['electric'], moves: ['thunderbolt'] })]
  const vsWater = [mk('x', { types: ['water'], moves: ['tackle'], side: 1 })]
  const vsGround = [mk('x', { types: ['ground'], moves: ['tackle'], side: 1 })]
  assert.ok(f('typeEdge', me, vsWater) > f('typeEdge', me, vsGround))
  assert.ok(f('typeEdge', me, vsWater) > 0)
})

test('the faster side has the speed edge', () => {
  const fast = [mk('a', { spe: 200 })]
  const slow = [mk('x', { spe: 50, side: 1 })]
  assert.equal(f('speedEdge', fast, slow), 1)
  assert.equal(f('speedEdge', slow.map((c) => ({ ...c, side: 0 })), fast.map((c) => ({ ...c, side: 1 }))), -1)
})

test('sizeEdge counts the difference in team size and levelGap the difference in mean level', () => {
  const foes = [mk('x', { side: 1, level: 40 }), mk('y', { side: 1, level: 40 }), mk('z', { side: 1, level: 40 })]
  assert.equal(f('sizeEdge', [mk('a', { level: 50 }), mk('b', { level: 50 })], foes), -1)
  assert.equal(f('sizeEdge', [mk('a'), mk('b'), mk('c')], foes), 0)
  assert.ok(Math.abs(f('levelGap', [mk('a', { level: 50 })], foes) - 1) < 1e-9)
})

test('a damage-boosting item raises itemPower and the damage side of turnsRatio', () => {
  const foes = [mk('x', { side: 1 })]
  assert.equal(f('itemPower', [mk('a')], foes), 0)
  assert.equal(f('itemPower', [mk('a', { item: 'lifeorb' })], foes), 1)
  assert.ok(f('turnsRatio', [mk('a', { item: 'lifeorb' })], foes) > f('turnsRatio', [mk('a')], foes))
})

test('a self-healing move counts as healSupport', () => {
  const foes = [mk('x', { side: 1 })]
  assert.equal(f('healSupport', [mk('a', { moves: ['earthquake'] })], foes), 0)
  assert.ok(f('healSupport', [mk('a', { moves: ['earthquake', 'recover'] })], foes) > 0)
})

test('memberContribution sums to 1 and a member that cannot attack gets the lowest share', () => {
  const team = [mk('a'), mk('b', { moves: ['protect'] }), mk('c', { level: 60, stats: 140 })]
  const shares = memberContribution(team, [mk('x', { side: 1 })])
  assert.ok(Math.abs(shares.reduce((s, m) => s + m.share, 0) - 1) < 1e-9)
  const lowest = shares.reduce((lo, m) => (m.share < lo.share ? m : lo))
  assert.equal(lowest.uid, 'b')
})

test('isComplete needs a member and an attacking move on every member', () => {
  assert.equal(isComplete([]), false)
  assert.equal(isComplete([mk('a', { moves: ['protect'] })]), false)
  assert.equal(isComplete([mk('a'), mk('b', { moves: [] })]), false)
  assert.equal(isComplete([mk('a'), mk('b', { moves: ['protect', 'tackle'] })]), true)
})
