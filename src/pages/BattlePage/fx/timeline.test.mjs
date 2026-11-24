import test from 'node:test'
import assert from 'node:assert/strict'
import { bannersOf, jobsOf, lookOf } from './timeline.mjs'

const beats = [
  { at: 0, dur: 0.5, kind: 'cast', uid: 'a', move: 'flamethrower', type: 'fire', cell: { side: 0, lane: 1, col: 1 }, fx: {} },
  { at: 0.5, dur: 0.55, kind: 'travel', uid: 'a', target: 'b', fx: {}, type: 'fire' },
  { at: 1.05, dur: 0.55, kind: 'impact', uid: 'a', target: 'b', fx: {}, type: 'fire' },
  { at: 1.7, dur: 0.7, kind: 'status', uid: 'b', status: 'brn', fx: {} },
  { at: 2.4, dur: 0.7, kind: 'heal', uid: 'a', fx: {} },
  { at: 3.1, dur: 0.7, kind: 'boost', uid: 'a', stages: -1, fx: {} },
  { at: 3.8, dur: 0.3, kind: 'text', text: 'x' },
]

test('cast, travel and impact of one move share its look', () => {
  const jobs = jobsOf(beats)
  assert.deepEqual(jobs.slice(0, 3).map((j) => [j.phase, j.look.id]), [['cast', 'flamethrower'], ['travel', 'flamethrower'], ['impact', 'flamethrower']])
})

test('status, heal and boost have their own auras and words do not draw', () => {
  const jobs = jobsOf(beats)
  assert.deepEqual(jobs.slice(3).map((j) => j.look.id), ['aura-brn', 'aura-heal', 'aura-down'])
  assert.equal(jobs.length, 6)
})

test('a beat with no known look draws nothing', () => {
  assert.equal(lookOf({ kind: 'status', status: 'nope' }), null)
  assert.ok(lookOf({ kind: 'cast', move: 'future-move' }))
})

test('a banner per move names the side, the Pokémon and the move', () => {
  const [b] = bannersOf(beats, (u) => `mon-${u}`, (m) => m.toUpperCase(), () => 6)
  assert.deepEqual([b.side, b.name, b.moveName, b.species, b.at], [0, 'mon-a', 'FLAMETHROWER', 6, 0])
  assert.equal(bannersOf(beats, () => '', () => '', () => 1).length, 1)
})
