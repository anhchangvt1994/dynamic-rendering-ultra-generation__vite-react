import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  canConfirmEmergency,
  defaultEmergencySlot,
  emergencyBadgeFor,
  filterCandidates,
  pickerKey,
  postSwapChoice,
} from './emergencyPickerModel.mjs'

test('pickerKey binds UID, species, and revision and defaultEmergencySlot prefers status moves', () => {
  assert.equal(pickerKey({ uid: 'p1', species: 65, revision: 2 }), 'p1:65:2')
  assert.equal(defaultEmergencySlot([{ id: 'psychic' }, { id: 'reflect' }, { id: 'zen-headbutt' }]), 1)
  assert.equal(defaultEmergencySlot([{ id: 'psychic' }, { id: 'zen-headbutt' }]), 1)
})

test('filterCandidates returns metadata and matches by move name, id, or type', () => {
  const all = filterCandidates(['focus-blast', 'shadow-ball', 'energy-ball'], '')
  assert.equal(all.length, 3)
  assert.equal(all[0].id, 'focus-blast')
  assert.ok(all[0].energyCost > 0 && all[0].power === 120 && all[0].accuracy === 70)
  assert.deepEqual(filterCandidates(['focus-blast', 'shadow-ball'], 'focus').map((x) => x.id), ['focus-blast'])
  assert.deepEqual(filterCandidates(['focus-blast', 'shadow-ball'], 'ma').map((x) => x.id), ['shadow-ball'])
})

test('canConfirmEmergency rejects busy, loading, error, stale key, no candidates, or duplicate submit', () => {
  const base = {
    eligible: true,
    candidates: ['focus-blast'],
    slot: 1,
    moveId: 'focus-blast',
    busy: false,
    loading: false,
    error: false,
    key: 'p1:65:0',
    activeKey: 'p1:65:0',
    submittedKey: null,
  }
  assert.equal(canConfirmEmergency(base), true)
  assert.equal(canConfirmEmergency({ ...base, busy: true }), false)
  assert.equal(canConfirmEmergency({ ...base, loading: true }), false)
  assert.equal(canConfirmEmergency({ ...base, error: true }), false)
  assert.equal(canConfirmEmergency({ ...base, activeKey: 'p2:25:0' }), false)
  assert.equal(canConfirmEmergency({ ...base, moveId: 'surf' }), false)
  assert.equal(canConfirmEmergency({ ...base, candidates: [] }), false)
  assert.equal(canConfirmEmergency({ ...base, submittedKey: 'p1:65:0' }), false)
})

test('emergencyBadgeFor derives Tạm thời indicator strictly from session record, never build data', () => {
  const record = { uid: 'p1', slot: 3, from: 'reflect', to: 'focus-blast' }
  assert.deepEqual(emergencyBadgeFor(record, 3), { from: 'reflect', to: 'focus-blast', label: 'Tạm thời' })
  assert.equal(emergencyBadgeFor(record, 0), null)
  assert.equal(emergencyBadgeFor(null, 3), null)
})

test('UI components wire emergency picker inline without nested dialog and keep saved build distinct', () => {
  const picker = readFileSync(new URL('./EmergencyMovePicker.tsx', import.meta.url), 'utf8')
  const deck = readFileSync(new URL('./MoveDeck.tsx', import.meta.url), 'utf8')
  const sheet = readFileSync(new URL('./GameSheet.tsx', import.meta.url), 'utf8')
  assert.ok(!/role="dialog"/.test(picker))
  assert.match(picker, /triggerRef\.current\?\.focus\(\)/)
  assert.match(picker, /Đổi 1 chiêu tạm thời/)
  assert.match(picker, /1 lần\/Pokémon\/trận · Không tốn lượt · Không đổi bộ chiêu đã lưu/)
  assert.match(deck, /emergencyBadgeFor\(emergencyRecord, i\)/)
  assert.match(sheet, /view\.emergencyMoves\?\.\[unit\.uid\]/)
  const styles = readFileSync(new URL('../styles.tsx', import.meta.url), 'utf8')
  assert.match(styles, /\.bt-pop\s*\{[\s\S]*overflow-y:\s*auto/)
})

test('postSwapChoice selects newMove when affordable, falls back when unaffordable, and preserves valid target', () => {
  const moves = [{ id: 'psychic', energyCost: 10 }, { id: 'focus-blast', energyCost: 20 }]
  const foes = [{ uid: 'f1' }, { uid: 'f2' }]
  assert.deepEqual(
    postSwapChoice({ moves, energy: 100, newMove: 'focus-blast', currentTarget: 'f2', foes }),
    { move: 'focus-blast', path: [], target: 'f2', switch: null }
  )
  assert.deepEqual(
    postSwapChoice({ moves, energy: 12, newMove: 'focus-blast', currentTarget: 'f2', foes }),
    { move: 'psychic', path: [], target: 'f2', switch: null }
  )
  assert.deepEqual(
    postSwapChoice({ moves: [{ id: 'focus-blast', energyCost: 20 }], energy: 5, newMove: 'focus-blast', currentTarget: 'gone', foes }),
    { move: null, path: [], target: 'f1', switch: null }
  )
})
