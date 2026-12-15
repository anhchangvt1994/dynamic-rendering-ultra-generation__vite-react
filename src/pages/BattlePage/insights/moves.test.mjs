import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from './analyze.mjs'
import { moveAdvice } from './moves.mjs'

const mon = (uid, species, moves = [], extra = {}) => ({ uid, species, moves, level: 30, ...extra })
const REF = {
  surf: { type: 'water', power: 90, damageClass: 'special' },
  'ice-beam': { type: 'ice', power: 90, damageClass: 'special' },
  earthquake: { type: 'ground', power: 100, damageClass: 'physical' },
  growl: { type: 'normal', power: null, damageClass: 'status' },
  tackle: { type: 'normal', power: 40, damageClass: 'physical' },
  'fixed-ice': { type: 'ice', power: 0, damageClass: 'special' },
}
const row = (move, method = 'level-up', level = 10) => ({ move, method, level })
const sets = (uid, learnset) => ({ [uid]: { learnset, moves: REF } })
const pikachu = () => mon('p', 25, ['thunderbolt'])
const analysisOf = (members) => analyze(members, null)

test('Pikachu with only Thunderbolt: the move that covers the most uncovered types wins', () => {
  // Thunderbolt is resisted by electric, grass, dragon and blocked by ground; Ice Beam beats grass, ground, dragon; Surf only ground
  const members = [pikachu()]
  const advice = moveAdvice(members, analysisOf(members), sets('p', [row('surf', 'level-up', 20), row('ice-beam', 'level-up', 25)]))
  assert.equal(advice.length, 1)
  assert.equal(advice[0].kind, 'move')
  assert.equal(advice[0].params.move, 'ice-beam')
  assert.deepEqual([...advice[0].params.covers].sort(), ['dragon', 'grass', 'ground'])
})

test('a move above the Pokémon level, or from a machine, egg or tutor, is never advised', () => {
  const members = [pikachu()]
  const a = moveAdvice(members, analysisOf(members), sets('p', [row('ice-beam', 'level-up', 45), row('earthquake', 'machine', 1), row('surf', 'egg', 1), row('ice-beam', 'tutor', 1)]))
  assert.deepEqual(a, [])
  const b = moveAdvice(members, analysisOf(members), sets('p', [row('ice-beam', 'level-up', 45), row('surf', 'level-up', 20)]))
  assert.equal(b[0].params.move, 'surf')
})

test('known moves, status moves and zero-power moves are skipped', () => {
  const members = [mon('p', 25, ['thunderbolt', 'ice-beam'])]
  const a = moveAdvice(members, analysisOf(members), sets('p', [row('ice-beam'), row('growl'), row('tackle'), row('fixed-ice')]))
  assert.deepEqual(a, [])
})

test('a member without a known level, missing learnset data or an empty team gets no advice and no error', () => {
  const members = [mon('p', 25, ['thunderbolt'], { level: undefined })]
  assert.deepEqual(moveAdvice(members, analysisOf(members), sets('p', [row('ice-beam')])), [])
  const ok = [pikachu()]
  assert.deepEqual(moveAdvice(ok, analysisOf(ok), {}), [])
  assert.deepEqual(moveAdvice(ok, analysisOf(ok), { p: null }), [])
  assert.deepEqual(moveAdvice([], analysisOf([]), {}), [])
})

test('one suggestion per member and at most two overall, most covering first', () => {
  const members = [mon('a', 25, ['thunderbolt']), mon('b', 25, ['thunderbolt']), mon('c', 25, ['thunderbolt'])]
  const learn = [row('surf'), row('ice-beam')]
  const advice = moveAdvice(members, analyze(members, null), { ...sets('a', learn), ...sets('b', learn), ...sets('c', learn) })
  assert.equal(advice.length, 2)
  assert.equal(new Set(advice.map((s) => s.params.uid)).size, advice.length)
  for (let i = 1; i < advice.length; i++) assert.ok(advice[i - 1].gain >= advice[i].gain)
})

test('known move objects are excluded and a changed team cannot use another member’s learnset', () => {
  const members = [mon('p', 25, ['thunderbolt', { id: 'ice-beam' }])]
  assert.deepEqual(moveAdvice(members, analysisOf(members), sets('p', [row('ice-beam')])), [])
  const switched = [mon('other', 25, ['thunderbolt'])]
  assert.deepEqual(moveAdvice(switched, analysisOf(switched), sets('p', [row('ice-beam')])), [])
})

test('equal coverage prefers higher power, then a deterministic move id', () => {
  const members = [pikachu()]
  const data = {
    p: {
      learnset: [row('ice-z'), row('ice-weak'), row('ice-a')],
      moves: {
        'ice-z': { type: 'ice', power: 90, damageClass: 'special' },
        'ice-weak': { type: 'ice', power: 40, damageClass: 'special' },
        'ice-a': { type: 'ice', power: 90, damageClass: 'special' },
      },
    },
  }
  assert.equal(moveAdvice(members, analysisOf(members), data)[0].params.move, 'ice-a')
  data.p.learnset.reverse()
  assert.equal(moveAdvice(members, analysisOf(members), data)[0].params.move, 'ice-a')
})

test('advice never carries an apply action: setting a move is not undoable', () => {
  const members = [pikachu()]
  const [s] = moveAdvice(members, analysisOf(members), sets('p', [row('ice-beam')]))
  assert.equal(s.apply, undefined)
  assert.equal(s.undo, undefined)
})
