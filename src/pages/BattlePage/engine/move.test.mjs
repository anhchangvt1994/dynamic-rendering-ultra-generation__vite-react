import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { energyCost } from './constants.mjs'
import { createBattle, findCombatant, makeCombatant } from './state.mjs'
import { inflictStatus } from './effects.mjs'
import { useMove } from './move.mjs'

const mv = (id) => ({ id, energyCost: energyCost(MOVES[id].pp) })
const STATS = { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }
const ALL = ['flamethrower', 'tackle', 'protect', 'bullet-seed', 'double-edge', 'giga-drain', 'seismic-toss', 'fissure', 'thunder-wave', 'will-o-wisp', 'swords-dance', 'earthquake', 'flame-wheel', 'water-gun', 'ice-beam']
const duel = (a = {}, b = {}, seed = 1) =>
  createBattle({
    seed,
    mode: '1v1',
    sides: [
      { name: 'A', team: [makeCombatant({ uid: 'a', side: 0, species: 6, types: ['fire'], level: 50, stats: STATS, moves: ALL.map(mv), ...a })] },
      { name: 'B', team: [makeCombatant({ uid: 'b', side: 1, species: 1, types: ['normal'], level: 50, stats: STATS, moves: ALL.map(mv), ...b })] },
    ],
    terrain: 'grass',
  })
const use = (s, uid, id) => {
  const ev = []
  useMove(s, findCombatant(s, uid), id, uid === 'a' ? 'b' : 'a', ev)
  return ev
}
const dealt = (ev, uid) => ev.filter((e) => e.t === 'damage' && e.uid === uid && !e.cause).reduce((n, e) => n + e.amount, 0)
const has = (ev, t, extra = {}) => ev.some((e) => e.t === t && Object.entries(extra).every(([k, v]) => e[k] === v))
const rate = (n, f) => {
  let c = 0
  for (let seed = 1; seed <= n; seed++) if (f(seed)) c++
  return c / n
}
const near = (x, y, tol) => assert.ok(Math.abs(x - y) <= tol, `${x} vs ${y} ±${tol}`)

