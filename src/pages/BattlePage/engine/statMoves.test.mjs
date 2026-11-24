import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { HANDLED } from './handled.mjs'
import { A, B, duel, has, use } from './testkit.mjs'
import { createBattle, makeCombatant } from './state.mjs'
import { legalCommands, stepMut } from './turn.mjs'
import { energyCost } from './constants.mjs'

test('Clear Smog resets every stage of the target it hits', () => {
  const s = duel()
  B(s).boosts.atk = 3
  B(s).boosts.eva = -2
  const ev = use(s, 'a', 'clear-smog')
  assert.ok(Object.values(B(s).boosts).every((n) => n === 0))
  assert.ok(ev.some((e) => e.t === 'boost' && e.uid === 'b' && e.source?.id === 'clear-smog'))
})
test('Spectral Thief steals positive stages before dealing damage (the stolen attack boost counts)', () => {
  // Ghost cannot touch the testkit's Normal type: fight a Psychic
  const plain = duel({ b: { types: ['psychic'] } })
  const base = use(plain, 'a', 'spectral-thief').filter((e) => e.t === 'damage' && e.uid === 'b').reduce((n, e) => n + e.amount, 0)
  const s = duel({ b: { types: ['psychic'] } })
  B(s).boosts.atk = 2
  B(s).boosts.def = -1
  const ev = use(s, 'a', 'spectral-thief')
  assert.equal(A(s).boosts.atk, 2)
  assert.equal(B(s).boosts.atk, 0)
  assert.equal(B(s).boosts.def, -1, 'drops are not stolen')
  const boostAt = ev.findIndex((e) => e.t === 'boost' && e.uid === 'a')
  const hitAt = ev.findIndex((e) => e.t === 'damage' && e.uid === 'b')
  assert.ok(boostAt >= 0 && boostAt < hitAt)
  const stolen = ev.filter((e) => e.t === 'damage' && e.uid === 'b').reduce((n, e) => n + e.amount, 0)
  assert.ok(stolen > base, `${stolen} > ${base}`)
})

const NAMED = 'power-swap guard-swap heart-swap speed-swap power-split guard-split power-trick psych-up topsy-turvy haze belly-drum strength-sap skill-swap role-play simple-beam worry-seed gastro-acid trick switcheroo entrainment clear-smog spectral-thief'.split(' ')
const statLike = (m) =>
  ['boosts', 'selfBoosts', 'copyBoosts', 'pseudoWeather', 'sideCondition', 'weather', 'terrain'].some((k) => m.effect?.[k] !== undefined) ||
  (m.secondary ?? []).some((s) => s.boosts || s.self)
const SHOWN = new Set(['boost', 'field', 'weather', 'terrain', 'volatile', 'status', 'ability', 'item', 'fail', 'immune'])

test('every move whose data changes stats, the field, abilities or items shows what it did', () => {
  const ids = Object.keys(MOVES).filter((id) => NAMED.includes(id) || statLike(MOVES[id]))
  const mv = (id) => ({ id, energyCost: energyCost(MOVES[id].pp) })
  const silent = []
  for (const id of ids) {
    let shown = false
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const a = [makeCombatant({ uid: 'a', side: 0, species: 25, level: 50, types: ['normal'], stats: { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }, moves: [mv(id)], item: 'leftovers', ability: 'static' })]
      const b = [makeCombatant({ uid: 'b', side: 1, species: 25, level: 50, types: ['normal'], stats: { hp: 400, atk: 100, def: 100, spa: 120, spd: 100, spe: 50 }, moves: [mv('tackle')], item: 'sitrusberry', ability: 'intimidate', boosts: { atk: 1, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 } })]
      const s = createBattle({ seed, mode: '1v1', sides: [{ name: 'A', team: a }, { name: 'B', team: b }], terrain: 'grass' })
      const l = legalCommands(s, 'a')
      const u = l.uses.find((x) => x.move === id)
      if (!u) continue
      // a two-turn move (Geomancy…) shows its effect on the second turn
      let ev = stepMut(s, [{ uid: 'a', use: u }, { uid: 'b' }])
      if (!s.over && legalCommands(s, 'a').fixed) ev = [...ev, ...stepMut(s, [{ uid: 'a', use: legalCommands(s, 'a').uses[0] }, { uid: 'b' }])]
      if (ev.some((e) => e.uid === 'a' && e.t === 'move' && e.move === id) && ev.some((e) => SHOWN.has(e.t) && (e.t !== 'boost' || e.source?.kind !== 'ability'))) { shown = true; break }
    }
    if (!shown && !HANDLED.includes(id)) silent.push(id)
  }
  assert.deepEqual(silent, [])
})

// --- final review fixes ---
import { findCombatant } from './state.mjs'
test('Quash moves a target that has not acted yet to the end of the turn', () => {
  const s = duel({ mode: '2v2', extraA: [{}], extraB: [{}], a: { stats: { spe: 300 }, moves: [{ id: 'quash', energyCost: 10 }] } })
  s.started = true
  findCombatant(s, 'b').stats.spe = 200
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'quash', target: 'b' } }, { uid: 'a2' }, { uid: 'b', use: { move: 'tackle', target: 'a' } }, { uid: 'b2' }])
  assert.ok(!ev.some((e) => e.t === 'fail' && e.reason === 'quash'))
})
test('After You lets the ally act right after the user', () => {
  const s = duel({ mode: '2v2', extraA: [{ stats: { spe: 10 } }], extraB: [{}], a: { stats: { spe: 300 }, moves: [{ id: 'after-you', energyCost: 10 }] } })
  s.started = true
  const ay = legalCommands(s, 'a').uses.find((u) => u.move === 'after-you')
  const ev = stepMut(s, [{ uid: 'a', use: ay }, { uid: 'a2', use: { move: 'tackle', target: 'b' } }, { uid: 'b' }, { uid: 'b2' }])
  assert.ok(!ev.some((e) => e.t === 'fail' && e.reason === 'nofriend'))
  const order = ev.filter((e) => (e.t === 'move' || e.t === 'miss') && e.uid !== 'a').map((e) => e.uid)
  assert.equal(order[0], 'a2')
})
test('a locked move (Outrage) costs nothing on its follow-up turns, so a step never turns it into Struggle', () => {
  const s = duel({ a: { moves: [{ id: 'outrage', energyCost: 25 }] } })
  s.started = true
  A(s).volatile.locked = { move: 'outrage', turns: 2 }
  A(s).energy = 25
  const ev = stepMut(s, [{ uid: 'a', move: 'left', use: legalCommands(s, 'a').uses[0] }, { uid: 'b' }])
  assert.ok(!has(ev, 'noEnergy', { uid: 'a' }))
  assert.ok(has(ev, 'move', { uid: 'a', move: 'outrage' }))
})
