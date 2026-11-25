import test from 'node:test'
import assert from 'node:assert/strict'
import { GATE_MOVES, scenario } from './scenarios.mjs'

test('scenario produces the requested outcome for each of the 8 gate moves', () => {
  assert.equal(GATE_MOVES.length, 8)
  for (const id of GATE_MOVES) {
    const hit = scenario('move', id, { outcome: 'hit' })
    assert.ok(hit.events.some((e) => e.t === 'move' && e.move === id), id)
    assert.ok(hit.events.some((e) => e.t === 'damage' && e.amount > 0), id)
  }
  const crit = scenario('move', 'flamethrower', { outcome: 'crit' })
  assert.ok(crit.events.some((e) => e.t === 'damage' && e.crit))
  const dodge = scenario('move', 'flamethrower', { outcome: 'dodge' })
  assert.ok(dodge.events.some((e) => e.t === 'miss' && e.reason === 'dodged'))
  const prot = scenario('move', 'flamethrower', { outcome: 'protect' })
  assert.ok(prot.events.some((e) => e.t === 'miss' && e.reason === 'protect'))
})

test('scenario covers every status, stat, heal and field id used by the art gate', () => {
  const st = scenario('stat', 'all')
  assert.ok(st.events.some((e) => e.t === 'boost' && e.stages > 0))
  assert.ok(st.events.some((e) => e.t === 'boost' && e.stages < 0))
  const heal = scenario('heal', 'grassy')
  assert.ok(heal.events.some((e) => e.t === 'heal' && e.source?.id === 'grassy'))
  for (const s of ['brn', 'frz', 'par']) {
    const r = scenario('status', s)
    assert.ok(r.events.some((e) => e.t === 'status' && e.status === s), s)
  }
  for (const f of ['rain', 'grassy']) {
    const r = scenario('field', f)
    assert.ok(r.events.some((e) => e.t === 'weather' || e.t === 'terrain'), f)
  }
})
