import test from 'node:test'
import assert from 'node:assert/strict'
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { makeCombatant } from '../engine/state.mjs'
import { usableMoves } from '../engine/teamAdapter.mjs'
import { proposeMovesets, pairedVerdict, moveSlots } from './moveAdvisor.mjs'

const brock = GYMS.find((g) => g.id === 'kanto-brock').id // rock/ground foes
const mon = (uid, species, types, moves, extra = {}) =>
  makeCombatant({
    uid, side: 0, species, level: 40, types, moves: usableMoves(moves), build: { moves: [...moves, null, null, null, null].slice(0, 4) },
    stats: { hp: 130, atk: 90, def: 85, spa: 95, spd: 85, spe: 90, ...extra.stats }, item: extra.item ?? null,
  })
const open = (...moves) => moves.map((move) => ({ move, reason: null }))
const locked = (move, reason) => ({ move, reason })
const ask = (team, options, roles) => proposeMovesets({ team, gymId: brock, options: new Map(Object.entries(options)), roles })
const variant = (list, kind) => list.find((v) => v.kind === kind)
const after = (list, kind, uid) => variant(list, kind).members.find((m) => m.uid === uid).after

test('a super effective move that can be set now replaces a useless one; moves that stay keep their slot', () => {
  const blastoise = mon('w', 9, ['water'], ['tackle', 'water-gun', 'bite', 'withdraw'])
  const list = ask([blastoise], { w: open('tackle', 'water-gun', 'bite', 'withdraw', 'surf', 'ice-beam') })
  const slots = after(list, 'attack', 'w')
  assert.equal(slots.length, 4)
  assert.ok(slots.includes('surf') && slots.includes('ice-beam'))
  for (const [i, move] of ['tackle', 'water-gun', 'bite', 'withdraw'].entries()) if (slots.includes(move)) assert.equal(slots[i], move)
  const { changes } = variant(list, 'attack').members[0]
  assert.ok(changes.length > 0)
  for (const c of changes) assert.deepEqual([slots[c.slot], blastoise.build.moves[c.slot]], [c.to, c.from])
  assert.deepEqual(variant(list, 'attack').team[0].moves.map((m) => m.id), slots, 'the simulated team carries the new set')
})

test('locked moves are never proposed; the best one is only named with what opens it', () => {
  const m = mon('w', 9, ['water'], ['tackle', 'water-gun', 'bite', 'withdraw'])
  const list = ask([m], { w: [...open('tackle', 'water-gun', 'bite', 'withdraw'), locked('surf', 'Cần TM Surf'), locked('splash', 'Cần cấp 99')] })
  for (const v of list) assert.ok(!v.members[0].after.includes('surf'))
  const any = list[0]?.members[0] ?? ask([m], { w: [...open('tackle', 'water-gun', 'bite', 'withdraw', 'aqua-tail'), locked('surf', 'Cần TM Surf')] })[0].members[0]
  assert.deepEqual(any.locked, { move: 'surf', reason: 'Cần TM Surf' })
})

test('raw power does not win: moves that recharge, faint the user or need a condition are not preferred', () => {
  const m = mon('n', 143, ['normal'], ['pound', 'growl', 'leer', 'tail-whip'], { stats: { atk: 110 } })
  const list = ask([m], { n: open('pound', 'growl', 'leer', 'tail-whip', 'explosion', 'focus-punch', 'last-resort', 'dream-eater', 'fissure', 'earthquake', 'brick-break', 'surf', 'body-slam') })
  const slots = after(list, 'attack', 'n')
  for (const bad of ['explosion', 'focus-punch', 'last-resort', 'dream-eater', 'fissure']) assert.ok(!slots.includes(bad), bad)
  assert.ok(slots.includes('earthquake'))
})

test('the role variant carries one status move of that role; items that lock or forbid it never do', () => {
  const moves = ['surf', 'ice-beam', 'tackle', 'bite']
  const options = { w: open(...moves, 'recover', 'protect', 'swords-dance', 'reflect', 'thunder-wave') }
  const status = (item, primary) => {
    const list = ask([mon('w', 9, ['water'], moves, { item })], options, { w: { primary, secondary: null } })
    return (variant(list, 'role')?.members[0].after ?? []).filter((id) => options.w.slice(4).some((r) => r.move === id))
  }
  assert.deepEqual(status(null, 'tank'), ['recover'])
  assert.deepEqual(status(null, 'support'), ['reflect'])
  assert.deepEqual(status(null, 'disruptor'), ['thunder-wave'])
  for (const item of ['choiceband', 'choicespecs', 'choicescarf', 'assaultvest']) assert.deepEqual(status(item, 'tank'), [], item)
})

