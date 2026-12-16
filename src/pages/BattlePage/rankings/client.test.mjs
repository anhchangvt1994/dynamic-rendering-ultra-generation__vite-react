import test from 'node:test'
import assert from 'node:assert/strict'
import { readRankings } from './client.mjs'

test('reads a bounded opponent-specific ranking and does not hide RPC failures', async () => {
  let request
  const api = { rpc: async (...args) => { request = args; return { data: [], error: null } } }
  assert.deepEqual(await readRankings(api, 'kanto-brock'), [])
  assert.deepEqual(request, ['battle_rankings', { p_target: 'kanto-brock', p_limit: 20 }])
  await assert.rejects(readRankings({ rpc: async () => ({ error: new Error('offline') }) }, 'kanto-brock'), /offline/)
})

test('rejects invalid target before RPC and malformed response instead of showing fabricated entries', async () => {
  await assert.rejects(readRankings({ rpc: () => { throw new Error('must not call') } }, '../bad'), /bad_target/)
  await assert.rejects(readRankings({ rpc: async () => ({ data: {} }) }, 'kanto-brock'), /bad_rankings/)
})
