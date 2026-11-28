import test from 'node:test'
import assert from 'node:assert/strict'
import { claimTicket, fetchRematchCounts, finishTicket, getDefeated, getRematchCounts, issueTicket, refreshDefeated, releaseTicket, rolledWithoutDefeated, withoutDefeated } from './progress.mjs'

let n = 0
// a stand-in for supabase.rpc with the server's rules (see 20261125000000_battle_tickets.sql)
const fakeServer = () => {
  const tickets = new Map()
  const beaten = new Set()
  const calls = []
  const err = (message) => ({ data: null, error: { message } })
  const rpc = async (name, a) => {
    calls.push(name)
    if (name === 'battle_issue') {
      const id = `00000000-0000-0000-0000-${String(++n).padStart(12, '0')}`
      tickets.set(id, { kind: a.p_kind, id: a.p_target, region: a.p_region, zone: a.p_zone, slot: 7, seed: 42, status: 'open' })
      return { data: { ticket: id }, error: null }
    }
    if (name === 'battle_claim') {
      const t = tickets.get(a.p_ticket)
      if (!t) return err('missing')
      if (t.status !== 'open') return err('used')
      t.status = 'playing'
      const { status, ...pick } = t
      return { data: pick, error: null }
    }
    if (name === 'battle_finish') {
      const t = tickets.get(a.p_ticket)
      if (t.status !== 'playing') return err('used')
      t.status = a.p_winner === 'player' ? 'won' : 'lost'
      if (t.status === 'won') beaten.add(`${t.kind}:${t.id}`)
      return { data: { status: t.status }, error: null }
    }
    if (name === 'battle_defeated_keys') return { data: [...beaten], error: null }
    return err('unknown')
  }
  return { rpc, calls }
}

test('a ticket opens one battle; claiming it again after leaving finds it used', async () => {
  const sb = fakeServer()
  const t = await issueTicket(sb, { kind: 'gym', id: 'kanto-brock', region: 'kanto' })
  const pick = await claimTicket(sb, t)
  assert.equal(pick.id, 'kanto-brock')
  assert.equal(pick.seed, 42, 'the server picks the seed')
  assert.equal(await claimTicket(sb, t), pick, 'a second mount at once shares the claim')
  assert.equal(sb.calls.filter((c) => c === 'battle_claim').length, 1)
  releaseTicket(t)
  await assert.rejects(claimTicket(sb, t), { code: 'used' })
})

test('the result is reported once and a win hides the opponent', async () => {
  const sb = fakeServer()
  const t = await issueTicket(sb, { kind: 'gym', id: 'kanto-misty' })
  await claimTicket(sb, t)
  assert.deepEqual(await finishTicket(sb, t, 0, 3), { status: 'won' })
  assert.equal(await finishTicket(sb, t, 0, 3), null)
  await refreshDefeated(sb)
  assert.ok(getDefeated().has('gym:kanto-misty'))
})

test('errors arrive as codes with Vietnamese messages', async () => {
  const sb = fakeServer()
  await assert.rejects(claimTicket(sb, '00000000-0000-0000-0000-999999999999'), (e) => e.code === 'missing' && /không hợp lệ/.test(e.message))
  await assert.rejects(issueTicket(null, { kind: 'gym', id: 'x' }), { code: 'not_signed_in' })
})

test('beaten wild pokemon are filtered out of a map draw, while beaten NPCs and gyms persist on the map', () => {
  const beaten = new Set(['gym:kanto-brock', 'npc:n-3', 'pokemon:kanto:25:100'])
  const left = withoutDefeated({
    npcs: [{ id: 'n-3' }, { id: 'n-4' }],
    gyms: [{ id: 'kanto-brock' }, { id: 'kanto-misty' }],
    pokemon: [{ id: 25, zone: 'z', regionId: 'kanto' }, { id: 25, zone: 'z', regionId: 'johto' }],
  }, 100, beaten)
  assert.deepEqual(left.npcs.map((n) => n.id), ['n-3', 'n-4'])
  assert.deepEqual(left.gyms.map((g) => g.id), ['kanto-brock', 'kanto-misty'])
  assert.deepEqual(left.pokemon.map((p) => p.regionId), ['johto'])
  assert.deepEqual(rolledWithoutDefeated({ grass: [25, 16] }, 'kanto', 100, beaten), { grass: [16] })
  assert.deepEqual(rolledWithoutDefeated({ grass: [25, 16] }, 'kanto', 101, beaten), { grass: [25, 16] }, 'the next spawn window rolls anew')
})

test('fetchRematchCounts caches daily per-opponent counts from server', async () => {
  const sb = { rpc: async (name) => name === 'battle_rematch_counts' ? { data: { 'gym:kanto-brock': 2 }, error: null } : { data: [], error: null } }
  const map = await fetchRematchCounts(sb)
  assert.equal(map.get('gym:kanto-brock'), 2)
  assert.equal(getRematchCounts().get('gym:kanto-brock'), 2)
})

// battle_finish replays its stored result, so asking again after a lost answer is safe
const flaky = (failures, message = 'TypeError: Failed to fetch') => {
  let calls = 0
  return {
    get calls() { return calls },
    rpc: async (name) => name !== 'battle_finish' ? { data: [], error: null } : (++calls <= failures ? { data: null, error: { message } } : { data: { status: 'won', rewards: { items: {} } }, error: null }),
  }
}

test('a result lost to the network is sent again until it lands', async () => {
  const sb = flaky(2)
  assert.deepEqual(await finishTicket(sb, 'retry-1', 0, 5, { waits: [0, 0] }), { status: 'won', rewards: { items: {} } })
  assert.equal(sb.calls, 3)
})

test('after every retry fails the result can still be reported later', async () => {
  const sb = flaky(3)
  await assert.rejects(finishTicket(sb, 'retry-2', 0, 5, { waits: [0, 0] }), { code: 'network' })
  assert.equal(sb.calls, 3)
  assert.equal((await finishTicket(sb, 'retry-2', 0, 5, { waits: [0, 0] }))?.status, 'won', 'not swallowed as already reported')
})

test('a refused result is not retried, and a failed ticket can still be retried by the user', async () => {
  const sb = flaky(5, 'bad_result')
  await assert.rejects(finishTicket(sb, 'retry-3', 0, 5, { waits: [0, 0] }), { code: 'bad_result' })
  assert.equal(sb.calls, 1)
})

test('too_fast (e.g. 1-turn Auto x4 win) retries automatically and releases ticket for Thử lại if still failing', async () => {
  const sb = flaky(1, 'too_fast')
  assert.deepEqual(await finishTicket(sb, 'retry-fast-1', 0, 1, { waits: [0, 0] }), { status: 'won', rewards: { items: {} } })
  assert.equal(sb.calls, 2)

  const sb2 = flaky(3, 'too_fast')
  await assert.rejects(finishTicket(sb2, 'retry-fast-2', 0, 1, { waits: [0, 0] }), { code: 'too_fast' })
  assert.equal(sb2.calls, 3)
  assert.equal((await finishTicket(sb2, 'retry-fast-2', 0, 1, { waits: [0, 0] }))?.status, 'won', 'Thử lại is not swallowed')
})
