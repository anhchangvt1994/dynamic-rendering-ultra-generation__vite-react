import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BATTLE_LOSE_EXP_RATIO, MINIGAME_TP, ROOM_TRAIN, VITAMIN_IDS, VITAMIN_STAT,
  battleGrowthFor, ivTpCost, roomTrainBlocked, vitaminGain,
} from './training.mjs'

test('vitamins map 1-to-1 to stats 0..5 and give +2 below 20, +1 from 20..30, 0 at 31', () => {
  assert.deepEqual(VITAMIN_IDS, ['hp-up', 'protein', 'iron', 'calcium', 'zinc', 'carbos'])
  assert.deepEqual(VITAMIN_STAT, { 'hp-up': 0, protein: 1, iron: 2, calcium: 3, zinc: 4, carbos: 5 })
  assert.equal(vitaminGain(0), 2)
  assert.equal(vitaminGain(19), 2)
  assert.equal(vitaminGain(20), 1)
  assert.equal(vitaminGain(30), 1)
  assert.equal(vitaminGain(31), 0)
})

test('ivTpCost follows 100 / 200 / 350 tiers and returns null at 31', () => {
  assert.equal(ivTpCost(0), 100)
  assert.equal(ivTpCost(19), 100)
  assert.equal(ivTpCost(20), 200)
  assert.equal(ivTpCost(25), 200)
  assert.equal(ivTpCost(26), 350)
  assert.equal(ivTpCost(30), 350)
  assert.equal(ivTpCost(31), null)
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
  assert.equal(ROOM_TRAIN.gain.exp, 5)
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

test('BuildPanel renders TP balance, per-stat +1 IV (TP) button and 6 vitamins section; Room exposes roomTrain', async () => {
  const { readFileSync } = await import('node:fs')
  const bp = readFileSync(new URL('./BuildPanel.tsx', import.meta.url), 'utf8')
  const room = readFileSync(new URL('../room/Room.tsx', import.meta.url), 'utf8')
  const bar = readFileSync(new URL('../room/CareBar.tsx', import.meta.url), 'utf8')
  assert.match(bp, /trainingPoints/)
  assert.match(bp, /trainIv\(/)
  assert.match(bp, /ivTpCost\(/)
  assert.match(bp, /VITAMIN_IDS/)
  assert.match(bp, /vitaminGain\(/)
  assert.match(room, /roomTrain/)
  assert.match(room, /syncCare/)
  assert.match(bar, /onTrain/)
  assert.match(bar, /Tập/)
})
