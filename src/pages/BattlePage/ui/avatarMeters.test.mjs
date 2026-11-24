import test from 'node:test'
import assert from 'node:assert/strict'
import { frameMeters } from './avatarMeters.mjs'

test('HP and PP each fill their own half of the avatar frame', () => {
  const m = frameMeters({ hp: 50, maxHp: 100, energy: 25, maxEnergy: 100 })
  assert.equal(m.hp.ratio, 0.5)
  assert.equal(m.hp.dash, '50 100')
  assert.equal(m.pp.ratio, 0.25)
  assert.equal(m.pp.dash, '25 100')
})

test('ratios clamp and empty meters draw no stroke', () => {
  const m = frameMeters({ hp: 150, maxHp: 100, energy: -5, maxEnergy: 100 })
  assert.equal(m.hp.ratio, 1)
  assert.equal(m.pp.ratio, 0)
  assert.equal(m.pp.dash, '0 100')
  assert.equal(frameMeters({ hp: 1, maxHp: 0, energy: 1, maxEnergy: 0 }).hp.ratio, 0)
})

test('HP tone follows the remaining share and the label is readable for screen readers', () => {
  assert.equal(frameMeters({ hp: 80, maxHp: 100, energy: 0, maxEnergy: 100 }).hp.tone, '#55d887')
  assert.equal(frameMeters({ hp: 30, maxHp: 100, energy: 0, maxEnergy: 100 }).hp.tone, '#ffc83d')
  assert.equal(frameMeters({ hp: 10, maxHp: 100, energy: 0, maxEnergy: 100 }).hp.tone, '#ff4d5e')
  assert.equal(frameMeters({ hp: 30, maxHp: 120, energy: 40, maxEnergy: 100 }).label, 'HP 30/120, PP 40/100')
})
