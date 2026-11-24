import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { UNLOCK } from '../MapPage/data/unlock.mjs'
import { REWARDS, SERVER_GYMS, TITLES, regionProgress, titleOf } from './rewards.mjs'

const sql = readFileSync(new URL('../../../supabase/migrations/20261125000100_battle_rewards.sql', import.meta.url), 'utf8')
const between = (tag) => JSON.parse(sql.split(tag)[1])

test('battle_reward_rules() equals REWARDS and battle_gyms() equals SERVER_GYMS', () => {
  assert.deepEqual(between('$rules$'), REWARDS)
  assert.deepEqual(between('$gyms$'), SERVER_GYMS)
})

test('stronger leaders pay more: item ranges and top-tier weight rise gym → Elite Four → champion', () => {
  const share = (w) => (w[2] + w[3]) / w.reduce((a, b) => a + b, 0)
  assert.ok(REWARDS.gym.items[1] < REWARDS.elite4.items[1] && REWARDS.elite4.items[1] <= REWARDS.champion.items[1])
  assert.ok(share(REWARDS.gym.tiers) < share(REWARDS.elite4.tiers) && share(REWARDS.elite4.tiers) < share(REWARDS.champion.tiers))
  assert.ok(REWARDS.champion.items[1] <= 20 && REWARDS.npc.items[0] >= 1)
  for (const k of ['gym', 'elite4', 'champion']) assert.deepEqual(REWARDS[k].shards, { chance: 0.5, count: [1, 5] })
  assert.deepEqual(REWARDS.pokemon.items, [2, 7])
  assert.deepEqual(REWARDS.pokemon.shard, [0.9, 0.7])
})

test('every title has words, and region progress splits leaders, Elite Four and champion', () => {
  for (const id of TITLES) assert.ok(titleOf(id).label && titleOf(id).hint, id)
  const kanto = regionProgress(new Set(['kanto-lorelei']), new Set(['kanto-brock'])).find((r) => r.id === 'kanto')
  assert.equal(kanto.leaders.length, 8)
  assert.equal(kanto.elite.length, 4)
  assert.equal(kanto.champion.length, 1)
  assert.ok(kanto.leaders.find((g) => g.id === 'kanto-brock').won)
  assert.ok(kanto.elite.find((g) => g.id === 'kanto-lorelei').won)
})

test('battle_unlock() equals UNLOCK', () => {
  const unlock = readFileSync(new URL('../../../supabase/migrations/20261125000200_battle_unlock.sql', import.meta.url), 'utf8')
  assert.deepEqual(JSON.parse(unlock.split('$u$')[1]), UNLOCK)
})
