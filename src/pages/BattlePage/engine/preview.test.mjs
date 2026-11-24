import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { A, B, dealt, duel, rate, use } from './testkit.mjs'
import { incoming, initiative, previewMove, statusChips, threatLanes } from './preview.mjs'

const P = (s, move, dir = 'stay', target = 'b') => previewMove(s, 'a', { move, target }, dir)

test('the damage range holds every real roll, and the numbers come from the engine', () => {
  const s = duel({ a: { types: ['fire'] }, b: { types: ['grass'] } })
  const p = P(s, 'flamethrower')
  assert.equal(p.power, 90)
  assert.equal(p.effectiveness, 2)
  assert.equal(p.stab, true)
  assert.ok(p.expected.min > 0 && p.expected.max > p.expected.min)
  for (let seed = 1; seed <= 200; seed++) {
    const t = duel({ a: { types: ['fire'] }, b: { types: ['grass'], hp: 9999, stats: { hp: 9999 } }, seed })
    const d = dealt(use(t, 'a', 'flamethrower'), 'b')
    const crit = d > p.expected.max
    assert.ok((d >= p.expected.min && d <= p.expected.max) || crit, `${d} not in ${p.expected.min}..${p.expected.max}`)
  }
})
test('stepping back weakens and steps forward strengthens, within the caps', () => {
  const s = duel()
  const stay = P(s, 'flamethrower', 'stay')
  const back = P(s, 'flamethrower', 'down')
  const fwd = P(s, 'flamethrower', 'up')
  assert.ok(back.dmgFactor < stay.dmgFactor && back.accFactor <= stay.accFactor)
  assert.ok(fwd.dmgFactor >= stay.dmgFactor && fwd.dmgFactor <= 1.15 + 1e-3)
  assert.ok(back.dmgFactor >= 0.85 - 1e-3)
  assert.ok(back.expected.max < stay.expected.max)
})
test('melee reach, energy and the step cost', () => {
  const s = duel()
  B(s).pos = { lane: 1, col: 1 }
  A(s).pos = { lane: 1, col: 0 }
  assert.equal(P(s, 'tackle').outOfReach, false)
  // S1: reach is judged from the cells at the start of the turn, so this Pokémon's own step never changes it
  assert.equal(P(s, 'tackle', 'down').outOfReach, false)
  A(s).pos = { lane: 1, col: 2 }
  B(s).pos = { lane: 1, col: 2 }
  const out = P(s, 'tackle', 'up')
  assert.equal(out.outOfReach, true)
  assert.match(out.note, /tầm/i)
  const near = duel()
  assert.equal(P(near, 'tackle').outOfReach, false)
  const p = P(near, 'flamethrower', 'left')
  assert.equal(p.energyAfter, near.sides[0].team[0].energy - p.energyCost - 20)
  A(near).energy = 25
  assert.equal(P(near, 'hyper-beam', 'left').affordable, false)
  assert.equal(P(near, 'hyper-beam', 'stay').affordable, true)
})
test('status moves have no damage range; fixed damage and multi-hit are reported', () => {
  const s = duel()
  assert.equal(P(s, 'thunder-wave').expected, null)
  const f = P(s, 'seismic-toss')
  assert.deepEqual(f.expected, { min: 50, max: 50 })
  const m = P(s, 'bullet-seed')
  assert.deepEqual(m.hits, [2, 5])
  assert.ok(m.expected.max >= m.expected.min * 2)
  assert.equal(P(s, 'earthquake', 'stay', 'b').effectiveness, 1)
})
test('accuracy reflects stages and the grid; a move the engine plays by id is not labelled unsupported', () => {
  const s = duel()
  const base = P(s, 'flamethrower')
  assert.ok(Math.abs(base.accuracy - 100 * base.accFactor) <= 1)
  A(s).boosts.acc = 1
  assert.ok(Math.abs(P(s, 'flamethrower').accuracy - base.accuracy * (4 / 3)) <= 2)
  assert.equal(P(s, 'aerial-ace').accuracy, true)
  assert.equal(P(s, 'explosion').unsupported, false)
  assert.equal(P(s, 'belly-drum').unsupported, false)
})
test('incoming: stepping aside makes straight shots miss, standing still does not', () => {
  const s = duel({ a: { stats: { spe: 150 } } })
  const stay = incoming(s, 'a', 'stay')
  assert.ok(stay.threats.length > 0)
  assert.equal(stay.dodged, false)
  assert.equal(incoming(s, 'a', 'left').dodged, true)
  assert.equal(incoming(s, 'a', 'up').dodged, false, 'moving toward the net keeps the lane')
  assert.deepEqual(threatLanes(s, 0), [1])
  const none = duel({ b: { moves: [{ id: 'tackle', energyCost: 8 }] } })
  assert.deepEqual(threatLanes(none, 0), [])
})
test('initiative: speed, priority and Trick Room', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  const i = initiative(s)
  assert.deepEqual(i.order, ['a', 'b'])
  assert.match(i.reasons.a, /nhanh hơn/i)
  const p = initiative(s, { a: 'tackle', b: 'quick-attack' })
  assert.deepEqual(p.order, ['b', 'a'])
  assert.match(p.reasons.b, /ưu tiên/i)
  s.field.trickRoom = 3
  assert.deepEqual(initiative(s).order, ['b', 'a'])
  assert.match(initiative(s).reasons.b, /trick room/i)
  const tie = initiative(duel({ a: { stats: { spe: 100 } }, b: { stats: { spe: 100 } } }))
  assert.match(tie.reasons.a, /bằng nhau/i)
})
test('status chips list buffs, debuffs and conditions', () => {
  const s = duel()
  A(s).boosts.atk = 2
  A(s).boosts.spe = -1
  A(s).statuses.brn = 4
  A(s).volatile.leechSeed = 'b'
  A(s).volatile.confusion = 2
  const chips = statusChips(A(s))
  assert.ok(chips.some((c) => c.kind === 'buff' && /Công \+2/.test(c.label)))
  assert.ok(chips.some((c) => c.kind === 'debuff' && /Tốc độ −1/.test(c.label)))
  assert.ok(chips.some((c) => c.kind === 'status' && /Bỏng/.test(c.label)))
  assert.ok(chips.some((c) => /Rối loạn/.test(c.label)))
  assert.ok(chips.some((c) => /hạt/i.test(c.label)))
  assert.deepEqual(statusChips(B(s)), [])
  assert.ok(rate && MOVES)
})

