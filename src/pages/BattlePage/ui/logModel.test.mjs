import test from 'node:test'
import assert from 'node:assert/strict'
import { A, B, duel } from '../engine/testkit.mjs'
import { findCombatant } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'
import { LOG_MAX_TURNS, appendLog, filterEntries, logEntries } from './logModel.mjs'

const ctx = (s) => ({ nameOf: (uid) => uid.toUpperCase(), sideOf: (uid) => findCombatant(s, uid)?.side ?? 0 })
const open = (s) => { s.started = true; return s }

test('one entry per action, with step, damage and boost lines in order and the actor-first flag', () => {
  const s = open(duel({ a: { stats: { spe: 200 } }, b: { stats: { spe: 50 }, moves: [{ id: 'swords-dance', energyCost: 5 }] } }))
  const ev = stepMut(s, [{ uid: 'a', move: 'left', use: { move: 'tackle', target: 'b' } }, { uid: 'b', use: { move: 'swords-dance', target: null } }])
  const list = logEntries(ev, ctx(s))
  const a = list.find((x) => x.uid === 'a' && x.kind === 'action')
  assert.equal(a.side, 0)
  assert.equal(a.first, true)
  assert.match(a.title, /A · Tackle/)
  assert.deepEqual(a.lines.map((l) => l.icon), ['🦶', '⚔️'])
  assert.equal(a.lines[1].tone, 'dmg')
  const b = list.find((x) => x.uid === 'b' && x.kind === 'action')
  assert.equal(b.side, 1)
  assert.equal(b.first, false)
  const up = b.lines.find((l) => l.tone === 'up')
  assert.match(up.text, /Công \+2/)
  assert.equal(up.value, '×2')
  assert.ok(list.findIndex((x) => x === a) < list.findIndex((x) => x === b))
})
test('end-of-turn burn and terrain heal become one "Cuối lượt" entry per Pokémon, with sources', () => {
  const s = open(duel())
  A(s).statuses.brn = 3
  B(s).hp = 100
  s.field.terrain = 'grassy'
  s.field.terrainTurns = 5
  const ev = stepMut(s, [{ uid: 'a' }, { uid: 'b' }])
  const ends = logEntries(ev, ctx(s)).filter((x) => x.kind === 'endOfTurn')
  const ea = ends.find((x) => x.uid === 'a')
  const eb = ends.find((x) => x.uid === 'b')
  assert.equal(ea.title, 'Cuối lượt')
  assert.ok(ea.lines.some((l) => l.tone === 'dmg' && /Bỏng/.test(l.source)))
  assert.ok(eb.lines.some((l) => l.tone === 'heal' && /Grassy Terrain/.test(l.source)))
})
test('a blocked turn shows the reason; a self-hit names who was hit', () => {
  const s = open(duel())
  A(s).statuses.slp = 3
  const ev = stepMut(s, [{ uid: 'a', use: { move: 'tackle', target: 'b' } }, { uid: 'b' }])
  const a = logEntries(ev, ctx(s)).find((x) => x.uid === 'a' && x.kind === 'action')
  assert.match(a.lines[0].text, /Mất lượt/)
  assert.match(a.lines[0].source, /Ngủ/)
  const lines = logEntries([{ t: 'turn', n: 1 }, { t: 'selfHit', uid: 'a', target: 'a', amount: 9, reason: 'confusion' }, { t: 'damage', uid: 'a', amount: 9, cause: 'confusion', source: { kind: 'volatile', id: 'confusion' } }], ctx(s))[0].lines
  assert.match(lines[0].text, /tự đánh mình/)
  assert.equal(lines.length, 1, 'the self-hit damage is part of the self-hit line')
})
test('pierce damage is a line in the shooter entry', () => {
  const ev = [{ t: 'turn', n: 1 }, { t: 'move', uid: 'a', move: 'water-gun', targets: ['b'] }, { t: 'damage', uid: 'b', amount: 20, by: 'a' }, { t: 'damage', uid: 'b2', amount: 5, by: 'a', reason: 'pierce', shield: 'b' }]
  const e = logEntries(ev, { nameOf: (u) => u.toUpperCase(), sideOf: (u) => (u.startsWith('a') ? 0 : 1) })[0]
  assert.equal(e.lines.length, 2)
  assert.match(e.lines[1].text, /B2.*xuyên/)
  assert.equal(e.lines[1].value, '−5')
})
test('filterEntries by side; appendLog keeps at most LOG_MAX_TURNS turns', () => {
  const list = [{ side: 0, turn: 1 }, { side: 1, turn: 1 }, { side: 0, turn: 2 }]
  assert.equal(filterEntries(list, 'all').length, 3)
  assert.equal(filterEntries(list, 'mine').length, 2)
  assert.equal(filterEntries(list, 'foe').length, 1)
  let log = []
  for (let t = 1; t <= LOG_MAX_TURNS + 5; t++) log = appendLog(log, [{ side: 0, turn: t }])
  assert.equal(new Set(log.map((x) => x.turn)).size, LOG_MAX_TURNS)
  assert.equal(log[0].turn, 6)
  assert.equal(LOG_MAX_TURNS, 200)
})
test('an out-of-reach melee miss opens its own action entry, titled with the move', () => {
  const ev = [{ t: 'turn', n: 1 }, { t: 'move', uid: 'b', move: 'acid', targets: ['a'] }, { t: 'damage', uid: 'a', amount: 3, by: 'b' }, { t: 'miss', uid: 'a', target: 'b', reason: 'outOfReach', move: 'scratch' }]
  const list = logEntries(ev, { nameOf: (u) => u.toUpperCase(), sideOf: (u) => (u === 'a' ? 0 : 1) })
  assert.equal(list.length, 2)
  assert.equal(list[1].uid, 'a')
  assert.match(list[1].title, /A · Scratch/)
  assert.match(list[1].lines[0].text, /Ngoài tầm/)
})
test('a heal or cure on another Pokémon inside an action names that Pokémon', () => {
  const ev = [{ t: 'turn', n: 1 }, { t: 'move', uid: 'a', move: 'tackle', targets: ['b'] }, { t: 'damage', uid: 'b', amount: 51, by: 'a' }, { t: 'heal', uid: 'b', amount: 50, source: { kind: 'item', id: 'sitrusberry' } }, { t: 'cure', uid: 'b', status: 'par', source: { kind: 'item', id: 'lumberry' } }]
  const [e] = logEntries(ev, { nameOf: (u) => u.toUpperCase(), sideOf: (u) => (u === 'a' ? 0 : 1) })
  assert.match(e.lines[1].text, /^B/)
  assert.match(e.lines[2].text, /^B/)
})

