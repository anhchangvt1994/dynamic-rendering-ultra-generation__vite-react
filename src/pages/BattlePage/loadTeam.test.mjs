import test from 'node:test'
import assert from 'node:assert/strict'
import { averageLevel, fetchBuilds, membersToCombatants } from './loadTeam.mjs'
import { fetchDistinctLearnsets } from './learnsetLoader.mjs'

const build = (level) => ({ level, stats: [100, 60, 50, 70, 50, 90], iv: [31, 31, 31, 31, 31, 31], ev: [0, 0, 0, 0, 0, 0], nature: 0, ability: { name: 'static', hidden: false, slot: 1 }, moves: ['thunderbolt', 'tackle'] })
const basePeople = new Map([['u1', { speciesId: 25, nickname: 'Sparky' }], ['u2', { speciesId: 6 }], ['u3', { speciesId: 9 }]])
const baseBuilds = new Map([['u1', build(30)], ['u2', build(34)], ['u3', build(40)]])

test('empty teams, holes, and average level retain their established behavior', () => {
  assert.deepEqual(membersToCombatants([], basePeople, baseBuilds), [])
  const team = membersToCombatants(['u1', null, 'u3'], basePeople, baseBuilds)
  assert.deepEqual(team.map((c) => c.uid), ['u1', 'u3'])
  assert.equal(team[0].name, 'Sparky')
  assert.equal(averageLevel(membersToCombatants(['u1', 'u2'], basePeople, baseBuilds)), 32)
  assert.equal(averageLevel([]), 5)
})

test('active team preserves order and refuses a missing individual build instead of dropping it', () => {
  const ids = ['first', 'missing']
  const people = new Map([['first', { speciesId: 6 }], ['missing', { speciesId: 25 }]])
  const builds = new Map([['first', { level: 5, stats: [1, 2, 3, 4, 5, 6], iv: [1, 1, 1, 1, 1, 1], ev: [0, 0, 0, 0, 0, 0], nature: 0, moves: ['tackle'], ability: { name: 'blaze', hidden: false, slot: 1 } }]])
  assert.throws(() => membersToCombatants(ids, people, builds), /Không tải được build của #25/)
})

test('a build error names the Pokémon by nickname or species name, never by its id', () => {
  const people = new Map([['00000000-0000-4000-a000-000000abc004', { speciesId: 6 }], ['n', { speciesId: 25, nickname: 'Sparky' }]])
  const bad = (moves) => new Map([...people.keys()].map((id) => [id, { ...build(30), moves }]))
  const names = (id) => (id === 6 ? 'Charizard' : `#${id}`)
  assert.throws(() => membersToCombatants(['00000000-0000-4000-a000-000000abc004'], people, bad(['not-a-battle-move']), names), (e) => /Charizard/.test(e.message) && !/abc004/.test(e.message))
  assert.throws(() => membersToCombatants(['n'], people, bad(['not-a-battle-move']), names), (e) => /Sparky/.test(e.message) && !/^n:/.test(e.message))
})

test('a failed build fetch names the Pokémon, not its id', async () => {
  const people = new Map([['00000000-0000-4000-a000-000000abc004', { speciesId: 6 }]])
  const fail = async () => { throw new Error('network') }
  await assert.rejects(fetchBuilds(['00000000-0000-4000-a000-000000abc004'], people, fail, (id) => (id === 6 ? 'Charizard' : `#${id}`)), (e) => /Charizard/.test(e.message) && !/abc004/.test(e.message))
  const ok = await fetchBuilds(['u1'], new Map([['u1', { speciesId: 25 }]]), async (id) => ({ id }), (id) => `#${id}`)
  assert.deepEqual([...ok.keys()], ['u1'])
})

test('each carried Pokémon keeps its own look (palette, marks) for the field to draw', () => {
  const look = { v: 3, palette: 'ember', shift: [[10, 0, 0]], marks: { kind: 'spots', count: 4, seed: 7 } }
  const people = new Map([['u1', { speciesId: 25, appearance: look }], ['u2', { speciesId: 6 }]])
  const team = membersToCombatants(['u1', 'u2'], people, baseBuilds)
  assert.deepEqual(team[0].build.appearance, look)
  assert.equal(team[1].build.appearance, null)
})

test('distinct species learnsets are fetched once per species, attached to combatants, and retryable on failure', async () => {
  const calls = []
  let fail25 = true
  const fetchOne = async (sp) => {
    calls.push(sp)
    if (sp === 25 && fail25) throw new Error('network')
    return { learnset: [{ move: 'tackle', method: 'level-up', level: 1 }] }
  }
  const first = await fetchDistinctLearnsets([25, 6, 25], fetchOne)
  assert.deepEqual(calls.sort((a, b) => a - b), [6, 25])
  assert.equal(first.learnsets.get(25), null)
  assert.deepEqual(first.failed, [25])
  assert.equal(first.learnsets.get(6).length, 1)
  const people = new Map([['u1', { speciesId: 25 }], ['u2', { speciesId: 6 }]])
  const team = membersToCombatants(['u1', 'u2'], people, baseBuilds, (id) => `#${id}`, first.learnsets)
  assert.equal(team[0].build.battleLearnset, null)
  assert.equal(team[1].build.battleLearnset.length, 1)
  fail25 = false
  const retried = await fetchDistinctLearnsets(first.failed, fetchOne)
  assert.deepEqual(retried.failed, [])
  assert.equal(retried.learnsets.get(25).length, 1)
})


test('a held item reaches the combatant; an id the engine does not know is dropped, not fatal', () => {
  const people = new Map([['a', { speciesId: 25, heldItem: 'lifeorb' }], ['b', { speciesId: 6, heldItem: 'removed-item' }], ['c', { speciesId: 9 }]])
  const builds = new Map([['a', build(30)], ['b', build(30)], ['c', build(30)]])
  const out = membersToCombatants(['a', 'b', 'c'], people, builds)
  assert.deepEqual(out.map((c) => c.item), ['lifeorb', null, null])
})
