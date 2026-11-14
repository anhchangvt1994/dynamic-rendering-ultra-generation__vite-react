import test from 'node:test'
import assert from 'node:assert/strict'
import { accStageMult, applyStage, chain, mod4096, stageMult } from './math.mjs'

test('mod4096 rounds half down like Showdown', () => {
  assert.equal(mod4096(41, 6144), 61)
  assert.equal(mod4096(41, 8192), 82)
  assert.equal(mod4096(41, 4096), 41)
  assert.equal(mod4096(41, 2048), 20)
  assert.equal(mod4096(1, 6144), 1)
})
test('chain multiplies fixed-point numerators with one rounding each', () => {
  assert.equal(chain([]), 4096)
  assert.equal(chain([6144]), 6144)
  assert.equal(chain([6144, 6144]), 9216)
  assert.equal(chain([5324, 4915]), Math.floor((5324 * 4915 + 2048) / 4096))
})
test('stat stages', () => {
  assert.equal(applyStage(100, 0), 100)
  assert.equal(applyStage(100, 1), 150)
  assert.equal(applyStage(100, -1), 66)
  assert.equal(applyStage(100, 6), 400)
  assert.equal(applyStage(100, -6), 25)
  assert.equal(stageMult(2), 2)
  assert.equal(stageMult(-2), 0.5)
})
test('accuracy stages', () => {
  assert.equal(accStageMult(0), 1)
  assert.equal(accStageMult(6), 3)
  assert.ok(Math.abs(accStageMult(-6) - 1 / 3) < 1e-9)
  assert.ok(Math.abs(accStageMult(1) - 4 / 3) < 1e-9)
})
