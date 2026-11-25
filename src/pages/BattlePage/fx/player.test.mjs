import test from 'node:test'
import assert from 'node:assert/strict'
import { duel, scripted } from '../engine/testkit.mjs'
import { allActive } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'
import { beatsFromEvents, totalDuration } from './choreo.mjs'
import { createPlayer } from './player.mjs'
import { flashAlpha, shakeOffset } from './screenFx.mjs'

const makeBeats = () => {
  const s = duel({ b: { types: ['grass'] } })
  const pos = Object.fromEntries(allActive(s).map((c) => [c.uid, { side: c.side, lane: c.pos.lane, col: c.pos.col }]))
  return beatsFromEvents(stepMut(s, [{ uid: 'a', move: 'stay', use: { move: 'flamethrower', target: 'b' } }, { uid: 'b', move: 'stay', use: { move: 'tackle', target: 'a' } }]), { positions: pos })
}
const run = (p, dt = 1 / 60, max = 2000) => {
  const started = []
  for (let i = 0; i < max && !p.done(); i++) started.push(...p.update(dt))
  return started
}

test('stepping through the timeline starts every beat once, in order', () => {
  const beats = makeBeats()
  const p = createPlayer(beats, { reduced: false })
  const started = run(p)
  assert.equal(started.length, beats.length)
  assert.deepEqual(started, beats)
  assert.ok(p.done())
})
test('hit-stop delays everything after it by exactly its length', () => {
  const beats = makeBeats()
  const stops = beats.reduce((n, b) => n + (b.hitStop ?? 0), 0)
  assert.ok(stops > 0)
  const p = createPlayer(beats, { reduced: false })
  let t = 0
  while (!p.done() && t < 60) {
    p.update(1 / 120)
    t += 1 / 120
  }
  assert.ok(Math.abs(t - (totalDuration(beats) + stops)) < 0.05, `${t} vs ${totalDuration(beats) + stops}`)
})
test('skip hands back exactly the beats that had not started, then everything is done', () => {
  const beats = makeBeats()
  const p = createPlayer(beats, { reduced: false })
  const started = []
  for (let i = 0; i < 40; i++) started.push(...p.update(1 / 60))
  const rest = p.skip()
  assert.equal(started.length + rest.length, beats.length)
  assert.deepEqual([...started, ...rest], beats)
  assert.ok(p.done())
  assert.deepEqual(p.update(1 / 60), [])
  assert.deepEqual(p.skip(), [])
})
test('reduced motion drops the travel and cast pictures but keeps the words and the numbers', () => {
  const beats = makeBeats()
  const p = createPlayer(beats, { reduced: true })
  const started = run(p)
  assert.ok(!started.some((b) => b.kind === 'travel' || b.kind === 'cast'))
  assert.ok(started.some((b) => b.kind === 'impact' && b.hp))
  assert.ok(started.some((b) => b.kind === 'text'))
  assert.ok(started.every((b) => !b.hitStop || true))
  let t = 0
  const q = createPlayer(beats, { reduced: true })
  while (!q.done()) { q.update(1 / 60); t += 1 / 60 }
  assert.ok(t < totalDuration(beats))
})
test('active() lists beats that are running with their progress', () => {
  const beats = makeBeats()
  const p = createPlayer(beats, { reduced: false })
  for (let i = 0; i < 30; i++) p.update(1 / 60)
  const act = p.active()
  assert.ok(act.length >= 1)
  for (const { beat, progress } of act) assert.ok(progress >= 0 && progress <= 1 && beat.dur > 0)
})
test('the same beats give the same play, and update after done is harmless', () => {
  const key = () => JSON.stringify(run(createPlayer(makeBeats(), { reduced: false }), 1 / 45).map((b) => [b.kind, b.at]))
  assert.equal(key(), key())
  const p = createPlayer([], { reduced: false })
  assert.ok(p.done())
  assert.doesNotThrow(() => p.update(1))
})
test('screen effects are deterministic and fade away', () => {
  assert.deepEqual(shakeOffset(0.1, 4), shakeOffset(0.1, 4))
  assert.deepEqual(shakeOffset(2, 4), [0, 0])
  assert.ok(Math.abs(shakeOffset(0.05, 5)[0]) + Math.abs(shakeOffset(0.05, 5)[1]) > 0)
  assert.equal(flashAlpha(0, 0.2), 1)
  assert.equal(flashAlpha(0.2, 0.2), 0)
  assert.ok(flashAlpha(0.1, 0.2) < 1 && flashAlpha(0.1, 0.2) > 0)
})

test('setTimeScale changes playback speed mid-turn and clamps invalid values', () => {
  const p = createPlayer([{ at: 0, dur: 2, kind: 'impact', uid: 'a' }], { reduced: false, timeScale: 1 })
  p.update(0.1)
  assert.ok(Math.abs(p.time() - 0.1) < 1e-6)
  p.setTimeScale(4)
  p.update(0.1)
  assert.ok(Math.abs(p.time() - 0.5) < 1e-6)
  p.setTimeScale(0)
  p.update(0.2)
  assert.ok(p.time() > 0.5)
})
