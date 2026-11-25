import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTO_LIMITS, AUTO_PRESETS, AUTO_SCOPES, AUTO_SPEEDS, AUTO_VERSION,
  STEP_TO_DIR, defaultAutoConfig, presetScript, resolveScript, sanitizeAutoConfig,
} from './schema.mjs'

test('defaultAutoConfig returns clean v1 defaults and STEP_TO_DIR matches engine directions', () => {
  assert.deepEqual(defaultAutoConfig(), {
    v: 1, enabled: false, speed: 1, replace: 'best', scope: 'pokemon', byPokemon: {}, bySlot: {},
  })
  assert.equal(AUTO_VERSION, 1)
  assert.deepEqual(AUTO_SPEEDS, [1, 2, 4])
  assert.deepEqual(AUTO_SCOPES, ['pokemon', 'slot'])
  assert.deepEqual(STEP_TO_DIR, { forward: 'up', back: 'down', laneUp: 'left', laneDown: 'right' })
})

test('sanitizeAutoConfig clamps hostile, malformed and oversized configs inside 16KB and limits', () => {
  const huge = {
    v: 99, enabled: 'yes', speed: 99, replace: 'bogus', scope: 'invalid',
    byPokemon: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [
      `poke-${i}`,
      {
        moveMode: i % 2 ? 'stay' : 'bogus',
        rules: Array.from({ length: 20 }, (__, j) => ({
          id: `r-${i}-${j}`, enabled: true,
          turn: j === 0 ? { kind: 'every', n: 0, offset: -5 } : { kind: 'at', turn: -3 },
          when: [
            { kind: 'selfHpLt', pct: 150 },
            { kind: 'bogusCond', pct: 50 },
            { kind: 'foeHpGt', pct: 20 },
            { kind: 'selfEnergyGe', n: 10 },
          ],
          action: { kind: 'move', moveId: 'flamethrower', target: 'badTarget' },
          step: j === 0 ? 'forward' : 'teleport',
        })),
      },
    ])),
    bySlot: {
      0: { active: true, moveMode: 'stay', rules: [] },
      1: { active: true, moveMode: 'stay', rules: [{ id: 's1', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'slotMove', index: 9 }, step: 'default' }] },
      7: { active: true, moveMode: 'stay', rules: [] },
    },
  }
  const clean = sanitizeAutoConfig(huge)
  assert.equal(clean.v, 1)
  assert.equal(clean.enabled, false)
  assert.equal(clean.speed, 1)
  assert.equal(clean.replace, 'best')
  assert.equal(clean.scope, 'pokemon')
  assert.ok(Object.keys(clean.byPokemon).length <= AUTO_LIMITS.maxPokemon)
  assert.ok(Buffer.byteLength(JSON.stringify(clean), 'utf8') <= AUTO_LIMITS.maxBytes)
  const first = Object.values(clean.byPokemon)[0]
  assert.ok(first.rules.length <= AUTO_LIMITS.maxRules)
  assert.ok(first.rules[0].when.length <= AUTO_LIMITS.maxConditions)
  assert.equal(first.rules[0].when[0].pct, 99)
  assert.equal(first.rules[0].turn.n, 1)
  assert.equal(first.rules[0].step, 'forward')
  assert.equal(first.rules[1].step, 'default')
  assert.equal(first.rules[1].turn.turn, 1)
  assert.equal(clean.bySlot[0], undefined)
  assert.equal(clean.bySlot[7], undefined)
  assert.equal(clean.bySlot[1].rules[0].action.index, 3)
  assert.deepEqual(sanitizeAutoConfig(null), defaultAutoConfig())
})

test('resolveScript honours A/B precedence without contradicting scope mode', () => {
  const pokeScript = { moveMode: 'stay', rules: [{ id: 'p', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest', target: 'auto' }, step: 'default' }] }
  const slotOff = { active: false, moveMode: 'optimal', rules: [{ id: 'sOff', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'buff', target: 'auto' }, step: 'default' }] }
  const slotOn = { active: true, moveMode: 'stay', rules: [{ id: 'sOn', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'heal', target: 'auto' }, step: 'default' }] }

  const cfgA = sanitizeAutoConfig({ v: 1, scope: 'pokemon', byPokemon: { u1: pokeScript }, bySlot: { 1: slotOff, 2: slotOn } })
  assert.equal(resolveScript(cfgA, 'u1', 1).rules[0].id, 'p', 'pokemon scope ignores inactive slot')
  assert.equal(resolveScript(cfgA, 'u1', 2).rules[0].id, 'sOn', 'active slot overrides in pokemon scope')
  assert.deepEqual(resolveScript(cfgA, 'u2', 3), { moveMode: 'optimal', rules: [] })

  const cfgB = sanitizeAutoConfig({ v: 1, scope: 'slot', byPokemon: { u1: pokeScript }, bySlot: { 1: slotOff } })
  assert.equal(resolveScript(cfgB, 'u1', 1).rules[0].id, 'sOff', 'slot scope uses slot script even when active=false')
  assert.deepEqual(resolveScript(cfgB, 'u1', 3), { moveMode: 'optimal', rules: [] }, 'slot scope does not fall through to byPokemon')
})

test('all 3 presets exist and sanitize cleanly', () => {
  assert.deepEqual(AUTO_PRESETS.map((p) => p.id), ['fast', 'buffAttack', 'holdStatus'])
  for (const p of AUTO_PRESETS) {
    const s = presetScript(p.id)
    assert.ok(s.rules.length >= 1, p.id)
    const clean = sanitizeAutoConfig({ v: 1, byPokemon: { a: s } })
    assert.equal(clean.byPokemon.a.rules.length, s.rules.length, p.id)
  }
})

test('sanitized payload fits inside Postgres 16384-byte jsonb::text expansion (spaces after : and ,)', () => {
  const huge = {
    v: 1,
    byPokemon: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [
      `uuid-${String(i).padStart(8, '0')}`,
      {
        moveMode: 'optimal',
        rules: Array.from({ length: 12 }, (__, j) => ({
          id: `r${j}`, enabled: true, turn: { kind: 'every', n: 2, offset: 1 },
          when: [{ kind: 'selfHpLt', pct: 40 }, { kind: 'foeStatus', has: false, status: 'brn' }],
          action: { kind: 'move', moveId: 'flamethrower', target: 'auto' }, step: 'optimal',
        })),
      },
    ])),
  }
  const clean = sanitizeAutoConfig(huge)
  const pgSimulated = JSON.stringify(clean).replace(/([,:])/g, '$1 ')
  assert.ok(Buffer.byteLength(pgSimulated, 'utf8') <= 16384, `pg text len=${Buffer.byteLength(pgSimulated, 'utf8')}`)
})
