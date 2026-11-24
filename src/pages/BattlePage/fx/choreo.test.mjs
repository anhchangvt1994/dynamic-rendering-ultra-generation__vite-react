import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { MOVES } from '../data/battle-data.mjs'
import { duel, scripted } from '../engine/testkit.mjs'
import { allActive } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'
import { HANDLED, IGNORED, MAX_TURN_SECONDS, beatsFromEvents, skipTo, textFor, totalDuration } from './choreo.mjs'
import { TYPES, effectFor, ramp } from './moveFx.mjs'
import { EFFECTS } from './registry.mjs'

const positionsOf = (s) => Object.fromEntries(allActive(s).map((c) => [c.uid, { side: c.side, lane: c.pos.lane, col: c.pos.col }]))
const play = (s, cmds = scripted(s)) => {
  const pos = positionsOf(s)
  const events = stepMut(s, cmds)
  return { events, beats: beatsFromEvents(events, { positions: pos }), pos }
}
const stay = (uid, use) => ({ uid, move: 'stay', use })

test('every event type the engine emits is either handled or deliberately ignored', () => {
  const dir = new URL('../engine', import.meta.url).pathname
  const seen = new Set()
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.mjs') || f.endsWith('.test.mjs') || f === 'testkit.mjs') continue
    for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/\{ t: '(\w+)'/g)) seen.add(m[1])
  }
  assert.ok(seen.size >= 25)
  for (const t of seen) assert.ok(HANDLED.has(t) || IGNORED.has(t), `${t} has no choreography`)
})
test('a damaging move is cast, travels, then impacts, in that order', () => {
  const s = duel({ b: { types: ['grass'] } })
  const { beats } = play(s, [stay('a', { move: 'flamethrower', target: 'b' }), stay('b', { move: 'tackle', target: 'a' })])
  const mine = beats.filter((b) => ['cast', 'travel', 'impact'].includes(b.kind) && b.uid === 'a')
  assert.deepEqual(mine.map((b) => b.kind), ['cast', 'travel', 'impact'])
  assert.ok(mine[0].at < mine[1].at && mine[1].at < mine[2].at)
  assert.equal(mine[2].target, 'b')
  assert.ok(mine[2].hp.delta < 0)
})
test('a status move has no impact', () => {
  const s = duel()
  const { beats } = play(s, [stay('a', { move: 'swords-dance', target: null }), stay('b', { move: 'swords-dance', target: null })])
  assert.ok(!beats.some((b) => b.kind === 'impact'))
  assert.ok(beats.some((b) => b.kind === 'boost' && b.uid === 'a'))
})
test('crits shake harder and are announced; effectiveness gets its own words', () => {
  const e = (crit, effectiveness) => beatsFromEvents([{ t: 'move', uid: 'a', move: 'flamethrower', targets: ['b'] }, { t: 'damage', uid: 'b', amount: 30, by: 'a', crit, effectiveness }], { positions: { a: { side: 0, lane: 1, col: 1 }, b: { side: 1, lane: 1, col: 1 } } })
  const normal = e(false, 1)
  const crit = e(true, 2)
  assert.ok(crit.find((b) => b.kind === 'impact').shake > normal.find((b) => b.kind === 'impact').shake)
  assert.ok(crit.find((b) => b.kind === 'impact').hitStop > normal.find((b) => b.kind === 'impact').hitStop)
  assert.ok(crit.some((b) => b.text === 'Chí mạng!'))
  assert.ok(crit.some((b) => /Rất hiệu quả/.test(b.text ?? '')))
  assert.ok(e(false, 0.5).some((b) => /Không hiệu quả/.test(b.text ?? '')))
  assert.ok(e(false, 0).some((b) => /Không có tác dụng/.test(b.text ?? '')))
  assert.ok(!normal.some((b) => b.kind === 'text' && /hiệu quả|Chí mạng/.test(b.text ?? '')))
})
test('a sidestep that dodges a straight shot is shown as a dodge to the side', () => {
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 50 } } })
  const { beats } = play(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, stay('b', { move: 'flamethrower', target: 'a' })])
  const miss = beats.find((b) => b.kind === 'miss')
  assert.equal(miss.reason, 'dodged')
  assert.equal(miss.dir, 'side')
  assert.ok(beats.some((b) => b.kind === 'travel' && b.uid === 'b'), 'the shot is still seen flying')
  assert.ok(beats.some((b) => b.kind === 'step' && b.uid === 'a'))
})
test("each Pokémon's step plays right before its own attack (S1: one action per Pokémon)", () => {
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 50 } } })
  const { beats } = play(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, { uid: 'b', move: 'left', use: { move: 'tackle', target: 'a' } }])
  const steps = beats.filter((b) => b.kind === 'step')
  const casts = beats.filter((b) => b.kind === 'cast')
  assert.equal(steps.length, 2)
  assert.ok(steps[0].at < casts[0].at && casts[0].at <= steps[1].at && steps[1].at < casts[1].at)
})
test('a turn with four Pokémon fits in twelve seconds', () => {
  const s = duel({ mode: '2v2', extraA: [{}], extraB: [{}] })
  stepMut(s, scripted(s))
  const { beats } = play(s)
  assert.ok(totalDuration(beats) <= MAX_TURN_SECONDS)
  const long = beatsFromEvents(Array.from({ length: 40 }, () => ({ t: 'damage', uid: 'b', amount: 5, by: 'a', effectiveness: 1 })), { positions: {} })
  assert.ok(totalDuration(long) <= MAX_TURN_SECONDS + 1e-9)
})
test('skipTo returns what is left to play', () => {
  const s = duel()
  const { beats } = play(s)
  const all = totalDuration(beats)
  assert.deepEqual(skipTo(beats, all), [])
  assert.equal(skipTo(beats, 0).length, beats.length)
  const mid = skipTo(beats, all / 2)
  assert.ok(mid.length > 0 && mid.length < beats.length)
})
test('the same events always give the same beats', () => {
  const run = () => { const s = duel({ seed: 9, mode: '2v2', extraA: [{}], extraB: [{}] }); return JSON.stringify(play(s).beats) }
  assert.equal(run(), run())
})
test('every type and spatial class has a look made of effects we ship, with a usable palette', () => {
  assert.equal(TYPES.length, 18)
  for (const type of TYPES) {
    for (const spatial of ['line', 'long', 'homing', 'area', 'melee', 'none']) {
      for (const cls of ['physical', 'special', 'status']) {
        const fx = effectFor({ type, spatial, cls })
        assert.ok(fx.palette.length >= 6 && fx.palette.every((c) => /^#[0-9a-f]{6}$/i.test(c)), `${type} palette`)
        for (const d of [fx.cast, fx.travel, fx.impact]) if (d) assert.ok(d.id in EFFECTS, `${type}/${spatial}: ${d.id}`)
        if (cls === 'status') assert.equal(fx.impact, null)
        if (['line', 'long', 'homing', 'area', 'melee'].includes(spatial)) assert.ok(fx.travel, `${type}/${spatial}`)
      }
    }
  }
  assert.equal(effectFor({ type: 'fire', spatial: 'area', cls: 'special' }).travel.anchor, 'target')
  assert.equal(effectFor({ type: 'fire', spatial: 'line', cls: 'special' }).travel.mode, 'lane')
  assert.equal(ramp('#e62829').length, 9)
})
test('every real move in the data resolves to a playable look', () => {
  for (const m of Object.values(MOVES)) {
    if (m.unsupported) continue
    const fx = effectFor(m)
    for (const d of [fx.cast, fx.travel, fx.impact]) if (d) assert.ok(d.id in EFFECTS, `${m.id}: ${d.id}`)
  }
})
test('the words are Vietnamese and name who acts', () => {
  const nameOf = (u) => ({ a: 'Pikachu' })[u] ?? u
  assert.equal(textFor({ t: 'move', uid: 'a', move: 'thunderbolt' }, { nameOf }), 'Pikachu dùng Thunderbolt!')
  assert.match(textFor({ t: 'noEnergy', uid: 'a' }, { nameOf }), /hết năng lượng/)
  assert.match(textFor({ t: 'miss', reason: 'dodged' }), /né sang bên/)
  assert.match(textFor({ t: 'over', winner: 0 }), /thắng/)
})

test('a shot that misses is marked so it can fly past; one that lands or is blocked is not', () => {
  const run = (reason) => beatsFromEvents([{ t: 'turn', n: 1 }, { t: 'move', uid: 'a', move: 'flamethrower', targets: ['b'] }, { t: 'miss', uid: 'a', target: 'b', reason }], { positions: { a: { side: 0, lane: 1, col: 1 }, b: { side: 1, lane: 1, col: 1 } } }).find((b) => b.kind === 'travel')
  assert.equal(run('accuracy').missed, true)
  assert.equal(run('dodged').missed, true)
  assert.equal(run('protect').missed, undefined)
})

test('a move that could not start (out of reach, nobody to hit) still shows its cast before the miss text', () => {
  const beats = beatsFromEvents([{ t: 'turn', n: 1 }, { t: 'miss', uid: 'a', target: 'b', reason: 'outOfReach', move: 'last-resort' }], { positions: { a: { side: 0, lane: 0, col: 1 }, b: { side: 1, lane: 0, col: 2 } } })
  const kinds = beats.map((b) => b.kind)
  assert.ok(kinds.indexOf('cast') >= 0 && kinds.indexOf('cast') < kinds.indexOf('miss'), kinds.join())
})

test('choreo tags every beat with the action index that produced it', async () => {
  const { actOf } = await import('./acts.mjs')
  const s = duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 50 } } })
  s.started = true
  const before = Object.fromEntries([['a', { side: 0, lane: 1, col: 0 }], ['b', { side: 1, lane: 1, col: 0 }]])
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'tackle', target: 'b' } }, { uid: 'b', use: { move: 'tackle', target: 'a' } }])
  const beats = beatsFromEvents(ev, { positions: before })
  const acts = actOf(ev)
  assert.ok(beats.every((b) => Number.isInteger(b.act)))
  const castA = beats.find((b) => b.kind === 'cast' && b.uid === 'a')
  const castB = beats.find((b) => b.kind === 'cast' && b.uid === 'b')
  assert.equal(castA.act, acts[ev.findIndex((e) => e.t === 'move' && e.uid === 'a')])
  assert.ok(castB.act > castA.act)
})

// --- S2 explanations ---
test('a missed shot on accuracy says the chance', () => {
  assert.match(textFor({ t: 'miss', uid: 'a', reason: 'accuracy', chance: 85 }), /85%/)
})
test('a boost line shows the real multiplier and its source', () => {
  const t = textFor({ t: 'boost', uid: 'a', stat: 'atk', stages: 1, factor: 1.5, source: { kind: 'move', id: 'swords-dance' } }, { nameOf: () => 'Pikachu' })
  assert.match(t, /×1\.5/)
  assert.match(t, /Swords Dance/)
})
test('a terrain heal names the terrain', () => {
  assert.match(textFor({ t: 'heal', uid: 'a', amount: 12, cause: 'grassy', source: { kind: 'terrain', id: 'grassy' } }, { nameOf: () => 'Pikachu' }), /Grassy Terrain/)
})