// --- S1 ---
import { calcDamage, getMove } from './move.mjs'
import { spatialFactors } from './grid.mjs'
import { legalCommands, stepMut } from './turn.mjs'

test('incoming: stepping out of the lane dodges only when this Pokémon acts first', () => {
  const fast = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  assert.equal(incoming(fast, 'a', 'left').dodged, true)
  assert.equal(incoming(fast, 'a', 'left').actsFirst, true)
  const slow = duel({ a: { stats: { spe: 100 } }, b: { stats: { spe: 150 } } })
  assert.equal(incoming(slow, 'a', 'left').dodged, false)
  assert.equal(incoming(slow, 'a', 'left').actsFirst, false)
})
test('incoming.worst is the max over every legal foe move into the destination cell', () => {
  const s = duel()
  const w = incoming(s, 'a', 'stay').worst
  let best = 0
  let bestMove = null
  for (const u of legalCommands(s, 'b').uses) {
    const m = getMove(u.move)
    if (m.cls === 'status' || m.ohko || m.fixed != null) continue
    const sp = spatialFactors(m, B(s), A(s), { aim: A(s).pos, from: B(s).pos })
    if (sp.outOfReach) continue
    const d = calcDamage(s, B(s), m, A(s), sp, { crit: false, rand: 0 }) * (m.multihit?.[1] ?? 1)
    if (d > best) { best = d; bestMove = m.id }
  }
  assert.equal(w.max, Math.min(A(s).hp, best))
  assert.equal(w.move, bestMove)
  assert.equal(w.foe, 'b')
})
test("the preview's expected range matches what the engine deals over the rolls", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = duel({ seed, b: { hp: 9999, stats: { hp: 9999 } } })
    const p = previewMove(s, 'a', { move: 'tackle', target: 'b' }, 'stay')
    const ev = stepMut(s, [{ uid: 'a', use: { move: 'tackle', target: 'b' } }, { uid: 'b' }])
    const hit = ev.find((e) => e.t === 'damage' && e.uid === 'b')
    if (!hit || hit.crit) continue
    assert.ok(hit.amount >= p.expected.min && hit.amount <= p.expected.max, `${hit.amount} in ${p.expected.min}..${p.expected.max}`)
  }
})
test('preview reports a 25% stuck chance for paralysis and 100 for sleep', () => {
  const s = duel()
  A(s).statuses.par = 5
  assert.deepEqual(incoming(s, 'a', 'left').stuck, { chance: 25, reason: 'par' })
  A(s).statuses = { slp: 3 }
  assert.deepEqual(incoming(s, 'a', 'left').stuck, { chance: 100, reason: 'slp' })
  A(s).statuses = {}
  A(s).volatile.trap = 3
  assert.deepEqual(incoming(s, 'a', 'left').stuck, { chance: 50, reason: 'trap' })
  A(s).volatile = {}
  assert.equal(incoming(s, 'a', 'left').stuck, null)
})
test('a two-cell path costs 20 energy for a fast Pokémon in the preview', () => {
  const s = duel({ a: { stats: { spe: 150 } }, b: { stats: { spe: 100 } } })
  const p = previewMove(s, 'a', { move: 'tackle', target: 'b' }, ['left', 'down'])
  assert.equal(p.energyAfter, A(s).energy - p.energyCost - 20)
  assert.equal(p.tier, 'fast')
})

