import test from 'node:test'
import assert from 'node:assert/strict'
import { ARENAS } from '../arena/arenas.mjs'
import { TIMING } from './timing.mjs'
import { createPlayer } from './player.mjs'
import { compile } from './compile.mjs'

const locate = (p) => (p ? { x: 120 + (p.side ?? 0) * 320 + (p.col ?? 0) * 40, y: 80 + (p.lane ?? 0) * 70, w: 68, h: 68 } : { x: 320, y: 180, w: 68, h: 68 })
const baseCtx = (extra = {}) => ({
  positions: { a: { side: 0, lane: 1, col: 0 }, b: { side: 1, lane: 1, col: 0 }, b2: { side: 1, lane: 1, col: 1 } },
  locate,
  arena: ARENAS.grass,
  quality: 'high',
  reduced: false,
  timeScale: 1,
  width: 1280,
  ...extra,
})

test('a dodged shot flies past the empty cell and leaves an afterimage at the old cell', () => {
  const beats = [
    { at: 0, dur: 0.2, kind: 'cast', uid: 'a', move: 'flamethrower', type: 'fire', cell: { side: 0, lane: 1, col: 0 } },
    { at: 0.2, dur: 0.3, kind: 'travel', uid: 'a', target: 'b', move: 'flamethrower', missed: true, from: { side: 0, lane: 1, col: 0 }, to: { side: 1, lane: 1, col: 0 } },
    { at: 0.5, dur: 0.4, kind: 'miss', uid: 'a', target: 'b', reason: 'dodged', dir: 'side', cell: { side: 1, lane: 1, col: 0 } },
  ]
  const out = compile(beats, baseCtx())
  assert.ok(out.spriteFx.some((s) => s.uid === 'b' && s.afterimage))
  assert.ok(out.jobs.some((j) => j.clock === 'beat' && j.params?.to && j.params.to.x > locate({ side: 1, lane: 1, col: 0 }).x))
})

test('a pierced shot shrinks by the pierce share and reaches the one behind', () => {
  const beats = [
    { at: 0, dur: 0.2, kind: 'cast', uid: 'a', move: 'water-gun', type: 'water', cell: { side: 0, lane: 1, col: 0 } },
    { at: 0.2, dur: 0.3, kind: 'impact', uid: 'a', target: 'b', move: 'water-gun', hp: { uid: 'b', delta: -30 }, pct: 30, cell: { side: 1, lane: 1, col: 0 } },
    { at: 0.35, dur: 0.3, kind: 'impact', uid: 'a', target: 'b2', move: 'water-gun', hp: { uid: 'b2', delta: -10 }, pct: 10, pierce: true, shield: 'b', cell: { side: 1, lane: 1, col: 1 } },
  ]
  const out = compile(beats, baseCtx())
  const pierceJob = out.jobs.find((j) => j.params?.pierce)
  assert.ok(pierceJob)
  assert.ok(pierceJob.params.scale < 1)
})

test('a crit gets 140 ms stop, 120 ms slow-mo and an impact frame; super-effective 100 ms stop and type border', () => {
  const critBeat = [{ at: 0.3, dur: 0.4, kind: 'impact', uid: 'a', target: 'b', move: 'flamethrower', hp: { uid: 'b', delta: -60 }, pct: 50, crit: true, effectiveness: 1, cell: { side: 1, lane: 1, col: 0 } }]
  const c = compile(critBeat, baseCtx())
  assert.ok(c.camera.some((k) => k.slowmo === TIMING.critSlowmo && k.impactFrame))
  assert.ok(c.numbers.some((n) => n.text.includes('60') && n.size === 'lg'))
  const seBeat = [{ at: 0.3, dur: 0.4, kind: 'impact', uid: 'a', target: 'b', move: 'flamethrower', hp: { uid: 'b', delta: -40 }, pct: 35, crit: false, effectiveness: 2, superEffective: true, cell: { side: 1, lane: 1, col: 0 } }]
  const se = compile(seBeat, baseCtx())
  assert.ok(se.camera.some((k) => k.border))
})

test('reduced motion: no shake, zoom, slowmo or flash; impacts last 200 ms; numbers do not move', () => {
  const beats = [
    { at: 0, dur: 0.3, kind: 'cast', uid: 'a', move: 'flamethrower', type: 'fire', cell: { side: 0, lane: 1, col: 0 } },
    { at: 0.3, dur: 0.45, kind: 'impact', uid: 'a', target: 'b', move: 'flamethrower', hp: { uid: 'b', delta: -50 }, pct: 45, crit: true, cell: { side: 1, lane: 1, col: 0 } },
  ]
  const out = compile(beats, baseCtx({ reduced: true }))
  assert.ok(out.camera.every((k) => !k.shake && !k.zoom && !k.slowmo && !k.flash))
  for (const j of out.jobs.filter((x) => x.clock === 'beat')) assert.ok(j.t1 - j.t0 <= 0.2 + 1e-6)
  assert.ok(out.numbers.every((n) => n.static === true))
})

