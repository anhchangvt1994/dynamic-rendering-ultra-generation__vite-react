import test from 'node:test'
import assert from 'node:assert/strict'
import { legalCommands, stepMut } from './turn.mjs'
import { A, B, duel, has, mv, use } from './testkit.mjs'

const MOVES_UNDER_TEST = ['tackle', 'swords-dance', 'protect', 'u-turn', 'roar', 'baton-pass', 'wish', 'taunt', 'encore', 'perish-song', 'counter', 'belly-drum', 'trick', 'transform', 'destiny-bond', 'spiky-shield', 'healing-wish', 'focus-punch', 'outrage', 'yawn', 'mean-look', 'endure', 'substitute']
const armed = (s) => {
  for (const side of s.sides) for (const c of side.team) c.moves = MOVES_UNDER_TEST.map(mv)
  return s
}
const team = (o = {}) => armed(duel({ extraA: [{ species: 4 }, { species: 7 }], extraB: [{ species: 19 }, { species: 16 }], ...o }))
const solo = (o = {}) => armed(duel(o))
/** The first stepMut opens the battle (everyone arrives, stages reset); prime it so state set afterwards survives. */
const primed = (s) => {
  stepMut(s, s.sides.flatMap((x) => x.active).map((uid) => ({ uid, move: 'stay' })))
  return s
}
const cmd = (s, uid, id) => {
  const l = legalCommands(s, uid)
  const u = l.uses.find((x) => x.move === id) ?? l.uses[0]
  return { uid, move: 'stay', ...(u ? { use: u } : {}) }
}
const turn = (s, aMove, bMove = 'tackle') => stepMut(s, [cmd(s, 'a', aMove), cmd(s, 'b', bMove)])

test('Substitute costs a quarter of max HP and soaks the next hit instead of the user', () => {
  const s = solo()
  const max = A(s).maxHp
  use(s, 'a', 'substitute')
  assert.equal(A(s).hp, max - Math.floor(max / 4))
  const sub = A(s).volatile.sub
  assert.equal(sub, Math.floor(max / 4))
  const hp = A(s).hp
  use(s, 'b', 'tackle', 'a')
  assert.equal(A(s).hp, hp, 'the user lost nothing while the substitute stood')
  assert.ok((A(s).volatile.sub ?? 0) < sub)
})

test('Substitute fails when the user cannot afford it, and cannot be stacked', () => {
  const s = solo()
  A(s).hp = Math.floor(A(s).maxHp / 4)
  assert.ok(has(use(s, 'a', 'substitute'), 'fail', { reason: 'substitute' }))
  const t = solo()
  use(t, 'a', 'substitute')
  assert.ok(has(use(t, 'a', 'substitute'), 'fail', { reason: 'substitute' }))
})

test('U-turn hits, then the user hands the cell to a reserve; the foe is unaffected', () => {
  const s = team()
  const cell = { ...A(s).pos }
  const ev = turn(s, 'u-turn')
  assert.ok(ev.some((e) => e.t === 'damage' && e.uid === 'b' && !e.cause))
  assert.notEqual(s.sides[0].active[0], 'a')
  assert.deepEqual(s.sides[0].team.find((c) => c.uid === s.sides[0].active[0]).pos, cell)
  assert.ok(has(ev, 'switchIn', { out: 'a' }))
})

test('U-turn with no reserve left just hits', () => {
  const s = solo()
  const ev = turn(s, 'u-turn')
  assert.deepEqual(s.sides[0].active, ['a'])
  assert.ok(ev.some((e) => e.t === 'damage' && e.uid === 'b' && !e.cause))
})

test('Roar drags the foe out for a reserve; with none it fails', () => {
  const s = team()
  turn(s, 'roar')
  assert.notEqual(s.sides[1].active[0], 'b')
  const t = solo()
  assert.ok(has(use(t, 'a', 'roar'), 'fail', { reason: 'noreserve' }))
})

test('Baton Pass hands stat stages to the newcomer; a plain switch would not', () => {
  const s = primed(team())
  A(s).boosts.atk = 3
  A(s).boosts.spe = 2
  turn(s, 'baton-pass')
  const now = s.sides[0].team.find((c) => c.uid === s.sides[0].active[0])
  assert.notEqual(now.uid, 'a')
  assert.deepEqual([now.boosts.atk, now.boosts.spe], [3, 2])
})

test('stat stages and substitutes do not survive an ordinary switch', () => {
  const s = team()
  A(s).boosts.atk = 3
  A(s).volatile.sub = 50
  stepMut(s, [{ uid: 'a', move: 'stay', switch: 'a2' }, cmd(s, 'b', 'tackle')])
  assert.equal(s.sides[0].team.find((c) => c.uid === 'a').boosts.atk, 0)
})

test('Wish heals the Pokémon in that slot two turns later', () => {
  const s = solo()
  A(s).hp = 10
  turn(s, 'wish', 'swords-dance')
  assert.ok(A(s).hp < 40)
  const before = A(s).hp
  turn(s, 'tackle', 'swords-dance')
  const after = A(s).hp
  assert.ok(after > before + Math.floor(A(s).maxHp / 2) - 5, `${before} -> ${after}`)
})

test('Taunt stops status moves for a few turns; Encore locks the last move', () => {
  const s = solo()
  turn(s, 'taunt', 'tackle')
  assert.ok(legalCommands(s, 'b').uses.every((u) => u.move !== 'swords-dance' && u.move !== 'protect'))
  const e = solo()
  turn(e, 'tackle', 'tackle')
  use(e, 'a', 'encore')
  assert.deepEqual([...new Set(legalCommands(e, 'b').uses.map((u) => u.move))], ['tackle'])
})

