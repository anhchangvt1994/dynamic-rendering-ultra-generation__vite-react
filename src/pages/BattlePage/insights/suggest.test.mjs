import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from './analyze.mjs'
import { suggest } from './suggest.mjs'
import { suggestRolesFor } from '../auto/roles.mjs'

const mon = (uid, species, moves = [], extra = {}) => ({ uid, species, moves, ...extra })
const ctx = (over = {}) => ({ config: null, stock: {}, candidates: [], slots: 6, ...over })
const ofKind = (list, kind) => list.filter((s) => s.kind === kind)
const FRONT = { primary: 'tank', secondary: null }

test('a stocked type booster is offered to a member that attacks with that type and wears nothing', () => {
  const list = suggest([mon('a', 6, ['flamethrower'])], ctx({ stock: { charcoal: 1 } }))
  const item = ofKind(list, 'item')
  assert.equal(item.length, 1)
  assert.deepEqual(item[0].apply, { type: 'equip', uid: 'a', itemId: 'charcoal' })
  assert.deepEqual(item[0].undo, { type: 'equip', uid: 'a', itemId: null })
})

test('one stocked copy is offered to one wearer only, even when two members could use it', () => {
  const list = suggest([mon('a', 6, ['flamethrower']), mon('b', 6, ['flamethrower'])], ctx({ stock: { charcoal: 1 } }))
  assert.equal(ofKind(list, 'item').length, 1)
  const two = suggest([mon('a', 6, ['flamethrower']), mon('b', 6, ['flamethrower'])], ctx({ stock: { charcoal: 2 } }))
  assert.deepEqual(ofKind(two, 'item').map((s) => s.apply.uid).sort(), ['a', 'b'])
})

test('no item is offered when it is worn, out of stock, or of a type the member does not attack with', () => {
  const worn = suggest([mon('a', 6, ['flamethrower'], { item: 'leftovers' })], ctx({ stock: { charcoal: 1 } }))
  assert.equal(ofKind(worn, 'item').length, 0)
  const empty = suggest([mon('a', 6, ['flamethrower'])], ctx({ stock: { charcoal: 0 } }))
  assert.equal(ofKind(empty, 'item').length, 0)
  // Charizard is Fire/Flying but has no Flying attack, so a Flying booster does not fit
  const wrong = suggest([mon('a', 6, ['flamethrower'])], ctx({ stock: { sharpbeak: 1, magnet: 1 } }))
  assert.equal(ofKind(wrong, 'item').length, 0)
})

test('a team of only front-line roles is offered a carry role and undo restores the previous entry', () => {
  const config = { rolesByPokemon: { a: FRONT, b: { primary: 'support', secondary: null } } }
  const members = [
    mon('a', 143, ['body-slam'], { stats: { hp: 100, atk: 60, def: 100, spa: 40, spd: 100, spe: 30 } }),
    mon('b', 9, ['surf'], { stats: { hp: 80, atk: 60, def: 80, spa: 150, spd: 80, spe: 70 } }),
  ]
  const role = ofKind(suggest(members, ctx({ config })), 'role')
  assert.equal(role.length, 1)
  assert.equal(role[0].apply.uid, 'b')
  assert.equal(role[0].apply.next.primary, 'ranged')
  const changed = { rolesByPokemon: { ...config.rolesByPokemon, b: role[0].apply.next } }
  assert.equal(analyze(members, changed).roles.hasCarry, true)
  assert.deepEqual(role[0].undo, { type: 'role', uid: 'b', next: { primary: 'support', secondary: null } })
})

test('a one-member team is never told to add a front line or a carry role to its only member', () => {
  const missing = (list) => ofKind(list, 'role').filter((s) => s.params.reason !== 'disagree')
  assert.equal(missing(suggest([mon('a', 25, ['thunderbolt'])], ctx())).length, 0)
  assert.equal(missing(suggest([mon('a', 143, ['body-slam'])], ctx({ config: { rolesByPokemon: { a: { primary: 'brawler', secondary: null } } } }))).length, 0)
})

