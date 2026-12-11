import test from 'node:test'
import assert from 'node:assert/strict'
import { loadBattleInputs } from './startup.mjs'

test('team loading starts before slow ticket and configuration requests resolve', async () => {
  const started = []
  let release
  const ticket = new Promise((resolve) => { release = resolve })
  const result = loadBattleInputs({
    claim: () => { started.push('ticket'); return ticket },
    config: async () => { started.push('config'); return { enabled: true } },
    team: async () => { started.push('team'); return ['pokemon'] },
  })
  await Promise.resolve()
  assert.deepEqual(started.sort(), ['config', 'team', 'ticket'])
  release({ seed: 7 })
  assert.deepEqual(await result, { pick: { seed: 7 }, autoCfg: { enabled: true }, team: ['pokemon'] })
})
