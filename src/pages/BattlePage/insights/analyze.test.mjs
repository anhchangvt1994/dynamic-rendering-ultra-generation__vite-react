import test from 'node:test'
import assert from 'node:assert/strict'
import { TYPES, analyze } from './analyze.mjs'

const mon = (uid, species, moves = [], extra = {}) => ({ uid, species, moves, ...extra })
const sorted = (xs) => [...xs].sort()
const typesWhere = (map, want) => TYPES.filter((t) => map[t] === want)

test('there are the 18 types in chart order', () => {
  assert.equal(TYPES.length, 18)
  assert.equal(TYPES[0], 'normal')
  assert.equal(TYPES.at(-1), 'fairy')
})

test('a team that only attacks with Fire and Water hits exactly the types those two beat', () => {
  const a = analyze([mon('a', 6, ['flamethrower']), mon('b', 9, ['surf'])])
  assert.deepEqual(sorted(typesWhere(a.offence, 'strong')), sorted(['grass', 'ice', 'bug', 'steel', 'fire', 'ground', 'rock']))
  assert.deepEqual(sorted(typesWhere(a.offence, 'weak')), ['dragon', 'water'])
  assert.equal(typesWhere(a.offence, 'neutral').length, 18 - 7 - 2)
  assert.deepEqual(sorted(a.uncovered), ['dragon', 'water'])
})

test('a lone Water/Ground member is exposed to Grass (4x counts double) but a lone 2x weakness is only ok', () => {
  const quagsire = analyze([mon('q', 195, ['surf'])])
  assert.equal(quagsire.defence.grass.score, 2)
  assert.equal(quagsire.defence.grass.level, 'exposed')
  assert.ok(quagsire.exposed.includes('grass'))
  const pikachu = analyze([mon('p', 25, ['thunderbolt'])])
  assert.equal(pikachu.defence.ground.score, 1)
  assert.equal(pikachu.defence.ground.level, 'ok')
})

test('an immunity counts as two resists and two of them make a type solid', () => {
  const a = analyze([mon('a', 28, ['earthquake']), mon('b', 50, ['earthquake'])])
  assert.equal(a.defence.electric.score, -4)
  assert.equal(a.defence.electric.level, 'solid')
  assert.ok(a.solid.includes('electric'))
})

test('an empty team gives one empty finding and no crash', () => {
  const a = analyze([])
  assert.equal(a.size, 0)
  assert.deepEqual(a.findings.map((f) => f.id), ['empty'])
  assert.deepEqual(a.uncovered, [])
  assert.deepEqual(a.exposed, [])
})

test('members without attacking moves leave every type resisted and raise noAttacks', () => {
  const a = analyze([mon('a', 143, [])])
  assert.ok(a.findings.some((f) => f.id === 'noAttacks'))
  assert.equal(typesWhere(a.offence, 'weak').length, 18)
  assert.ok(Object.values(a.defence).every((d) => Number.isFinite(d.score)))
})

test('an unknown species and unknown move ids do not crash and count as no coverage', () => {
  const a = analyze([mon('x', 999999, ['not-a-move'])])
  assert.equal(a.size, 1)
  assert.ok(a.findings.some((f) => f.id === 'noAttacks'))
})

test('two front-line roles leave the team without a carry; configured roles beat suggestions', () => {
  const config = { rolesByPokemon: { a: { primary: 'tank', secondary: null }, b: { primary: 'support', secondary: null } } }
  const a = analyze([mon('a', 143, ['body-slam']), mon('b', 9, ['surf'])], config)
  assert.deepEqual(a.roles.byUid.a, { primary: 'tank', secondary: null })
  assert.equal(a.roles.hasFront, true)
  assert.equal(a.roles.hasCarry, false)
  assert.ok(a.findings.some((f) => f.id === 'noCarry'))
  assert.ok(!a.findings.some((f) => f.id === 'noFront'))
})

test('a member far below the team bulk is listed as thin only when the team has three or more', () => {
  const sturdy = { hp: 100, atk: 50, def: 100, spa: 50, spd: 100, spe: 50 }
  const frail = { hp: 20, atk: 50, def: 20, spa: 50, spd: 20, spe: 50 }
  const three = analyze([mon('a', 143, ['body-slam'], { stats: sturdy }), mon('b', 143, ['body-slam'], { stats: sturdy }), mon('c', 143, ['body-slam'], { stats: frail })])
  assert.deepEqual(three.thin, ['c'])
  assert.deepEqual(analyze([mon('a', 143, ['body-slam'], { stats: sturdy }), mon('c', 143, ['body-slam'], { stats: frail })]).thin, [])
})

test('stats may be given as an array in hp, atk, def, spa, spd, spe order', () => {
  const a = analyze([mon('a', 143, ['body-slam'], { stats: [100, 50, 100, 50, 100, 50] }), mon('b', 143, ['body-slam'], { stats: [100, 50, 100, 50, 100, 50] }), mon('c', 143, ['body-slam'], { stats: [20, 50, 20, 50, 20, 50] })])
  assert.deepEqual(a.thin, ['c'])
})

test('items are reported per member', () => {
  const a = analyze([mon('a', 6, ['flamethrower'], { item: 'charcoal' }), mon('b', 9, ['surf'])])
  assert.deepEqual(a.items, { a: 'charcoal', b: null })
})