test('range follows the role: a back-row Pokémon prefers a ranged move over an equal melee one', () => {
  const m = () => mon('f', 68, ['fighting'], ['pound', 'leer', 'growl', 'tail-whip'], { stats: { atk: 100, spa: 100 } })
  const pick = (primary) => ask([m()], { f: open('pound', 'leer', 'growl', 'tail-whip', 'brick-break', 'aura-sphere') }, { f: { primary, secondary: null } })
  const ranged = variant(pick('ranged'), 'attack').members[0]
  assert.equal(ranged.roleBefore, 'ranged')
  assert.ok(ranged.after.includes('aura-sphere'))
  assert.equal(ranged.changes.find((c) => c.to === 'aura-sphere').why.reach, true)
})

test('a weaker move of a type already carried never pushes out another type', () => {
  const snow = mon('i', 471, ['ice'], ['ice-beam', 'body-slam', 'crunch', 'iron-tail'])
  for (const gym of GYMS.slice(0, 12)) {
    const list = proposeMovesets({ team: [snow], gymId: gym.id, options: new Map([['i', open('ice-beam', 'body-slam', 'crunch', 'iron-tail', 'powder-snow', 'icy-wind', 'bite', 'headbutt')]]) })
    for (const v of list) for (const weak of ['powder-snow', 'icy-wind', 'bite', 'headbutt']) assert.ok(!v.members[0].after.includes(weak), `${gym.id}: ${weak}`)
  }
})

test('a conditional move is not kept just because it is already there', () => {
  const m = mon('n', 518, ['psychic', 'fairy'], ['last-resort', 'dream-eater', 'moonblast', 'psychic'])
  const slots = after(ask([m], { n: open('last-resort', 'dream-eater', 'moonblast', 'psychic', 'psybeam', 'charge-beam') }), 'attack', 'n')
  assert.deepEqual([...slots].sort(), ['charge-beam', 'moonblast', 'psybeam', 'psychic'])
})

test('moves that cost half the HP, lock in, or wait to be hit are never new suggestions', () => {
  const bad = ['steel-beam', 'mind-blown', 'raging-fury', 'shell-trap', 'metal-burst', 'comeuppance', 'bide', 'endeavor']
  const m = mon('t', 776, ['fire', 'dragon'], ['tackle', 'growl', 'leer', 'smokescreen'])
  for (const gym of GYMS.slice(0, 10)) {
    const list = proposeMovesets({ team: [m], gymId: gym.id, options: new Map([['t', open('tackle', 'growl', 'leer', 'smokescreen', ...bad, 'ember')]]) })
    for (const v of list) for (const id of bad) assert.ok(!v.members[0].after.includes(id), `${gym.id}: ${id}`)
  }
})

test('the attack set prefers any usable attack over a status move already carried', () => {
  const m = mon('b', 374, ['steel', 'psychic'], ['iron-defense', 'tackle', 'growl', 'metal-claw'])
  const slots = after(ask([m], { b: open('iron-defense', 'tackle', 'growl', 'metal-claw', 'iron-head', 'zen-headbutt') }), 'attack', 'b')
  assert.deepEqual([...slots].sort(), ['iron-head', 'metal-claw', 'tackle', 'zen-headbutt'])
})

test('a status move is only called fit for the role the Pokémon really ends up with', () => {
  const statuses = open('recover', 'protect', 'swords-dance', 'thunder-wave', 'reflect', 'will-o-wisp')
  for (const species of [449, 9, 26, 143, 6, 68, 113, 212]) for (const atk of [60, 110]) {
    const m = mon('s', species, ['normal'], ['tackle', 'growl', 'leer', 'tail-whip'], { stats: { atk, spa: 170 - atk } })
    for (const v of ask([m], { s: [...open('tackle', 'growl', 'leer', 'tail-whip', 'earthquake', 'surf', 'crunch'), ...statuses] }))
      for (const c of v.members[0].changes) if (c.why.status) assert.equal(c.why.role, v.members[0].roleAfter)
  }
})

test('a reason never claims a new attack type the set already had', () => {
  const m = mon('w', 9, ['water'], ['water-gun', 'bite', 'growl', 'leer'])
  const seen = {}
  for (const gym of GYMS.slice(0, 30)) {
    const [v] = proposeMovesets({ team: [m], gymId: gym.id, options: new Map([['w', open('water-gun', 'bite', 'growl', 'leer', 'surf', 'crunch', 'ice-beam')]]) })
    for (const c of v.members[0].changes) (seen[c.to] ??= []).push(c.why)
  }
  assert.ok(seen['ice-beam'].every((w) => w.newType === true))
  assert.ok(seen.crunch.every((w) => w.newType === false && w.stronger === true), 'stronger than Bite, the move of that type it had')
  assert.ok(seen.surf.every((w) => w.newType === false && w.stronger === true))
})

