import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { hitChance } from './accuracy.mjs'
import { switchIn, startBattle } from './entry.mjs'
import { inflictStatus } from './effects.mjs'
import { effectiveSpeed } from './order.mjs'
import { endOfTurn } from './residual.mjs'
import { movePriority } from './move.mjs'
import { A, B, dealt, duel, has, hit, rate, use } from './testkit.mjs'

const near = (x, y, tol) => assert.ok(Math.abs(x - y) <= tol, `${x} vs ${y} ±${tol}`)
const ratio = (move, ability, extra = {}) => hit(move, { a: { ability, ...extra.a }, b: extra.b }) / hit(move, { a: extra.a, b: extra.b })

test('Intimidate lowers the foe Attack on entry, Defiant answers with +2', () => {
  const s = duel({ a: { ability: 'intimidate' } })
  const ev = []
  switchIn(s, A(s), ev)
  assert.equal(B(s).boosts.atk, -1)
  const t = duel({ a: { ability: 'intimidate' }, b: { ability: 'defiant' } })
  switchIn(t, A(t), [])
  assert.equal(B(t).boosts.atk, 1)
  const u = duel({ a: { ability: 'intimidate' }, b: { ability: 'innerfocus' } })
  switchIn(u, A(u), [])
  assert.equal(B(u).boosts.atk, 0)
})
test('Levitate blocks Ground moves, Mold Breaker ignores it', () => {
  assert.ok(has(use(duel({ b: { ability: 'levitate' } }), 'a', 'earthquake'), 'immune'))
  assert.ok(!has(use(duel({ a: { ability: 'moldbreaker' }, b: { ability: 'levitate' } }), 'a', 'earthquake'), 'immune'))
})
test('Huge Power doubles, Guts +50% and ignores the burn cut, Hustle +50%', () => {
  near(ratio('tackle', 'hugepower'), 2, 0.12)
  near(ratio('tackle', 'guts', { a: { status: 'brn' } }) , 3, 0.2) // vs a burnt user without Guts: ×1.5 ÷ 0.5
  near(ratio('tackle', 'hustle'), 1.5, 0.1)
})
test('Technician boosts weak moves only, Adaptability makes STAB ×2', () => {
  near(ratio('water-gun', 'technician', { a: { types: ['water'] } }), 1.5, 0.1)
  assert.equal(ratio('flamethrower', 'technician', { a: { types: ['fire'] } }), 1)
  near(ratio('flamethrower', 'adaptability', { a: { types: ['fire'] } }), 2 / 1.5, 0.07)
})
test('Multiscale halves damage at full HP only; Thick Fat halves Fire; Solid Rock cuts super effective hits', () => {
  near(hit('tackle', { b: { ability: 'multiscale' } }) / hit('tackle', {}), 0.5, 0.05)
  assert.equal(hit('tackle', { b: { ability: 'multiscale', hp: 150 } }), hit('tackle', { b: { hp: 150 } }))
  near(hit('flamethrower', { b: { ability: 'thickfat' } }) / hit('flamethrower', {}), 0.5, 0.05)
  near(hit('flamethrower', { b: { ability: 'solidrock', types: ['grass'] } }) / hit('flamethrower', { b: { types: ['grass'] } }), 0.75, 0.05)
  near(hit('tackle', { a: { ability: 'tintedlens', types: ['normal'] }, b: { types: ['rock'] } }) / hit('tackle', { b: { types: ['rock'] } }), 2, 0.2)
})
test('Sturdy survives at full HP and shrugs off OHKO moves', () => {
  const s = duel({ a: { stats: { spa: 999 } }, b: { ability: 'sturdy' } })
  use(s, 'a', 'flamethrower')
  assert.equal(B(s).hp, 1)
  const t = duel({ a: { level: 80 }, b: { ability: 'sturdy' } })
  assert.ok(has(use(t, 'a', 'fissure'), 'immune'))
})
test('weather and terrain setters fire on entry', () => {
  const s = duel({ a: { ability: 'drought' } })
  switchIn(s, A(s), [])
  assert.equal(s.field.weather, 'sun')
  assert.equal(s.field.weatherTurns, 5)
  const t = duel({ a: { ability: 'electricsurge' } })
  switchIn(t, A(t), [])
  assert.equal(t.field.terrain, 'electric')
  const u = duel({ a: { ability: 'drizzle', item: 'damprock' } })
  switchIn(u, A(u), [])
  assert.equal(u.field.weatherTurns, 8)
})
test('speed abilities double Speed in their weather', () => {
  const s = duel({ a: { ability: 'swiftswim' } })
  const base = effectiveSpeed(s, A(s))
  s.field.weather = 'rain'
  assert.equal(effectiveSpeed(s, A(s)), base * 2)
  s.field.weather = 'sun'
  assert.equal(effectiveSpeed(s, A(s)), base)
})
test('Blaze: +50% Fire damage at a third of HP', () => {
  near(hit('flamethrower', { a: { ability: 'blaze', hp: 60 } }) / hit('flamethrower', { a: { hp: 60 } }), 1.5, 0.1)
  assert.equal(hit('flamethrower', { a: { ability: 'blaze' } }), hit('flamethrower', {}))
})
test('Flash Fire absorbs Fire and then boosts it', () => {
  const s = duel({ b: { ability: 'flashfire' } })
  assert.ok(has(use(s, 'a', 'flamethrower'), 'immune'))
  assert.equal(B(s).volatile.flashFire, 1)
  const boosted = dealt(use(s, 'b', 'flamethrower'), 'a')
  assert.ok(boosted > 0)
})
test('absorb abilities heal or boost instead of taking the hit', () => {
  const w = duel({ b: { ability: 'waterabsorb', hp: 100 } })
  assert.ok(has(use(w, 'a', 'water-gun'), 'heal', { amount: 50 }))
  const sd = duel({ b: { ability: 'stormdrain' } })
  use(sd, 'a', 'water-gun')
  assert.equal(B(sd).boosts.spa, 1)
  const ss = duel({ b: { ability: 'sapsipper' } })
  use(ss, 'a', 'vine-whip')
  assert.equal(B(ss).boosts.atk, 1)
  const md = duel({ b: { ability: 'motordrive' } })
  use(md, 'a', 'thunderbolt')
  assert.equal(B(md).boosts.spe, 1)
})
test('Prankster: status moves go a priority bracket higher', () => {
  const s = duel({ a: { ability: 'prankster' } })
  assert.equal(movePriority(s, A(s), MOVES['thunder-wave']), 1)
  assert.equal(movePriority(s, A(s), MOVES.tackle), 0)
})
test('Mold Breaker, Compound Eyes, Sand Veil, Snow Cloak adjust accuracy', () => {
  const c = duel({ a: { ability: 'compoundeyes' } })
  assert.equal(hitChance({ acc: 100, id: 'x', cls: 'special' }, A(c), B(c), 4096, c), 130)
  const v = duel({ b: { ability: 'sandveil' } })
  v.field.weather = 'sand'
  assert.equal(hitChance({ acc: 100, id: 'x', cls: 'special' }, A(v), B(v), 4096, v), 80)
  const m = duel({ a: { ability: 'moldbreaker' }, b: { ability: 'sandveil' } })
  m.field.weather = 'sand'
  assert.equal(hitChance({ acc: 100, id: 'x', cls: 'special' }, A(m), B(m), 4096, m), 100)
})
test('Rough Skin and Static punish contact', () => {
  assert.equal(use(duel({ b: { ability: 'roughskin' } }), 'a', 'tackle').find((e) => e.cause === 'roughskin').amount, 25)
  near(rate(2000, (seed) => has(use(duel({ seed, b: { ability: 'static' } }), 'a', 'tackle'), 'status', { status: 'par' })), 0.3, 0.04)
})
test('Serene Grace doubles and Sheer Force removes secondary effects', () => {
  near(rate(3000, (seed) => has(use(duel({ seed, a: { ability: 'serenegrace' } }), 'a', 'flamethrower'), 'status', { status: 'brn' })), 0.2, 0.03)
  assert.equal(rate(300, (seed) => has(use(duel({ seed, a: { ability: 'sheerforce' } }), 'a', 'flamethrower'), 'status')), 0)
})
test('Unaware ignores the foe stat stages', () => {
  const s = duel({ a: { stats: {} }, b: { ability: 'unaware' } })
  A(s).boosts.atk = 6
  const boosted = dealt(use(s, 'a', 'tackle'), 'b')
  assert.equal(boosted, hit('tackle', {}))
})
test('Magic Guard prevents residual damage, Poison Heal heals instead', () => {
  const s = duel({ a: { ability: 'magicguard', status: 'brn' }, b: { ability: 'poisonheal', status: 'psn', hp: 100 } })
  endOfTurn(s, [])
  assert.equal(A(s).hp, 200)
  assert.equal(B(s).hp, 125)
})
test('Speed Boost and Moxie', () => {
  const s = duel({ a: { ability: 'speedboost' } })
  endOfTurn(s, [])
  assert.equal(A(s).boosts.spe, 1)
  const m = duel({ a: { ability: 'moxie' }, b: { hp: 1 } })
  use(m, 'a', 'tackle')
  assert.equal(A(m).boosts.atk, 1)
})
test('status immunity abilities', () => {
  const s = duel({ a: { ability: 'limber' } })
  assert.equal(inflictStatus(s, A(s), 'par', [], null), false)
  const t = duel({ a: { ability: 'insomnia' } })
  assert.equal(inflictStatus(t, A(t), 'slp', [], null), false)
  assert.equal(inflictStatus(t, A(t), 'brn', [], null), true)
})
test('Rock Head takes no recoil', () => {
  assert.ok(!has(use(duel({ a: { ability: 'rockhead' } }), 'a', 'double-edge'), 'damage', { cause: 'recoil' }))
})
test('unknown abilities and items are reported once at the start and do nothing', () => {
  const s = duel({ a: { ability: 'wonderguard', item: 'mysteryitem' } })
  const ev = []
  startBattle(s, ev)
  assert.equal(ev.filter((e) => e.t === 'unsupported').length, 2)
  assert.doesNotThrow(() => use(s, 'a', 'tackle'))
})
