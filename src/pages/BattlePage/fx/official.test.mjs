// Every support move is checked against PokéAPI's official classification (move.official, built from pokeapi.co),
// never against its name: the engine must do what the games do, and the look must match that effect.
import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { team, battle } from '../ai/aikit.mjs'
import { useMove } from '../engine/move.mjs'
import { supportImpact } from './moveVisuals.mjs'

const ON_USER = new Set(['user', 'users-field', 'user-and-allies', 'user-or-ally', 'all-allies'])
const sorted = (o) => Object.fromEntries(Object.entries(o ?? {}).sort(([a], [b]) => a.localeCompare(b)))
const run = (id) => {
  for (let k = 1; k < 16; k++) {
    const s = battle({ a: team([150], 50, 0, k), b: team([143], 50, 1, k), seed: k * 7 })
    const u = s.sides[0].team[0], f = s.sides[1].team[0]
    u.hp = Math.floor(u.maxHp / 2)
    const ev = []
    useMove(s, u, id, f.uid, ev, { free: true })
    if (!ev.some((e) => e.t === 'miss')) return { s, u, f, ev }
  }
  return null
}

test('every move carries its official classification', () => {
  for (const m of Object.values(MOVES)) assert.ok(m.official?.category, m.id)
})

test('stat moves change exactly the official stats, on the official side', () => {
  const stat = Object.values(MOVES).filter((m) => m.official.category === 'net-good-stats' && m.official.stats)
  assert.ok(stat.length > 50)
  for (const m of stat) {
    const r = run(m.id)
    // two-turn moves (Geomancy) boost on the second turn; Rototiller and Flower Shield only touch Grass types
    if (!r || r.ev.some((e) => e.t === 'fail' || e.t === 'immune' || e.t === 'charge') || ['rototiller', 'flower-shield'].includes(m.id)) continue
    const who = ON_USER.has(m.official.target) ? r.u : r.f
    const got = Object.fromEntries(r.ev.filter((e) => e.t === 'boost' && e.uid === who.uid).map((e) => [e.stat, e.stages]))
    assert.deepEqual(sorted(got), sorted(m.official.stats), m.id)
  }
})

test('heal moves heal the user; field moves set a field effect', () => {
  for (const m of Object.values(MOVES).filter((x) => x.official.category === 'heal' && x.official.target === 'user')) {
    const r = run(m.id)
    assert.ok(r.ev.some((e) => ['heal', 'fail', 'cure'].includes(e.t)), m.id)
  }
  for (const m of Object.values(MOVES).filter((x) => x.official.category === 'field-effect')) {
    const r = run(m.id)
    assert.ok(r.ev.some((e) => ['field', 'fail', 'weather', 'terrain', 'volatile', 'protect'].includes(e.t)), m.id)
  }
})

test("damaging moves that change the user's own stats do it (Close Combat, Clanging Scales…)", () => {
  for (const m of Object.values(MOVES).filter((x) => x.official.category === 'damage-raise' && x.official.stats && (x.official.statChance === 0 || x.official.statChance === 100))) {
    const r = run(m.id)
    if (!r || !r.ev.some((e) => e.t === 'damage' && e.uid === r.f.uid)) continue
    const got = Object.fromEntries(r.ev.filter((e) => e.t === 'boost' && e.uid === r.u.uid).map((e) => [e.stat, e.stages]))
    assert.deepEqual(sorted(got), sorted(m.official.stats), m.id)
  }
})

test('the look follows the official effect: barriers, rising/sinking stats, mending HP', () => {
  assert.equal(supportImpact(MOVES.reflect), 'dome')
  assert.equal(supportImpact(MOVES['light-screen']), 'dome')
  assert.equal(supportImpact(MOVES.protect), 'dome')
  assert.equal(supportImpact(MOVES.recover), 'mend')
  assert.equal(supportImpact(MOVES['swords-dance']), 'rise')
  assert.equal(supportImpact(MOVES.growl), 'sink')
  for (const m of Object.values(MOVES).filter((x) => x.official.category === 'heal' && x.official.target === 'user')) assert.equal(supportImpact(m), 'mend', m.id)
})