test('what a teammate already covers changes what the next one brings', () => {
  const ace = mon('a', 9, ['water'], ['surf', 'hydro-pump', 'aqua-tail', 'water-gun'], { stats: { spa: 220, atk: 220 } })
  const second = mon('b', 143, ['normal'], ['growl', 'withdraw', 'tail-whip', 'leer'])
  const b = open('growl', 'withdraw', 'tail-whip', 'leer', 'surf', 'earthquake', 'ice-beam', 'dark-pulse', 'brick-break', 'body-slam', 'thunderbolt', 'flamethrower', 'shadow-ball', 'energy-ball')
  const setOf = (gymId, team) => variant(proposeMovesets({ team, gymId, options: new Map([['a', open(...ace.build.moves)], ['b', b]]) }), 'attack').members.at(-1).after
  let differs = 0
  for (const gym of GYMS.slice(0, 40)) {
    const together = setOf(gym.id, [ace, second])
    assert.equal(new Set(together).size, 4, 'no duplicate move')
    if ([...together].sort().join() !== [...setOf(gym.id, [second])].sort().join()) differs++
  }
  assert.ok(differs > 0, 'the teammate was never taken into account')
})

test('nothing to improve gives the current set back once, unchanged; inputs are not mutated and the answer is stable', () => {
  const team = [mon('w', 9, ['water'], ['surf', 'ice-beam', 'earthquake', 'hydro-pump'])]
  const same = { w: open('surf', 'ice-beam', 'earthquake', 'hydro-pump', 'tail-whip', 'splash') }
  const kept = ask(team, same, { w: { primary: 'ranged', secondary: null } })
  assert.equal(kept.length, 1)
  assert.deepEqual(kept[0].members.map((m) => m.changes), [[]])
  const before = structuredClone(team)
  const options = { w: open('surf', 'ice-beam', 'earthquake', 'hydro-pump', 'recover') }
  const roles = { w: { primary: 'tank', secondary: null } }
  assert.deepEqual(ask(team, options, roles), ask(team, options, roles))
  assert.deepEqual(team, before)
})

test('a change says when the move it replaces could not be learned back now', () => {
  const m = mon('w', 9, ['water'], ['bubble', 'growl', 'leer', null])
  const list = ask([m], { w: [locked('bubble', 'Cần cấp 60'), ...open('growl', 'surf', 'ice-beam', 'earthquake', 'crunch')] })
  const lost = Object.fromEntries(variant(list, 'attack').members[0].changes.map((c) => [c.from, c.lost]))
  assert.deepEqual(lost, { bubble: 'Cần cấp 60', growl: null, leer: 'Loài này không học được', null: null })
})

test('slots come from the saved build, padded to four; a team without one uses the battle moves', () => {
  assert.deepEqual(moveSlots({ build: { moves: ['surf', null] } }), ['surf', null, null, null])
  assert.deepEqual(moveSlots({ moves: [{ id: 'surf' }] }), ['surf', null, null, null])
})

test('better or worse needs clear paired evidence; draws and timeouts are non-wins', () => {
  const base = Array(16).fill(1)
  const wins = (n) => base.map((x, i) => (i < n ? 0 : x))
  assert.deepEqual(pairedVerdict(base, wins(6)), { gain: 6, loss: 0, verdict: 'better' })
  assert.equal(pairedVerdict(base, wins(5)).verdict, 'unclear')
  assert.equal(pairedVerdict(wins(6), base).verdict, 'worse')
  assert.deepEqual(pairedVerdict(wins(9), wins(9)), { gain: 0, loss: 0, verdict: 'unclear' })
  assert.equal(pairedVerdict(['draw', 'timeout'], [1, 'draw']).gain, 0)
  assert.throws(() => pairedVerdict([0], [0, 1]), /length/i)
})

const general = (m, rows, roles) => proposeMovesets({ team: [m], gymId: null, options: new Map([[m.uid, rows]]), roles })

test('without a Gym the set is judged against every Gym, so one with broad coverage wins over a repeat of its own type', () => {
  const m = mon('w', 9, ['water'], ['tackle', 'water-gun', 'growl', 'withdraw'])
  const slots = after(general(m, open('tackle', 'water-gun', 'growl', 'withdraw', 'surf', 'ice-beam', 'earthquake', 'crunch', 'aqua-tail', 'waterfall')), 'attack', 'w')
  assert.deepEqual([...slots].sort(), ['crunch', 'earthquake', 'ice-beam', 'surf'])
})

test('without a Gym a Pokémon is still expected to fight in a team: redirecting counts for a saved tank', () => {
  const m = mon('t', 36, ['fairy'], ['pound', 'growl', 'sing', 'moonblast'])
  const rows = open('pound', 'growl', 'sing', 'moonblast', 'follow-me')
  assert.ok(after(general(m, rows, { t: { primary: 'tank', secondary: null } }), 'role', 't').includes('follow-me'))
})

test('without a Gym an already good set is still returned, unchanged, to name the locked move', () => {
  const m = mon('w', 9, ['water'], ['tackle', 'water-gun', 'bite', 'icy-wind'])
  const list = general(m, [...open('tackle', 'water-gun', 'bite', 'icy-wind'), locked('earthquake', 'Cần TM Earthquake')])
  assert.equal(list.length, 1)
  assert.deepEqual(list[0].members[0].changes, [])
  assert.deepEqual(list[0].members[0].locked, { move: 'earthquake', reason: 'Cần TM Earthquake' })
})