test('a move spends energy and announces itself', () => {
  const s = duel()
  const ev = use(s, 'a', 'tackle')
  assert.equal(findCombatant(s, 'a').energy, 100 - energyCost(MOVES.tackle.pp))
  assert.ok(has(ev, 'move', { uid: 'a', move: 'tackle' }))
})
test('type effectiveness and STAB', () => {
  const normal = dealt(use(duel(), 'a', 'flamethrower'), 'b')
  const grass = dealt(use(duel({}, { types: ['grass'] }), 'a', 'flamethrower'), 'b')
  const water = dealt(use(duel({}, { types: ['water'] }), 'a', 'flamethrower'), 'b')
  assert.ok(normal > 0)
  // the grid's close-range bonus is the last modifier, so allow its rounding (±1)
  assert.ok(Math.abs(grass - normal * 2) <= 1, `${grass} vs 2×${normal}`)
  assert.ok(Math.abs(water - normal / 2) <= 1, `${water} vs ${normal}/2`)
  const noStab = dealt(use(duel({ types: ['normal'] }), 'a', 'flamethrower'), 'b')
  assert.ok(normal / noStab > 1.4 && normal / noStab < 1.6, `${normal}/${noStab}`)
})
test('immunity: no damage and an immune event', () => {
  const s = duel({}, { types: ['flying'] })
  const ev = use(s, 'a', 'earthquake')
  assert.ok(has(ev, 'immune', { uid: 'b' }))
  assert.equal(findCombatant(s, 'b').hp, 200)
})
test('paralysis fully stops 25% of attempts', () => {
  near(rate(3000, (seed) => { const s = duel({ status: 'par' }, {}, seed); return has(use(s, 'a', 'tackle'), 'cant', { reason: 'paralysis' }) }), 0.25, 0.03)
})
test('sleep costs 1–3 turns, then the Pokémon wakes and acts', () => {
  const lost = new Set()
  for (let seed = 1; seed <= 80; seed++) {
    const s = duel({}, {}, seed)
    const a = findCombatant(s, 'a')
    inflictStatus(s, a, 'slp', [], null)
    let n = 0
    for (;;) {
      const ev = use(s, 'a', 'tackle')
      if (has(ev, 'move')) { assert.ok(has(ev, 'cure', { status: 'slp' })); break }
      assert.ok(has(ev, 'cant', { reason: 'sleep' }))
      n++
      assert.ok(n <= 3)
    }
    lost.add(n)
  }
  assert.deepEqual([...lost].sort(), [1, 2, 3])
})
test('freeze thaws 20% of attempts, a defrost move always thaws', () => {
  near(rate(3000, (seed) => has(use(duel({ status: 'frz' }, {}, seed), 'a', 'tackle'), 'move')), 0.2, 0.03)
  const s = duel({ status: 'frz' })
  const ev = use(s, 'a', 'flame-wheel')
  assert.ok(has(ev, 'move'))
  assert.equal(findCombatant(s, 'a').status, null)
})
test('confusion: 33% self-hit while it lasts, then it ends and the move goes through', () => {
  near(rate(3000, (seed) => { const s = duel({ volatile: { confusion: 4 } }, {}, seed); return has(use(s, 'a', 'tackle'), 'confusedHit') }), 0.33, 0.035)
  const s = duel({ volatile: { confusion: 1 } })
  const ev = use(s, 'a', 'tackle')
  assert.ok(has(ev, 'cure', { status: 'confusion' }) && has(ev, 'move'))
})
test('flinch skips the move', () => {
  const s = duel({ volatile: { flinch: 1 } })
  assert.ok(has(use(s, 'a', 'tackle'), 'cant', { reason: 'flinch' }))
})
test('protect: first use works, a second in a row 1/3, other moves reset the chain', () => {
  const s = duel()
  assert.ok(has(use(s, 'a', 'protect'), 'protect'))
  near(rate(2000, (seed) => { const t = duel({}, {}, seed); use(t, 'a', 'protect'); return has(use(t, 'a', 'protect'), 'protect') }), 1 / 3, 0.04)
  assert.equal(rate(60, (seed) => { const t = duel({}, {}, seed); use(t, 'a', 'protect'); use(t, 'a', 'tackle'); return has(use(t, 'a', 'protect'), 'protect') }), 1)
})
test('protect blocks moves that the Protect flag covers', () => {
  const s = duel({}, { volatile: { protect: 1 } })
  const ev = use(s, 'a', 'tackle')
  assert.ok(has(ev, 'miss', { reason: 'protect' }))
  assert.equal(findCombatant(s, 'b').hp, 200)
})
test('multi-hit: 2 / 3 / 4 / 5 hits at 37.5 / 37.5 / 12.5 / 12.5 %', () => {
  const count = { 2: 0, 3: 0, 4: 0, 5: 0 }
  const N = 4000
  for (let seed = 1; seed <= N; seed++) {
    const s = duel({}, { stats: { ...STATS, hp: 9999 } }, seed)
    const ev = use(s, 'a', 'bullet-seed')
    if (has(ev, 'miss')) continue
    const hits = ev.filter((e) => e.t === 'damage').length
    count[hits]++
  }
  const total = Object.values(count).reduce((a, b) => a + b, 0)
  near(count[2] / total, 0.375, 0.04)
  near(count[3] / total, 0.375, 0.04)
  near(count[4] / total, 0.125, 0.03)
  near(count[5] / total, 0.125, 0.03)
})
test('recoil is a third of the damage dealt', () => {
  const s = duel()
  const ev = use(s, 'a', 'double-edge')
  const d = dealt(ev, 'b')
  const rec = ev.find((e) => e.t === 'damage' && e.cause === 'recoil')
  assert.equal(rec.amount, Math.max(1, Math.round((d * 33) / 100)))
})
test('drain heals half of the damage', () => {
  const s = duel({ hp: 50 })
  const ev = use(s, 'a', 'giga-drain')
  const d = dealt(ev, 'b')
  const heal = ev.find((e) => e.t === 'heal')
  assert.equal(heal.amount, Math.max(1, Math.round(d / 2)))
  assert.equal(findCombatant(s, 'a').hp, 50 + heal.amount)
})
test('fixed damage: Seismic Toss deals the user level, but still respects immunity', () => {
  assert.equal(dealt(use(duel(), 'a', 'seismic-toss'), 'b'), 50)
  const s = duel({}, { types: ['ghost'] })
  assert.equal(dealt(use(s, 'a', 'seismic-toss'), 'b'), 0)
})
test('OHKO: fails against a higher level, otherwise hits 30 + level difference %', () => {
  assert.equal(dealt(use(duel({ level: 30 }), 'a', 'fissure'), 'b'), 0)
  const r = rate(3000, (seed) => { const s = duel({ level: 60 }, {}, seed); use(s, 'a', 'fissure'); return findCombatant(s, 'b').fainted })
  near(r, 0.4, 0.04)
})
test('no energy: the Pokémon uses Struggle for free, with a quarter-HP recoil', () => {
  const s = duel({ energy: 0 })
  const ev = use(s, 'a', 'tackle')
  assert.ok(has(ev, 'noEnergy'))
  assert.ok(has(ev, 'move', { move: 'struggle' }))
  assert.equal(findCombatant(s, 'a').energy, 0)
  assert.equal(ev.find((e) => e.cause === 'recoil').amount, 50)
  assert.ok(dealt(ev, 'b') > 0)
})
test('a melee move out of reach fails without spending energy', () => {
  const s = duel()
  findCombatant(s, 'b').pos = { lane: 1, col: 3 }
  const ev = use(s, 'a', 'tackle')
  assert.ok(has(ev, 'miss', { reason: 'outOfReach' }))
  assert.ok(!has(ev, 'move'))
  assert.equal(findCombatant(s, 'a').energy, 100)
})
test('status moves: paralysis, burn, immunities and stat boosts', () => {
  near(rate(2000, (seed) => has(use(duel({}, {}, seed), 'a', 'thunder-wave'), 'status', { status: 'par' })), 0.9, 0.04)
  assert.equal(rate(300, (seed) => has(use(duel({}, { types: ['electric'] }, seed), 'a', 'thunder-wave'), 'status')), 0)
  assert.equal(rate(300, (seed) => has(use(duel({}, { types: ['fire'] }, seed), 'a', 'will-o-wisp'), 'status')), 0)
  const s = duel()
  const ev = use(s, 'a', 'swords-dance')
  assert.ok(has(ev, 'boost', { uid: 'a', stat: 'atk', stages: 2 }))
  assert.equal(findCombatant(s, 'a').boosts.atk, 2)
})
test('a fainted target emits a faint event', () => {
  const s = duel({}, { hp: 1 })
  const ev = use(s, 'a', 'flamethrower')
  assert.ok(has(ev, 'faint', { uid: 'b' }))
  assert.equal(findCombatant(s, 'b').fainted, true)
})
