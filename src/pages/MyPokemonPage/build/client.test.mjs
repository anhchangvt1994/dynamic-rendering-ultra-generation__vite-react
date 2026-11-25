import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchBuild, setMove, useItem } from './client.mjs'

const fake = (result) => {
  const calls = []
  return {
    calls,
    rpc: async (name, args) => {
      calls.push([name, args])
      return result
    },
  }
}

test('mutations send the operation id and the choice only', async () => {
  const supabase = fake({ data: { level: 5 }, error: null })
  const deps = { mode: 'server', supabase }
  await setMove(deps, 'op1', 'i1', 2, 'tackle')
  await useItem(deps, 'op2', 'i1', 'bottle-cap', 1)
  assert.deepEqual(supabase.calls, [
    [
      'pokemon_set_move',
      { p_operation: 'op1', p_individual: 'i1', p_slot: 2, p_move: 'tackle' },
    ],
    [
      'pokemon_use_item',
      {
        p_operation: 'op2',
        p_individual: 'i1',
        p_item: 'bottle-cap',
        p_stat: 1,
      },
    ],
  ])
})

test('server errors map to Vietnamese codes; guests are refused', async () => {
  const deps = {
    mode: 'server',
    supabase: fake({ data: null, error: { message: 'iv_maxed' } }),
  }
  await assert.rejects(useItem(deps, 'o', 'i', 'rare-candy'), {
    code: 'iv_maxed',
    message: 'Chỉ số này đã tối đa',
  })
  await assert.rejects(fetchBuild({ mode: 'guest' }, 'i'), {
    code: 'build_unavailable',
  })
  const net = {
    mode: 'server',
    supabase: fake({ data: null, error: { message: 'fetch failed' } }),
  }
  await assert.rejects(fetchBuild(net, 'i'), { code: 'network' })
})

test('trainEv and roomTrain send expected RPC args and map training error codes', async () => {
  const mod = await import('./client.mjs')
  assert.equal(mod.trainIv, undefined)
  const supabase = fake({ data: { trainingPoints: 40 }, error: null })
  const deps = { mode: 'server', supabase }
  await mod.trainEv(deps, 'op3', 'i1', 2)
  await mod.roomTrain(deps, 'op4', 'i1', 5)
  assert.deepEqual(supabase.calls, [
    ['pokemon_train_ev', { p_operation: 'op3', p_individual: 'i1', p_stat: 2 }],
    ['pokemon_room_train', { p_operation: 'op4', p_individual: 'i1', p_stat: 5 }],
  ])
  for (const code of ['ev_maxed', 'not_enough_tp', 'train_daily_limit', 'too_hungry', 'too_dirty', 'too_tired']) {
    const errDeps = { mode: 'server', supabase: fake({ data: null, error: { message: code } }) }
    await assert.rejects(mod.roomTrain(errDeps, 'op', 'i1'), (e) => e.code === code && e.message.length > 4)
  }
})