// --- deferred minors ---
test('a replacement batch (no turn event) logs who came in, under the last turn', () => {
  const list = logEntries([{ t: 'switchIn', uid: 'a2' }], { nameOf: (u) => u.toUpperCase(), sideOf: () => 0, turn: 4 })
  assert.equal(list.length, 1)
  assert.equal(list[0].turn, 4)
  assert.match(list[0].lines[0].text, /A2 vào sân/)
})
test('an AI replacement after the end of turn is its own entry, not "Cuối lượt"', () => {
  const ev = [{ t: 'turn', n: 2 }, { t: 'residual', turn: 2 }, { t: 'damage', uid: 'b', amount: 5, cause: 'burn', source: { kind: 'status', id: 'brn' } }, { t: 'faint', uid: 'b' }, { t: 'switchIn', uid: 'b2' }]
  const list = logEntries(ev, { nameOf: (u) => u.toUpperCase(), sideOf: (u) => (u.startsWith('a') ? 0 : 1) })
  const sw = list.find((x) => x.uid === 'b2')
  assert.ok(sw && sw.kind === 'action' && sw.title === 'B2')
})

test('emergency move replacement creates a visible turn-scoped entry with Tạm thời source', async () => {
  const { emergencyMoveEntry } = await import('./logModel.mjs')
  const entry = emergencyMoveEntry({ turn: 2, uid: 'p1', nameOf: () => 'Alakazam', from: 'reflect', to: 'focus-blast' })
  assert.equal(entry.turn, 2)
  assert.equal(entry.side, 0)
  assert.match(entry.title, /Alakazam.*Đổi chiêu tạm thời/)
  assert.equal(entry.lines[0].source, 'Tạm thời')
  assert.match(entry.lines[0].text, /Reflect → Focus Blast/)
})
