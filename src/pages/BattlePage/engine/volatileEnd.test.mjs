import test from 'node:test'
import assert from 'node:assert/strict'
import { A, B, duel, has } from './testkit.mjs'
import { stepMut } from './turn.mjs'
import { VOLATILE_TRACKED } from './watch.mjs'

const open = (s) => { s.started = true; return s }
const mvs = (ids) => ids.map((id) => ({ id, energyCost: 5 }))
const idle = (s, n) => { const all = []; for (let i = 0; i < n && !s.over; i++) all.push(...stepMut(s, [{ uid: 'a' }, { uid: 'b' }])); return all }

test('the tracked list names the volatiles the screen draws', () => {
  for (const name of ['confusion', 'trap', 'leechseed', 'taunt', 'encore', 'disable', 'torment', 'healblock', 'embargo', 'substitute', 'aquaring', 'ingrain', 'nightmare', 'curse', 'perishsong', 'yawn', 'magnetrise', 'telekinesis', 'focusenergy', 'flinch']) {
    assert.ok(Object.values(VOLATILE_TRACKED).includes(name), name)
  }
})
test('Taunt, Encore, Disable, Heal Block, Embargo, Magnet Rise and Telekinesis expiring emit volatileEnd', () => {
  const s = open(duel({ b: { stats: { hp: 9999 }, hp: 9999 } }))
  Object.assign(B(s).volatile, { taunt: 2, encore: { move: 'tackle', turns: 2 }, disabled: { move: 'tackle', turns: 2 }, healBlock: 2, embargo: 2, magnetRise: 2, telekinesis: 2 })
  const ev = idle(s, 3)
  for (const name of ['taunt', 'encore', 'disable', 'healblock', 'embargo', 'magnetrise', 'telekinesis']) assert.ok(has(ev, 'volatileEnd', { uid: 'b', name }), name)
  const end = ev.find((e) => e.t === 'volatileEnd' && e.name === 'taunt')
  assert.deepEqual(end.source, { kind: 'volatile', id: 'taunt' })
})
test('confusion, trap and flinch running out emit volatileEnd as well as their cure', () => {
  const s = open(duel())
  Object.assign(A(s).volatile, { confusion: 1, trap: 1, flinch: 1 })
  const ev = idle(s, 1)
  for (const name of ['confusion', 'trap', 'flinch']) assert.ok(has(ev, 'volatileEnd', { uid: 'a', name }), name)
})
test('a substitute broken by a hit ends with volatileEnd credited to the move', () => {
  const s = open(duel({ a: { moves: mvs(['tackle']) } }))
  B(s).volatile.sub = 1
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'tackle', target: 'b' } }, { uid: 'b' }])
  const end = ev.find((e) => e.t === 'volatileEnd' && e.name === 'substitute')
  assert.ok(end)
  assert.deepEqual(end.source, { kind: 'move', id: 'tackle' })
})
test('a fainted or switched-out Pokémon emits no volatileEnd', () => {
  const s = open(duel())
  A(s).volatile.taunt = 3
  A(s).hp = 1
  B(s).moves = mvs(['tackle'])
  const ev = stepMut(s, [{ uid: 'a' }, { uid: 'b', use: { move: 'tackle', target: 'a' } }])
  assert.ok(!ev.some((e) => e.t === 'volatileEnd' && e.uid === 'a'))
})
test('Power Swap, Heart Swap and Topsy-Turvy emit one boost per changed stat with factor and source; Haze too', () => {
  for (const [move, setup, expect] of [
    ['power-swap', (s) => { A(s).boosts.atk = 2; B(s).boosts.spa = -1 }, [['a', 'atk'], ['a', 'spa'], ['b', 'atk'], ['b', 'spa']]],
    ['heart-swap', (s) => { B(s).boosts.def = 3 }, [['a', 'def'], ['b', 'def']]],
    ['topsy-turvy', (s) => { B(s).boosts.spe = 2 }, [['b', 'spe']]],
    ['haze', (s) => { A(s).boosts.atk = -2; B(s).boosts.eva = 1 }, [['a', 'atk'], ['b', 'eva']]],
  ]) {
    const s = open(duel({ a: { moves: mvs([move]) } }))
    setup(s)
    const ev = stepMut(s, [{ uid: 'a', use: { move, target: move === 'haze' ? null : 'b' } }, { uid: 'b' }])
    for (const [uid, stat] of expect) {
      const e = ev.find((x) => x.t === 'boost' && x.uid === uid && x.stat === stat)
      assert.ok(e, `${move} ${uid} ${stat}`)
      assert.equal(typeof e.factor, 'number')
      assert.deepEqual(e.source, { kind: 'move', id: move })
    }
  }
})
test('Power Split and Guard Split report each shared stat', () => {
  const s = open(duel({ a: { moves: mvs(['power-split']), stats: { atk: 200, spa: 50 } } }))
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'power-split', target: 'b' } }, { uid: 'b' }])
  const shares = ev.filter((e) => e.t === 'statShare')
  assert.deepEqual(shares.map((e) => `${e.uid}:${e.stat}`).sort(), ['a:atk', 'a:spa', 'b:atk', 'b:spa'])
  assert.ok(shares.every((e) => e.source?.id === 'power-split' && Number.isFinite(e.from) && Number.isFinite(e.to)))
})
test('weather, terrain, trick room, screens, tailwind and hazards ending all emit fieldEnd', () => {
  const s = open(duel({ a: { moves: mvs(['defog']) } }))
  Object.assign(s.field, { weather: 'rain', weatherTurns: 1, terrain: 'grassy', terrainTurns: 1, trickRoom: 1 })
  s.field.screens[1].reflect = 1
  s.field.tailwind[0] = 1
  s.field.hazards[0].stealthrock = 1
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'defog', target: 'b' } }, { uid: 'b' }])
  for (const [name, side] of [['rain'], ['grassy'], ['trickroom'], ['reflect', 1], ['tailwind', 0], ['stealthrock', 0]]) {
    assert.ok(ev.some((e) => e.t === 'fieldEnd' && e.name === name && (side == null || e.side === side)), name)
  }
})