test('a team without any front line is offered a tank for its bulkiest member', () => {
  const config = { rolesByPokemon: { a: { primary: 'brawler', secondary: null }, b: { primary: 'ranged', secondary: null } } }
  const members = [
    mon('a', 143, ['body-slam'], { stats: { hp: 200, atk: 60, def: 150, spa: 40, spd: 150, spe: 30 } }),
    mon('b', 9, ['surf'], { stats: { hp: 60, atk: 60, def: 60, spa: 150, spd: 60, spe: 70 } }),
  ]
  const role = ofKind(suggest(members, ctx({ config })), 'role')
  assert.equal(role[0].apply.uid, 'a')
  assert.equal(role[0].apply.next.primary, 'tank')
})

test('a configured role that disagrees with the suggested one is a small, low-ranked role suggestion', () => {
  const stats = { hp: 160, atk: 110, def: 65, spa: 65, spd: 110, spe: 30 }
  const m = mon('a', 143, ['protect', 'recover', 'body-slam'], { stats })
  // b is configured as the role it would be suggested anyway, so only a disagrees
  const other = mon('b', 143, ['protect', 'recover', 'body-slam'], { stats })
  const config = { rolesByPokemon: { a: { primary: 'ranged', secondary: null }, b: { primary: 'tank', secondary: null } } }
  assert.equal(suggestRolesFor(other).primary, 'tank')
  const role = ofKind(suggest([m, other], ctx({ config })), 'role').find((s) => s.apply.uid === 'a')
  assert.ok(role, 'disagreement should be offered')
  assert.equal(role.apply.next.primary, suggestRolesFor(m).primary)
  assert.ok(role.gain < 1)
})

test('a swap is offered only from eligible candidates and only when it removes weak spots; apply and undo restore the exact list', () => {
  const charizard = mon('a', 6, ['flamethrower'])
  const blastoise = mon('c', 9, ['surf'])
  const none = suggest([charizard], ctx({ slots: 1, candidates: [] }))
  assert.equal(ofKind(none, 'swap').length, 0)
  const list = suggest([charizard], ctx({ slots: 1, candidates: [blastoise] }))
  const swap = ofKind(list, 'swap')
  assert.equal(swap.length, 1)
  assert.deepEqual(swap[0].apply, { type: 'team', members: ['c'] })
  assert.deepEqual(swap[0].undo, { type: 'team', members: ['a'] })
  assert.ok(swap[0].gain >= 1)
  assert.equal(list[0].kind, 'swap', 'the biggest gain ranks first')
})

test('a free slot proposes an addition that keeps every current member', () => {
  const swap = ofKind(suggest([mon('a', 6, ['flamethrower'])], ctx({ slots: 2, candidates: [mon('c', 9, ['surf'])] })), 'swap')
  assert.deepEqual(swap[0].apply, { type: 'team', members: ['a', 'c'] })
})

test('a candidate that is already in the team is never suggested', () => {
  const a = mon('a', 6, ['flamethrower'])
  assert.equal(ofKind(suggest([a], ctx({ slots: 2, candidates: [a] })), 'swap').length, 0)
})

test('at most three suggestions come back, with at most one swap and one role', () => {
  const members = [mon('a', 6, ['flamethrower']), mon('b', 9, ['surf'])]
  const candidates = [mon('c', 25, ['thunderbolt']), mon('d', 143, ['body-slam']), mon('e', 65, ['psychic'])]
  const list = suggest(members, ctx({ slots: 2, stock: { charcoal: 1, mysticwater: 1, leftovers: 1 }, candidates }))
  assert.ok(list.length <= 3)
  assert.ok(ofKind(list, 'swap').length <= 1)
  assert.ok(ofKind(list, 'role').length <= 1)
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].gain >= list[i].gain)
})

test('an empty team and a one-member team without anything to offer give an empty list, not an error', () => {
  assert.deepEqual(suggest([], ctx()), [])
  assert.doesNotThrow(() => suggest([mon('a', 999999, [])], ctx({ stock: { charcoal: 1 } })))
})