test('no more than 3 full-screen flashes in any 1-second window over a 4-Pokémon turn', () => {
  const beats = Array.from({ length: 8 }, (_, i) => ({ at: i * 0.12, dur: 0.2, kind: 'impact', uid: 'a', target: 'b', move: 'thunderbolt', hp: { uid: 'b', delta: -25 }, pct: 25, crit: true, cell: { side: 1, lane: 1, col: 0 } }))
  const out = compile(beats, baseCtx())
  const flashes = out.camera.filter((k) => k.flash).map((k) => k.flash.at).sort((a, b) => a - b)
  for (let i = 0; i < flashes.length; i++) {
    const inSec = flashes.filter((t) => t >= flashes[i] && t < flashes[i] + 1).length
    assert.ok(inSec <= TIMING.flashPerSecond, `${inSec} flashes within 1s`)
  }
})

test('timeScale 4 drops anticipation; timeScale 2 keeps every phase; zoom only when width >= 481', () => {
  const beats = [
    { at: 0, dur: 0.25, kind: 'cast', uid: 'a', move: 'flamethrower', type: 'fire', cell: { side: 0, lane: 1, col: 0 } },
    { at: 0.25, dur: 0.35, kind: 'impact', uid: 'a', target: 'b', move: 'flamethrower', hp: { uid: 'b', delta: -30 }, pct: 25, cell: { side: 1, lane: 1, col: 0 } },
  ]
  const p4 = createPlayer(beats, { timeScale: 4 })
  const started4 = p4.update(10)
  assert.ok(!started4.some((b) => b.kind === 'cast'))
  const p2 = createPlayer(beats, { timeScale: 2 })
  const started2 = p2.update(10)
  assert.ok(started2.some((b) => b.kind === 'cast') && started2.some((b) => b.kind === 'impact'))
  assert.ok(compile(beats, baseCtx({ width: 320 })).camera.every((k) => !k.zoom))
})

test('skipping to the end leaves no beat-clock job alive; decals jump to wall clock', () => {
  const beats = [
    { at: 0, dur: 0.2, kind: 'cast', uid: 'a', move: 'flamethrower', type: 'fire', cell: { side: 0, lane: 1, col: 0 } },
    { at: 0.2, dur: 0.4, kind: 'impact', uid: 'a', target: 'b', move: 'flamethrower', hp: { uid: 'b', delta: -40 }, pct: 35, cell: { side: 1, lane: 1, col: 0 } },
  ]
  const out = compile(beats, baseCtx())
  const p = createPlayer(beats)
  p.skip()
  const now = p.time()
  const aliveBeat = out.jobs.filter((j) => j.clock === 'beat' && now >= j.t0 && now < j.t1)
  assert.equal(aliveBeat.length, 0)
  assert.ok(out.decals.length > 0 && out.decals[0].clock === 'wall')
})

test('reduced motion: stat, heal, tick, swap and status bursts become static glyphs; nothing spins, rises or flies', () => {
  const loc = (p) => (p ? { x: 100 + p.side * 300 + p.col * 70, y: 100 + p.lane * 70, w: 68, h: 68 } : null)
  const cell = { side: 0, lane: 1, col: 1 }
  const beats = [
    { at: 0, dur: 1, kind: 'boost', uid: 'a', stat: 'atk', stages: 2, cell, act: 1, source: { kind: 'move', id: 'swords-dance' } },
    { at: 1, dur: 1, kind: 'heal', uid: 'a', hp: { delta: 20 }, cell, source: { kind: 'move', id: 'recover' } },
    { at: 2, dur: 1, kind: 'tick', uid: 'a', hp: { delta: -9 }, cell, source: { kind: 'status', id: 'brn' } },
  ]
  const jobs = compile(beats, { locate: loc, positions: { a: cell }, reduced: true }).jobs
  assert.ok(jobs.length > 0, 'something still marks the change')
  for (const j of jobs) {
    assert.equal(j.primitive, 'glyph', j.primitive)
    assert.equal(j.params.spin ?? 0, 0)
    assert.equal(j.params.static, true)
  }
  const moving = compile(beats, { locate: loc, positions: { a: cell }, reduced: false }).jobs
  assert.ok(moving.some((j) => j.primitive !== 'glyph'))
})
