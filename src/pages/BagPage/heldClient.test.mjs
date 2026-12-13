import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchHeldBag, holdItem } from './heldClient.mjs'

const rpcOk = (data) => ({ calls: [], rpc(name, args) { this.calls.push([name, args]); return Promise.resolve({ data, error: null }) } })

test('holdItem calls pokemon_hold_item and normalises the answer', async () => {
  const supabase = rpcOk({ individual: 'a', item: 'lifeorb', returned: null, movedFrom: 'b' })
  const out = await holdItem(supabase, 'a', 'lifeorb')
  assert.deepEqual(supabase.calls, [['pokemon_hold_item', { p_individual: 'a', p_item: 'lifeorb' }]])
  assert.deepEqual(out, { item: 'lifeorb', returned: null, movedFrom: 'b' })
})

test('holdItem binds a confirmed transfer to the named donor', async () => {
  const supabase = rpcOk({ item: 'lifeorb', movedFrom: 'donor-b' })
  await holdItem(supabase, 'target', 'lifeorb', 'donor-b')
  assert.deepEqual(supabase.calls[0], ['pokemon_hold_item', {
    p_individual: 'target', p_item: 'lifeorb', p_from: 'donor-b',
  }])
})

test('holdItem with null takes the item off and tolerates missing keys', async () => {
  const supabase = rpcOk({ individual: 'a', item: null, returned: 'lifeorb' })
  assert.deepEqual(await holdItem(supabase, 'a', null), { item: null, returned: 'lifeorb', movedFrom: null })
  assert.deepEqual(supabase.calls[0][1], { p_individual: 'a', p_item: null })
})

test('server errors become Errors carrying a code and a Vietnamese message', async () => {
  for (const code of ['no_item', 'unknown_item', 'not_owner']) {
    const supabase = { rpc: () => Promise.resolve({ data: null, error: { message: code } }) }
    await assert.rejects(holdItem(supabase, 'a', 'x'), (e) => e.code === code && /\S/.test(e.message) && e.message !== code)
  }
})

test('an unreadable failure is reported as a network problem, a missing client as not signed in', async () => {
  await assert.rejects(holdItem({ rpc: () => Promise.resolve({ data: null, error: { message: 'boom' } }) }, 'a', 'x'), (e) => e.code === 'network')
  await assert.rejects(holdItem(null, 'a', 'x'), (e) => e.code === 'not_signed_in')
})

test('fetchHeldBag maps held_bag rows to a count per item', async () => {
  const supabase = { from: (table) => ({ select: () => Promise.resolve({ data: table === 'held_bag' ? [{ item_id: 'leftovers', count: 2 }, { item_id: 'lifeorb', count: 1 }] : [], error: null }) }) }
  assert.deepEqual(await fetchHeldBag(supabase), { leftovers: 2, lifeorb: 1 })
})

test('fetchHeldBag throws when the read fails', async () => {
  const supabase = { from: () => ({ select: () => Promise.resolve({ data: null, error: { message: 'denied' } }) }) }
  await assert.rejects(fetchHeldBag(supabase), /denied/)
})