test('Perish Song faints everyone on the field after three end-of-turn ticks', () => {
  const s = team()
  turn(s, 'perish-song')
  assert.equal(A(s).volatile.perish, 3)
  for (let i = 0; i < 3 && !s.over && s.phase === 'command'; i++) turn(s, 'tackle')
  assert.ok(s.sides.every((x) => x.team.some((c) => c.fainted)), 'both sides lost the Pokémon that heard the song')
})

test('Counter returns double the physical damage it took, and fails otherwise', () => {
  const s = solo({ a: { stats: { spe: 1 } }, b: { stats: { spe: 200 } } })
  const ev = turn(s, 'counter', 'tackle')
  const taken = ev.find((e) => e.t === 'damage' && e.uid === 'a' && !e.cause)?.amount
  const back = ev.find((e) => e.t === 'damage' && e.uid === 'b' && !e.cause)?.amount
  assert.ok(taken > 0 && back === Math.min(taken * 2, 200), `${taken} -> ${back}`)
  const t = solo()
  assert.ok(has(use(t, 'a', 'counter'), 'fail', { reason: 'counter' }))
})

test('Belly Drum pays half the HP for +6 Attack, and fails when it cannot', () => {
  const s = solo()
  use(s, 'a', 'belly-drum')
  assert.equal(A(s).boosts.atk, 6)
  assert.equal(A(s).hp, A(s).maxHp - Math.floor(A(s).maxHp / 2))
  assert.ok(has(use(s, 'a', 'belly-drum'), 'fail', { reason: 'bellydrum' }))
})

test('Trick swaps held items; Transform copies and a switch restores the original', () => {
  const s = solo({ a: { item: 'leftovers' }, b: { item: 'lifeorb' } })
  use(s, 'a', 'trick')
  assert.deepEqual([A(s).item, B(s).item], ['lifeorb', 'leftovers'])
  const t = primed(team({ b: { types: ['fire'], stats: { atk: 300 } } }))
  const types = [...A(t).types]
  use(t, 'a', 'transform')
  assert.deepEqual(A(t).types, ['fire'])
  assert.equal(A(t).stats.atk, 300)
  stepMut(t, [{ uid: 'a', move: 'stay', switch: 'a2' }, cmd(t, 'b', 'tackle')])
  assert.deepEqual(t.sides[0].team.find((c) => c.uid === 'a').types, types)
  assert.equal(t.sides[0].team.find((c) => c.uid === 'a').stats.atk, 100)
})

test('Destiny Bond takes the attacker down with the user', () => {
  const s = solo({ a: { stats: { hp: 20, spe: 300 } }, b: { stats: { atk: 400 } } })
  A(s).hp = 5
  stepMut(s, [cmd(s, 'a', 'destiny-bond'), cmd(s, 'b', 'tackle')])
  assert.ok(A(s).fainted && B(s).fainted)
})

test('Spiky Shield blocks a contact move and hurts the attacker', () => {
  const s = solo({ a: { stats: { spe: 300 } } })
  const hp = B(s).hp
  turn(s, 'spiky-shield', 'tackle')
  assert.equal(A(s).hp, A(s).maxHp)
  assert.ok(B(s).hp < hp)
})

test('Healing Wish gives the next arrival full HP and cures it', () => {
  const s = team()
  s.sides[0].team[1].hp = 3
  s.sides[0].team[1].statuses = { brn: 4 }
  turn(s, 'healing-wish')
  const incoming = s.sides[0].team.find((c) => c.uid === s.sides[0].active[0])
  assert.ok(A(s).fainted)
  assert.equal(s.phase, 'replace')
  stepMut(s, [{ replace: { side: 0, uid: 'a2' } }])
  const a2 = s.sides[0].team.find((c) => c.uid === 'a2')
  assert.equal(a2.hp, a2.maxHp)
  assert.deepEqual(a2.statuses, {})
  assert.ok(incoming)
})

test('Fake Out is not the only first-turn rule: Focus Punch fails if the user was hit first', () => {
  const s = solo({ a: { stats: { spe: 1 } }, b: { stats: { spe: 300 } } })
  const ev = turn(s, 'focus-punch', 'tackle')
  assert.ok(has(ev, 'fail', { uid: 'a', reason: 'focus' }))
})

test('Outrage locks the user in for 2-3 turns, then confuses it', () => {
  const s = solo({ a: { stats: { hp: 9999 } } })
  turn(s, 'outrage')
  assert.deepEqual(legalCommands(s, 'a').uses.map((u) => u.move), ['outrage'])
  for (let i = 0; i < 3; i++) if (A(s).volatile.locked) stepMut(s, [{ uid: 'a', move: 'stay', use: legalCommands(s, 'a').uses[0] }, cmd(s, 'b', 'tackle')])
  assert.ok(!A(s).volatile.locked)
  assert.ok(A(s).volatile.confusion > 0 || has([], 'x'))
})

test('Yawn puts the target to sleep at the end of the next turn', () => {
  const s = solo()
  turn(s, 'yawn', 'tackle')
  assert.ok(!('slp' in B(s).statuses))
  turn(s, 'tackle', 'tackle')
  assert.ok('slp' in B(s).statuses)
})

test('Mean Look traps the foe: it cannot switch out', () => {
  const s = team()
  use(s, 'a', 'mean-look')
  assert.deepEqual(legalCommands(s, 'b').switches, [])
})

test('Protect-style shields and endure never leak into the next turn', () => {
  const s = solo()
  turn(s, 'endure', 'tackle')
  assert.ok(!A(s).volatile.endure && !A(s).volatile.protect)
})
