import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BATTLE_LOSE_EXP_RATIO, EV_MAX_STAT, EV_MAX_TOTAL, EV_TP, MINIGAME_TP, ROOM_TRAIN, VITAMIN_EV, VITAMIN_IDS, VITAMIN_STAT,
  battleEvFor, battleGrowthFor, evGrantAllowed, roomTrainBlocked,
} from './training.mjs'

test('vitamins map 1-to-1 to stats 0..5 and each gives +10 EV; TP buys +4 EV for 20 TP', () => {
  assert.deepEqual(VITAMIN_IDS, ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos'])
  assert.deepEqual(VITAMIN_STAT, { 'hp-up': 0, protein: 1, iron: 2, calcium: 3, zinc: 4, carbos: 5 })
  assert.equal(VITAMIN_EV, 10)
  assert.deepEqual(EV_TP, { ev: 4, tp: 20 })
  assert.equal(EV_MAX_STAT, 252)
  assert.equal(EV_MAX_TOTAL, 510)
})

test('evGrantAllowed caps at 252 per stat and 510 total without touching other stats', () => {
  assert.equal(evGrantAllowed([100, 0, 0, 0, 0, 0], 0, 10), 10)
  assert.equal(evGrantAllowed([252, 0, 0, 0, 0, 0], 0, 10), 0)
  assert.equal(evGrantAllowed([248, 0, 0, 0, 0, 0], 0, 10), 4)
  assert.equal(evGrantAllowed([252, 252, 5, 0, 0, 0], 3, 10), 1)
  assert.equal(evGrantAllowed([252, 252, 6, 0, 0, 0], 3, 10), 0)
  assert.equal(evGrantAllowed([0, 0, 0, 0, 0, 0], 9, 10), 0)
})

test('roomTrainBlocked enforces daily limit 3 and minimum needs (40/35/35)', () => {
  assert.equal(ROOM_TRAIN.dailyLimit, 3)
  assert.equal(roomTrainBlocked({ hunger: 60, clean: 60, fun: 60 }, 3), 'train_daily_limit')
  assert.equal(roomTrainBlocked({ hunger: 39, clean: 60, fun: 60 }, 0), 'too_hungry')
  assert.equal(roomTrainBlocked({ hunger: 40, clean: 34, fun: 60 }, 0), 'too_dirty')
  assert.equal(roomTrainBlocked({ hunger: 40, clean: 35, fun: 34 }, 0), 'too_tired')
  assert.equal(roomTrainBlocked({ hunger: 40, clean: 35, fun: 35 }, 2), null)
})

test('MINIGAME_TP and battleGrowthFor match scaled pokemon_level_exp curve (including 10% EXP on loss)', () => {
  assert.deepEqual(MINIGAME_TP, [25, 45, 75])
  assert.equal(BATTLE_LOSE_EXP_RATIO, 0.1)
  assert.deepEqual(ROOM_TRAIN.gain, { ev: 8, tp: 20, exp: 5 })
  assert.deepEqual(battleGrowthFor('pokemon', 1, { won: true, strength: 0 }), { exp: 3, tp: 15 })
  assert.deepEqual(battleGrowthFor('pokemon', 50, { won: true, strength: 1 }), { exp: 9, tp: 40 })
  assert.deepEqual(battleGrowthFor('npc', 50, { won: true }), { exp: 6, tp: 30 })
  assert.deepEqual(battleGrowthFor('gym', 50, { won: true }), { exp: 13, tp: 60 })
  assert.deepEqual(battleGrowthFor('kahuna', 50, { won: true }), { exp: 13, tp: 60 })
  assert.deepEqual(battleGrowthFor('elite4', 50, { won: true }), { exp: 21, tp: 100 })
  assert.deepEqual(battleGrowthFor('champion', 50, { won: true }), { exp: 30, tp: 150 })
  assert.deepEqual(battleGrowthFor('gym', 50, { won: false }), { exp: 1, tp: 0 })
  assert.deepEqual(battleGrowthFor('champion', 90, { won: true }), { exp: 97, tp: 150 })
  assert.deepEqual(battleGrowthFor('champion', 90, { won: false }), { exp: 10, tp: 0 })
})

test('battleEvFor yields per-tier EV on wins and 0 on loss/draw', () => {
  assert.equal(battleEvFor('pokemon', { won: true, strength: 0 }), 2)
  assert.equal(battleEvFor('pokemon', { won: true, strength: 1 }), 4)
  assert.equal(battleEvFor('npc', { won: true }), 3)
  assert.equal(battleEvFor('gym', { won: true }), 6)
  assert.equal(battleEvFor('kahuna', { won: true }), 6)
  assert.equal(battleEvFor('elite4', { won: true }), 10)
  assert.equal(battleEvFor('champion', { won: true }), 15)
  assert.equal(battleEvFor('champion', { won: false }), 0)
})

test('BuildPanel renders TP + EV total, per-stat +4 EV (20 TP) button and 6 vitamins (+10 EV); Room has an EV stat picker', async () => {
  const { readFileSync } = await import('node:fs')
  const bp = readFileSync(new URL('./BuildPanel.tsx', import.meta.url), 'utf8')
  const room = readFileSync(new URL('../room/Room.tsx', import.meta.url), 'utf8')
  const bar = readFileSync(new URL('../room/CareBar.tsx', import.meta.url), 'utf8')
  assert.match(bp, /trainingPoints/)
  assert.match(bp, /trainEv\(/)
  assert.doesNotMatch(bp, /trainIv/)
  assert.match(bp, /EV_TP/)
  assert.match(bp, /VITAMIN_IDS/)
  assert.match(bp, /VITAMIN_EV/)
  assert.match(room, /role="group"/)
  assert.doesNotMatch(room, /role="radio"/)
  assert.match(room, /roomTrain/)
  assert.match(room, /syncCare/)
  assert.match(bar, /onTrain/)
  assert.match(bar, /Tập/)
})
