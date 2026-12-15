import test from 'node:test'
import assert from 'node:assert/strict'
import { DISCLAIMER, cellLabel, cellSymbol, findingText, moveText, suggestionText, typeLabel } from './copy.mjs'
import { TYPES } from './analyze.mjs'

const names = { a: 'Pikachu', b: 'Charizard' }
const nameOfUid = (uid) => names[uid] ?? uid
const nameOfItem = (id) => ({ charcoal: 'Charcoal' }[id] ?? id)
const clean = (text) => typeof text === 'string' && /\S/.test(text) && !/undefined|NaN|\[object|null/.test(text)

const FINDINGS = [
  { id: 'empty', level: 'watch', params: {} },
  { id: 'noAttacks', level: 'problem', params: {} },
  { id: 'exposed', level: 'problem', params: { types: ['rock', 'electric'] } },
  { id: 'uncovered', level: 'watch', params: { types: ['water'] } },
  { id: 'noFront', level: 'watch', params: {} },
  { id: 'noCarry', level: 'watch', params: {} },
  { id: 'thin', level: 'watch', params: { uids: ['a'] } },
  { id: 'coverageGood', level: 'good', params: {} },
  { id: 'solidAgainst', level: 'good', params: { types: ['ground'] } },
]

const SUGGESTIONS = [
  { kind: 'item', params: { uid: 'b', itemId: 'charcoal', type: 'fire' } },
  { kind: 'role', params: { uid: 'a', from: 'tank', to: 'ranged', reason: 'noCarry' } },
  { kind: 'role', params: { uid: 'a', from: 'ranged', to: 'tank', reason: 'noFront' } },
  { kind: 'role', params: { uid: 'a', from: 'ranged', to: 'tank', reason: 'disagree' } },
  { kind: 'swap', params: { inUid: 'b', outUid: 'a', exposed: [2, 1], uncovered: [4, 3] } },
  { kind: 'swap', params: { inUid: 'b', outUid: null, exposed: [1, 1], uncovered: [4, 2] } },
]

test('every finding id renders clean Vietnamese text that names its types and members', () => {
  for (const f of FINDINGS) assert.ok(clean(findingText(f, nameOfUid)), f.id)
  assert.match(findingText(FINDINGS[2], nameOfUid), /Đá/)
  assert.match(findingText(FINDINGS[2], nameOfUid), /Điện/)
  assert.match(findingText(FINDINGS[6], nameOfUid), /Pikachu/)
})

test('an exposed type is not described as shared by several members (one 4x weakness is enough)', () => {
  const text = findingText({ id: 'exposed', level: 'problem', params: { types: ['grass'] } }, nameOfUid)
  assert.doesNotMatch(text, /nhiều thành viên|cùng yếu/)
  assert.match(text, /Cỏ/)
})

test('every suggestion kind and reason renders a title, a reason and a preview', () => {
  for (const s of SUGGESTIONS) {
    const t = suggestionText(s, nameOfUid, nameOfItem)
    for (const key of ['title', 'reason', 'preview']) assert.ok(clean(t[key]), `${s.kind}.${key}`)
  }
  assert.match(suggestionText(SUGGESTIONS[0], nameOfUid, nameOfItem).title, /Charizard.*Charcoal/)
  assert.match(suggestionText(SUGGESTIONS[4], nameOfUid, nameOfItem).title, /Pikachu.*Charizard/)
  assert.match(suggestionText(SUGGESTIONS[5], nameOfUid, nameOfItem).title, /Thêm Charizard/)
})

test('move advice names the move, the types it covers, the level it opens at and the custom-moveset warning', () => {
  const advice = { kind: 'move', params: { uid: 'a', move: 'ice-beam', type: 'ice', level: 25, covers: ['grass', 'ground'] } }
  const t = moveText(advice, nameOfUid)
  assert.match(t.title, /Pikachu.*Ice Beam/)
  assert.match(t.reason, /Băng/)
  assert.match(t.reason, /Cỏ/)
  assert.match(t.reason, /Đất/)
  assert.match(t.reason, /cấp 25/)
  assert.match(t.warning, /bộ chiêu tự chọn/)
  for (const key of ['title', 'reason', 'warning']) assert.ok(clean(t[key]) && !/%/.test(t[key]), key)
})

test('the panel never presents itself as a win-rate prediction', () => {
  assert.match(DISCLAIMER, /không phải dự đoán tỷ lệ thắng/)
  const all = [DISCLAIMER, ...FINDINGS.map((f) => findingText(f, nameOfUid)), ...SUGGESTIONS.flatMap((s) => Object.values(suggestionText(s, nameOfUid, nameOfItem)))]
  assert.ok(all.every((text) => !/%/.test(text)), 'no percentage anywhere in the copy')
})

test('every type has a label, and every diagram cell has a text name and a symbol that do not rely on colour', () => {
  for (const type of TYPES) {
    assert.ok(clean(typeLabel(type)), type)
    for (const level of ['strong', 'neutral', 'weak']) assert.ok(clean(cellLabel('offence', type, level)) && cellSymbol('offence', level), `offence ${type} ${level}`)
    for (const level of ['exposed', 'ok', 'solid']) assert.ok(clean(cellLabel('defence', type, level)) && cellSymbol('defence', level), `defence ${type} ${level}`)
  }
  assert.equal(cellLabel('offence', 'fire', 'strong'), 'Hệ Lửa: đội đánh hiệu quả')
  assert.equal(cellLabel('defence', 'fire', 'exposed'), 'Hệ Lửa: đội bị khắc nặng')
})