// --- S2 ---
import { findCombatant } from './state.mjs'
import { MOVES as ALL_MOVES } from '../data/battle-data.mjs'
import { HANDLED } from './handled.mjs'

test('incoming: an ally in front in the lane takes the straight shot; this one only takes the pierce share', () => {
  const s = duel({ mode: '2v2', extraA: [{ stats: { spd: 300, def: 300 } }], extraB: [{}], b: { stats: { spa: 100, atk: 100 }, moves: [{ id: 'water-gun', energyCost: 4 }] } })
  s.started = true
  findCombatant(s, 'a2').pos = { lane: 1, col: 0 }
  A(s).pos = { lane: 1, col: 1 }
  B(s).pos = { lane: 1, col: 0 }
  findCombatant(s, 'b2').pos = { lane: 0, col: 2 }
  findCombatant(s, 'b2').moves = [{ id: 'protect', energyCost: 10 }]
  const w = incoming(s, 'a', 'stay').worst
  assert.equal(w.shield, 'a2')
  assert.equal(w.max, 0)
})
test('previewMove lists what a status move does: Swords Dance is atk +2 ×2 on itself', () => {
  const s = duel({ a: { moves: [{ id: 'swords-dance', energyCost: 5 }] } })
  assert.deepEqual(previewMove(s, 'a', { move: 'swords-dance', target: null }).effects, [{ kind: 'boost', stat: 'atk', stages: 2, factor: 2, self: true }])
  assert.deepEqual(previewMove(s, 'a', { move: 'thunder-wave', target: 'b' }).effects, [{ kind: 'status', status: 'par', self: false }])
})
test('every supported status move reports at least one effect', () => {
  const empty = []
  const s = duel()
  for (const [id, m] of Object.entries(ALL_MOVES)) {
    if (m.cls !== 'status' || m.unsupported) continue
    const p = previewMove(s, 'a', { move: id, target: 'b' })
    if (!p.effects?.length) empty.push(id)
  }
  assert.deepEqual(empty, [])
  assert.ok(HANDLED.length)
})
test('a spread move lists the other foes it hits', () => {
  const s = duel({ mode: '2v2', extraA: [{}], extraB: [{}] })
  const p = previewMove(s, 'a', { move: 'earthquake', target: 'b' })
  assert.ok(p.others.some((o) => o.uid === 'b2' && o.max > 0))
})
test('a miss on accuracy carries the chance', async () => {
  const { stepMut } = await import('./turn.mjs')
  let seen = null
  let expected = null
  for (let seed = 1; seed <= 60 && !seen; seed++) {
    const s = duel({ seed, a: { moves: [{ id: 'focus-blast', energyCost: 20 }] } })
    expected = Math.round(previewMove(s, 'a', { move: 'focus-blast', target: 'b' }).accuracy)
    seen = stepMut(s, [{ uid: 'a', use: { move: 'focus-blast', target: 'b' } }, { uid: 'b' }]).find((e) => e.t === 'miss' && e.reason === 'accuracy')
  }
  assert.ok(seen)
  // 70 base, raised by standing close (the grid bonus): the event says what the engine actually rolled against
  assert.equal(seen.chance, expected)
  assert.ok(seen.chance >= 70 && seen.chance <= 77)
})
test('stepUsesFor charges every cell of the path', async () => {
  const { legalCommands } = await import('./turn.mjs')
  const s = duel({ a: { stats: { spe: 200 }, moves: [{ id: 'flamethrower', energyCost: 15 }] }, b: { stats: { spe: 100 } } })
  A(s).energy = 40
  assert.ok(legalCommands(s, 'a').stepUsesFor(['left', 'up']).some((u) => u.move === 'flamethrower'))
  A(s).energy = 30
  assert.ok(!legalCommands(s, 'a').stepUsesFor(['left', 'up']).some((u) => u.move === 'flamethrower'))
  assert.ok(legalCommands(s, 'a').stepUsesFor(['left']).some((u) => u.move === 'flamethrower'))
})

