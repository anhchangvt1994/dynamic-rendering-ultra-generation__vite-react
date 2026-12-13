import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { duel, playOut, scripted } from './testkit.mjs'
import { stepMut } from './turn.mjs'
import { step } from './index.mjs'

const build = (seed) => duel({ seed, mode: '2v2', a: { stats: { atk: 130 } }, extraA: [{}, {}], extraB: [{}, {}] })

test('the same seed and commands give the same events, twenty times', () => {
  const first = JSON.stringify(playOut(build(7)))
  for (let i = 0; i < 20; i++) assert.equal(JSON.stringify(playOut(build(7))), first)
})
test('different seeds can give different matches', () => {
  const seen = new Set()
  for (let seed = 1; seed <= 12; seed++) seen.add(JSON.stringify(playOut(build(seed))))
  assert.ok(seen.size > 1)
})
test('a state saved to JSON mid-match continues exactly the same', () => {
  const a = build(3)
  stepMut(a, scripted(a))
  stepMut(a, scripted(a))
  const b = JSON.parse(JSON.stringify(a))
  assert.equal(JSON.stringify(playOut(a)), JSON.stringify(playOut(b)))
})
test('step() and stepMut() agree', () => {
  const a = build(5)
  const { state, events } = step(a, scripted(a))
  const b = build(5)
  assert.equal(JSON.stringify(stepMut(b, scripted(b))), JSON.stringify(events))
  assert.equal(JSON.stringify(b), JSON.stringify(state))
})
test('every event is plain JSON', () => {
  for (const e of playOut(build(9))) assert.deepEqual(JSON.parse(JSON.stringify(e)), e)
})
test('the engine never reads randomness or the clock directly', () => {
  const dir = path.dirname(fileURLToPath(import.meta.url))
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.mjs') || f.endsWith('.test.mjs') || f === 'testkit.mjs') continue
    const src = fs.readFileSync(path.join(dir, f), 'utf8')
    assert.ok(!/Math\.random|Date\.now|new Date|performance\.now|crypto\./.test(src), `${f} must stay deterministic`)
  }
})
