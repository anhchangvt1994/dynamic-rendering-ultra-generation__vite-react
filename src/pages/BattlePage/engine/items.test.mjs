import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { inflictStatus } from './effects.mjs'
import { hitChance, critStage } from './accuracy.mjs'
import { endOfTurn } from './residual.mjs'
import { movePriority } from './move.mjs'
import { A, B, dealt, duel, has, hit, rate, use } from './testkit.mjs'

const ratio = (move, withItem, base = {}) => hit(move, { a: { ...base, ...withItem } }) / hit(move, { a: base })
const near = (x, y, tol) => assert.ok(Math.abs(x - y) <= tol, `${x} vs ${y} ±${tol}`)

test('Life Orb: about +30% damage and a tenth of max HP recoil', () => {
  near(ratio('tackle', { item: 'lifeorb' }), 1.3, 0.07)
  const ev = use(duel({ a: { item: 'lifeorb' } }), 'a', 'tackle')
  assert.equal(ev.find((e) => e.cause === 'lifeorb').amount, 20)
})
test('Choice Specs: +50% Sp.Atk and a lock on the first move', () => {
  near(ratio('flamethrower', { item: 'choicespecs' }), 1.5, 0.1)
  const s = duel({ a: { item: 'choicespecs' } })
  use(s, 'a', 'flamethrower')
  assert.equal(A(s).volatile.choiceLock, 'flamethrower')
})
test('Choice Band: +50% Atk', () => near(ratio('tackle', { item: 'choiceband' }), 1.5, 0.1))
test('Focus Sash: survives one lethal hit at full HP, then is spent', () => {
  const s = duel({ a: { stats: { spa: 999 } }, b: { item: 'focussash' } })
  const ev = use(s, 'a', 'flamethrower')
  assert.equal(B(s).hp, 1)
  assert.equal(B(s).itemUsed, true)
  assert.ok(has(ev, 'item', { uid: 'b', consumed: true }))
  use(s, 'a', 'flamethrower')
  assert.equal(B(s).fainted, true)
})
test('Focus Band: a tenth of the time', () => {
  const r = rate(2000, (seed) => { const s = duel({ a: { stats: { spa: 999 } }, seed, b: { item: 'focusband' } }); use(s, 'a', 'flamethrower'); return !B(s).fainted })
  near(r, 0.1, 0.03)
})
test('Sitrus and Oran berries heal at half HP once', () => {
  const s = duel({ b: { item: 'sitrusberry', hp: 120 } })
  const ev = use(s, 'a', 'tackle')
  assert.ok(has(ev, 'heal', { cause: 'sitrusberry', amount: 50 }))
  assert.equal(B(s).itemUsed, true)
  const t = duel({ b: { item: 'oranberry', hp: 110 } })
  assert.ok(has(use(t, 'a', 'tackle'), 'heal', { cause: 'oranberry', amount: 10 }))
})
test('Salac Berry: +1 Speed at a quarter HP', () => {
  const s = duel({ b: { item: 'salacberry', hp: 60 } })
  use(s, 'a', 'tackle')
  assert.equal(B(s).boosts.spe, 1)
})
test('status berries and Lum cure what they should, once', () => {
  const s = duel({ a: { item: 'lumberry' } })
  assert.equal(inflictStatus(s, A(s), 'brn', [], null), true)
  assert.deepEqual(A(s).statuses, {})
  assert.equal(A(s).itemUsed, true)
  const t = duel({ a: { item: 'chestoberry' } })
  inflictStatus(t, A(t), 'slp', [], null)
  assert.deepEqual(A(t).statuses, {})
  const u = duel({ a: { item: 'chestoberry' } })
  inflictStatus(u, A(u), 'par', [], null)
  assert.deepEqual(Object.keys(A(u).statuses), ['par'])
})
test('Assault Vest and Eviolite cut incoming damage', () => {
  near(hit('flamethrower', { b: { item: 'assaultvest' } }) / hit('flamethrower', {}), 1 / 1.5, 0.06)
  near(hit('tackle', { b: { item: 'eviolite', canEvolve: true } }) / hit('tackle', {}), 1 / 1.5, 0.06)
  assert.ok(Math.abs(hit('tackle', { b: { item: 'eviolite' } }) - hit('tackle', {})) <= 0)
})
test('Expert Belt boosts only super-effective hits', () => {
  near(hit('flamethrower', { a: { item: 'expertbelt' }, b: { types: ['grass'] } }) / hit('flamethrower', { b: { types: ['grass'] } }), 1.2, 0.07)
  assert.equal(hit('flamethrower', { a: { item: 'expertbelt' } }), hit('flamethrower', {}))
})
test('type-boost items, Muscle Band and Wise Glasses', () => {
  near(ratio('flamethrower', { item: 'charcoal' }), 1.2, 0.07)
  assert.equal(hit('tackle', { a: { item: 'charcoal' } }), hit('tackle', {}))
  near(ratio('tackle', { item: 'muscleband' }), 1.1, 0.06)
  near(ratio('flamethrower', { item: 'wiseglasses' }), 1.1, 0.06)
})
test('Rocky Helmet hurts contact attackers by a sixth of their HP', () => {
  const ev = use(duel({ b: { item: 'rockyhelmet' } }), 'a', 'tackle')
  assert.equal(ev.find((e) => e.cause === 'rockyhelmet').amount, 33)
  assert.ok(!has(use(duel({ b: { item: 'rockyhelmet' } }), 'a', 'flamethrower'), 'damage', { cause: 'rockyhelmet' }))
})
test('Weakness Policy: +2 Atk and +2 Sp.Atk after a super-effective hit', () => {
  const s = duel({ b: { item: 'weaknesspolicy', types: ['grass'], stats: { hp: 999 } } })
  use(s, 'a', 'flamethrower')
  assert.equal(B(s).boosts.atk, 2)
  assert.equal(B(s).boosts.spa, 2)
  assert.equal(B(s).itemUsed, true)
})
test('Shell Bell heals an eighth of the damage; Big Root boosts drain', () => {
  const s = duel({ a: { item: 'shellbell', hp: 50 } })
  const ev = use(s, 'a', 'tackle')
  assert.equal(ev.find((e) => e.cause === 'shellbell').amount, Math.floor(dealt(ev, 'b') / 8))
  const heal = (item) => use(duel({ a: { hp: 50, item } }), 'a', 'giga-drain').find((e) => e.cause === 'drain').amount
  near(heal('bigroot') / heal(null), 1.3, 0.1)
})
test('Flame Orb and Toxic Orb status the holder at the end of the turn', () => {
  const s = duel({ a: { item: 'flameorb' }, b: { item: 'toxicorb' } })
  endOfTurn(s, [])
  assert.ok('brn' in A(s).statuses)
  assert.ok('tox' in B(s).statuses)
})
test('Quick Claw: moves first in its bracket about a fifth of the time', () => {
  const r = rate(2000, (seed) => { const s = duel({ a: { item: 'quickclaw' }, seed }); return movePriority(s, A(s), MOVES.tackle) > 0 })
  near(r, 0.2, 0.03)
})
test('Scope Lens +1 crit stage, Wide Lens +10% accuracy, Bright Powder −10%', () => {
  const s = duel({ a: { item: 'scopelens' } })
  assert.equal(critStage(MOVES.tackle, A(s), s), 1)
  const w = duel({ a: { item: 'widelens' } })
  assert.equal(hitChance({ acc: 100, id: 'x', cls: 'special' }, A(w), B(w), 4096, w), 110)
  const b = duel({ b: { item: 'brightpowder' } })
  assert.equal(hitChance({ acc: 100, id: 'x', cls: 'special' }, A(b), B(b), 4096, b), 90)
})
test('Air Balloon: Ground moves miss until it pops', () => {
  const s = duel({ b: { item: 'airballoon' } })
  assert.ok(has(use(s, 'a', 'earthquake'), 'immune'))
  use(s, 'a', 'tackle')
  assert.equal(B(s).itemUsed, true)
  assert.ok(!has(use(s, 'a', 'earthquake'), 'immune'))
})