// --- S2 final review ---
test('incoming.worst uses the top damage roll', () => {
  const s = duel()
  const w = incoming(s, 'a', 'stay').worst
  const m = getMove(w.move)
  const sp = spatialFactors(m, B(s), A(s), { aim: A(s).pos, from: B(s).pos })
  assert.equal(w.max, Math.min(A(s).hp, calcDamage(s, B(s), m, A(s), sp, { crit: false, rand: 0 }) * (m.multihit?.[1] ?? 1)))
})
test('a straight shot aimed at a foe behind another foe: the front takes the hit, the target only the pierce share', () => {
  const s = duel({ mode: '2v2', extraA: [{}], extraB: [{ stats: { spd: 50 } }], a: { stats: { spa: 300 }, moves: [{ id: 'water-gun', energyCost: 4 }] }, b: { stats: { spd: 100 } } })
  s.started = true
  A(s).pos = { lane: 1, col: 0 }
  findCombatant(s, 'a2').pos = { lane: 0, col: 0 }
  B(s).pos = { lane: 1, col: 0 }
  findCombatant(s, 'b2').pos = { lane: 1, col: 1 }
  const p = previewMove(s, 'a', { move: 'water-gun', target: 'b2' })
  const front = p.others.find((o) => o.uid === 'b')
  assert.ok(front && !front.pierce && front.max > p.expected.max, JSON.stringify(p.others))
  assert.equal(p.pierced, true)
})
test('others: the main number and the other foes use the same spread rule; an Earthquake lists the hit ally too', () => {
  const s = duel({ mode: '2v2', extraA: [{}], extraB: [{}] })
  const p = previewMove(s, 'a', { move: 'earthquake', target: 'b' })
  const b2 = p.others.find((o) => o.uid === 'b2')
  assert.equal(b2.max, p.expected.max, 'twin foes with equal stats take the same')
  assert.ok(p.others.some((o) => o.uid === 'a2' && o.ally))
})
