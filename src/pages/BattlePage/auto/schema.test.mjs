import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTO_LIMITS, AUTO_SPEEDS, AUTO_VERSION,
  defaultAutoConfig, sanitizeAutoConfig,
} from './schema.mjs'
import { TACTICAL_ROLES, ROLE_META, rolesForMember, suggestRolesFor } from './roles.mjs'

test('defaultAutoConfig returns clean v1 tactical-role defaults', () => {
  assert.deepEqual(defaultAutoConfig(), {
    v: 1, enabled: false, speed: 1, rolesByPokemon: {},
  })
  assert.equal(AUTO_VERSION, 1)
  assert.deepEqual(AUTO_SPEEDS, [1, 2, 4])
  assert.deepEqual(TACTICAL_ROLES, ['tank', 'support', 'brawler', 'ranged', 'disruptor'])
  for (const r of TACTICAL_ROLES) assert.ok(ROLE_META[r]?.label && ROLE_META[r]?.soccer)
})

test('sanitizeAutoConfig migrates legacy rule configs, deduplicates secondary===primary, and drops bogus roles inside 16KB', () => {
  const legacy = {
    v: 99, enabled: true, speed: 4, replace: 'order', scope: 'slot',
    byPokemon: { u1: { moveMode: 'stay', rules: [] } },
    rolesByPokemon: {
      u1: { primary: 'tank', secondary: 'tank' },
      u2: { primary: 'brawler', secondary: 'ranged' },
      u3: { primary: 'bogus', secondary: 'support' },
      u4: { primary: 'support', secondary: 'nope' },
      '   ': { primary: 'tank', secondary: null },
      ...Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`poke-${i}`, { primary: 'ranged', secondary: 'disruptor' }])),
    },
  }
  const clean = sanitizeAutoConfig(legacy)
  assert.equal(clean.v, 1)
  assert.equal(clean.enabled, true)
  assert.equal(clean.speed, 4)
  assert.equal(clean.byPokemon, undefined)
  assert.equal(clean.scope, undefined)
  assert.deepEqual(clean.rolesByPokemon.u1, { primary: 'tank', secondary: null })
  assert.deepEqual(clean.rolesByPokemon.u2, { primary: 'brawler', secondary: 'ranged' })
  assert.equal(clean.rolesByPokemon.u3, undefined)
  assert.deepEqual(clean.rolesByPokemon.u4, { primary: 'support', secondary: null })
  assert.ok(Object.keys(clean.rolesByPokemon).length <= AUTO_LIMITS.maxPokemon)
  const pgSimulated = JSON.stringify(clean).replace(/([,:])/g, '$1 ')
  assert.ok(new TextEncoder().encode(pgSimulated).length <= AUTO_LIMITS.maxBytes)
  assert.deepEqual(sanitizeAutoConfig(null), defaultAutoConfig())
})

test('sanitizeAutoConfig runs without Node Buffer global (browser compatibility)', () => {
  const prev = globalThis.Buffer
  globalThis.Buffer = undefined
  try {
    const clean = sanitizeAutoConfig({ v: 1, enabled: true, speed: 4, rolesByPokemon: { u1: { primary: 'tank', secondary: 'support' } } })
    assert.deepEqual(clean.rolesByPokemon.u1, { primary: 'tank', secondary: 'support' })
  } finally {
    globalThis.Buffer = prev
  }
})

test('suggestRolesFor derives sensible roles from stats and moveset, and rolesForMember falls back to suggestion', () => {
  const tank = suggestRolesFor({ stats: { hp: 200, atk: 80, def: 150, spa: 70, spd: 140, spe: 40 }, moves: ['follow-me', 'protect', 'body-press', 'recover'] })
  assert.equal(tank.primary, 'tank')

  const support = suggestRolesFor({ stats: { hp: 180, atk: 60, def: 100, spa: 90, spd: 130, spe: 85 }, moves: ['reflect', 'light-screen', 'life-dew', 'helping-hand'] })
  assert.equal(support.primary, 'support')

  const brawler = suggestRolesFor({ stats: { hp: 140, atk: 165, def: 95, spa: 60, spd: 85, spe: 105 }, moves: ['swords-dance', 'close-combat', 'mach-punch', 'iron-head'] })
  assert.equal(brawler.primary, 'brawler')

  const ranged = suggestRolesFor({ stats: { hp: 120, atk: 65, def: 70, spa: 175, spd: 100, spe: 160 }, moves: ['psybeam', 'flamethrower', 'energy-ball', 'dazzling-gleam'] })
  assert.equal(ranged.primary, 'ranged')

  const disrupt = suggestRolesFor({ stats: { hp: 130, atk: 90, def: 90, spa: 95, spd: 95, spe: 125 }, moves: ['will-o-wisp', 'thunder-wave', 'knock-off', 'hex'] })
  assert.equal(disrupt.primary, 'disruptor')

  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { u1: { primary: 'tank', secondary: 'support' } } })
  assert.deepEqual(rolesForMember(cfg, 'u1', { moves: ['close-combat'] }), { primary: 'tank', secondary: 'support', autoSuggested: false })
  const auto = rolesForMember(cfg, 'u2', { stats: { hp: 120, atk: 65, def: 70, spa: 175, spd: 100, spe: 160 }, moves: ['flamethrower'] })
  assert.equal(auto.primary, 'ranged')
  assert.equal(auto.autoSuggested, true)
})
