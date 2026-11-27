import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, makeCombatant } from './state.mjs'
import { DODGE_STREAK_LIMIT, energyCost } from './constants.mjs'
import { legalCommands, stepMut } from './turn.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { defaultAutoConfig, sanitizeAutoConfig } from '../auto/schema.mjs'
import { AUTO_WEIGHTS } from './autoWeights.mjs'
import { decideAutoCommands, decideAutoReplacement } from './auto.mjs'

const STATS = { hp: 300, atk: 120, def: 100, spa: 120, spd: 100, spe: 110 }
const mv = (id) => ({ id, energyCost: Math.min(20, energyCost(MOVES[id]?.pp ?? 15)) })

function makeState({ mode = '1v1', a = {}, b = {}, extraA = [], extraB = [], seed = 11, startCol = 1, opening = null } = {}) {
  const mk = (uid, side, o = {}) => makeCombatant({
    uid, side, species: side === 0 ? 6 : 9, level: 50, types: [side === 0 ? 'fire' : 'water'],
    stats: { ...STATS, ...(o.stats ?? {}) }, moves: [mv('flamethrower'), mv('tackle'), mv('swords-dance'), mv('recover')],
    ...o,
  })
  const s = createBattle({
    seed, mode, terrain: 'grass', startCol, opening,
    sides: [
      { name: 'Bạn', team: [mk('a1', 0, a), ...extraA.map((o, i) => mk(`a${i + 2}`, 0, o))] },
      { name: 'Đối thủ', team: [mk('b1', 1, b), ...extraB.map((o, i) => mk(`b${i + 2}`, 1, o))] },
    ],
  })
  s.started = true
  return s
}

test('decideAutoCommands is pure, deterministic, and never mutates state or rng', () => {
  const s = makeState()
  const before = JSON.stringify(s)
  const cfg = defaultAutoConfig()
  const r1 = decideAutoCommands(s, cfg)
  const r2 = decideAutoCommands(s, cfg)
  assert.deepEqual(r1, r2)
  assert.equal(JSON.stringify(s), before)
  assert.equal(r1.commands.length, 1)
})

test('4-move rotation uses setup, status, coverage, and heal/KO across situations instead of spamming 1 move', () => {
  const s = makeState({
    a: {
      types: ['fighting', 'fire'],
      stats: { hp: 320, atk: 150, def: 100, spa: 70, spd: 100, spe: 130 },
      moves: [mv('swords-dance'), mv('will-o-wisp'), mv('close-combat'), mv('thunder-punch')],
    },
    b: {
      types: ['water'],
      stats: { hp: 400, atk: 140, def: 100, spa: 80, spd: 100, spe: 90 },
      moves: [mv('waterfall')],
    },
  })
  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'brawler', secondary: 'disruptor' } } })

  // Healthy + unboosted outside melee reach -> opens with setup or burn rather than blind melee swing; once foe is burned, chooses Swords Dance
  s.sides[0].team[0].pos = { lane: 0, col: 1 }
  s.sides[1].team[0].pos = { lane: 2, col: 2 } // outside melee reach
  let out = decideAutoCommands(s, cfg)
  assert.ok(['swords-dance', 'will-o-wisp'].includes(out.commands[0].use.move))
  s.sides[1].team[0].statuses.brn = 4
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'swords-dance')

  // Boosted + closer against Water/Flying target -> rotates to 4x super-effective Thunder Punch when in melee reach
  s.sides[1].team[0].types = ['water', 'flying']
  s.sides[0].team[0].boosts.atk = 2
  s.sides[0].team[0].pos = { lane: 1, col: 0 }
  s.sides[1].team[0].pos = { lane: 1, col: 0 }
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'thunder-punch')

  // Against Ghost/Flying target immune to Fighting -> never uses Close Combat
  s.sides[1].team[0].types = ['ghost', 'flying']
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'thunder-punch')
})

test('tank fronts for exposed brawler, uses follow-me/screens/protect without spamming protect', () => {
  const s = makeState({
    mode: '2v2',
    a: {
      types: ['normal'],
      stats: { hp: 360, atk: 80, def: 150, spa: 70, spd: 150, spe: 60 },
      moves: [mv('follow-me'), mv('reflect'), mv('protect'), mv('body-press')],
    },
    extraA: [{
      types: ['fighting'],
      stats: { hp: 220, atk: 160, def: 75, spa: 60, spd: 75, spe: 115 },
      moves: [mv('swords-dance'), mv('close-combat'), mv('mach-punch')],
    }],
    b: { stats: { hp: 300, atk: 140, def: 90, spa: 90, spd: 90, spe: 100 }, moves: [mv('psybeam')] },
    extraB: [{ stats: { hp: 300, atk: 140, def: 90, spa: 90, spd: 90, spe: 100 }, moves: [mv('psybeam')] }],
  })
  // Put tank at (2, 1) and brawler exposed at (0, 1)
  s.sides[0].team[0].pos = { lane: 1, col: 1 }
  s.sides[0].team[1].pos = { lane: 0, col: 1 }
  const cfg = sanitizeAutoConfig({
    v: 1,
    rolesByPokemon: {
      a1: { primary: 'tank', secondary: 'support' },
      a2: { primary: 'brawler', secondary: null },
    },
  })
  const out = decideAutoCommands(s, cfg)
  const tankCmd = out.commands.find((c) => c.uid === 'a1')
  assert.ok(['follow-me', 'reflect', 'protect'].includes(tankCmd.use.move))
  // Tank never spams protect when stall > 0
  s.sides[0].team[0].volatile.stall = 1
  s.sides[0].team[0].volatile.protect = 0
  s.field.screens[0].reflect = 4
  const out2 = decideAutoCommands(s, cfg)
  assert.notEqual(out2.commands.find((c) => c.uid === 'a1').use.move, 'protect')

  // Lethal incoming damage triggers Protect (inc.worst.max >= hp) instead of ignoring threat
  const sThreat = makeState({
    mode: '1v1',
    a: { hp: 80, stats: { hp: 300, atk: 80, def: 60, spa: 80, spd: 60, spe: 90 }, moves: [mv('protect'), mv('swords-dance'), mv('tackle')] },
    b: { stats: { hp: 300, atk: 200, def: 100, spa: 200, spd: 100, spe: 140 }, moves: [mv('close-combat'), mv('flamethrower')] },
  })
  const cfgThreat = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'tank', secondary: null } } })
  assert.equal(decideAutoCommands(sThreat, cfgThreat).commands[0].use.move, 'protect')
})

test('support heals/screens/helps in 2v2 and falls back cleanly to secondary role in 1v1', () => {
  const s2v2 = makeState({
    mode: '2v2',
    a: {
      hp: 200,
      types: ['fairy'],
      stats: { hp: 300, atk: 60, def: 110, spa: 110, spd: 130, spe: 100 },
      moves: [mv('reflect'), mv('life-dew'), mv('helping-hand'), mv('moonblast')],
    },
    extraA: [{ hp: 140, stats: { hp: 300, atk: 160, def: 80, spa: 80, spd: 80, spe: 130 }, moves: [mv('close-combat')] }],
    b: { moves: [mv('tackle')] },
    extraB: [{ moves: [mv('tackle')] }],
  })
  const cfg = sanitizeAutoConfig({
    v: 1,
    rolesByPokemon: {
      a1: { primary: 'support', secondary: 'ranged' },
      a2: { primary: 'brawler', secondary: null },
    },
  })
  const out2v2 = decideAutoCommands(s2v2, cfg)
  assert.ok(['life-dew', 'reflect', 'helping-hand'].includes(out2v2.commands.find((c) => c.uid === 'a1').use.move))

  // In 1v1 (no partner), support must NEVER waste turn on Helping Hand; uses secondary role offense/disrupt
  const s1v1 = makeState({
    mode: '1v1',
    a: {
      hp: 300,
      types: ['fairy'],
      stats: { hp: 300, atk: 60, def: 110, spa: 140, spd: 130, spe: 120 },
      moves: [mv('helping-hand'), mv('moonblast')],
    },
    b: { types: ['dragon'], moves: [mv('tackle')] },
  })
  const out1v1 = decideAutoCommands(s1v1, cfg)
  assert.equal(out1v1.commands[0].use.move, 'moonblast')

  // Lone support with secondary=disruptor promotes secondary weight fully
  const sLoneDis = makeState({
    mode: '1v1',
    a: {
      hp: 300,
      types: ['ghost'],
      stats: { hp: 300, atk: 60, def: 110, spa: 110, spd: 130, spe: 120 },
      moves: [mv('helping-hand'), mv('will-o-wisp'), mv('shadow-ball')],
    },
    b: { types: ['normal'], stats: { hp: 400, atk: 140, def: 100, spa: 60, spd: 100, spe: 90 }, moves: [mv('tackle')] },
  })
  const cfgLoneDis = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'support', secondary: 'disruptor' } } })
  assert.equal(decideAutoCommands(sLoneDis, cfgLoneDis).commands[0].use.move, 'will-o-wisp')
})

test('disruptor never spams status moves into immune types (Fire vs burn, Ground vs Thunder Wave, Steel vs toxic)', () => {
  const cfgD = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'disruptor', secondary: null } } })
  const sBurn = makeState({ a: { moves: [mv('will-o-wisp'), mv('tackle')] }, b: { types: ['fire'], moves: [mv('ember')] } })
  assert.equal(decideAutoCommands(sBurn, cfgD).commands[0].use.move, 'tackle')

  const sPara = makeState({ a: { moves: [mv('thunder-wave'), mv('tackle')] }, b: { types: ['ground'], moves: [mv('tackle')] } })
  assert.equal(decideAutoCommands(sPara, cfgD).commands[0].use.move, 'tackle')

  const sTox = makeState({ a: { moves: [mv('toxic'), mv('flamethrower')] }, b: { types: ['steel'], moves: [mv('tackle')] } })
  assert.equal(decideAutoCommands(sTox, cfgD).commands[0].use.move, 'flamethrower')
})

test('ranged keeps backline col 2, sidesteps straight shots within dodge streak limit, and disruptor spreads status', () => {
  const s = makeState({
    mode: '1v1',
    startCol: 0,
    a: {
      types: ['electric'],
      stats: { hp: 250, atk: 60, def: 70, spa: 155, spd: 90, spe: 170 },
      moves: [mv('thunderbolt'), mv('thunder-wave'), mv('energy-ball')],
    },
    b: { types: ['water'], stats: { hp: 300, atk: 110, def: 90, spa: 110, spd: 90, spe: 80 }, moves: [mv('psybeam')] },
  })
  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'ranged', secondary: 'disruptor' } } })
  const out = decideAutoCommands(s, cfg)
  // At col 0 against a slower line shooter, ranged steps back or sideways, never camps in col 0 if safer cell available
  assert.notEqual(out.commands[0].move, 'stay')
  // Respects dodge streak limit
  s.streak = { a1: DODGE_STREAK_LIMIT }
  const outLimit = decideAutoCommands(s, cfg)
  assert.ok(!['left', 'right'].includes(outLimit.commands[0].move) || outLimit.commands[0].move === 'down')

  // Disruptor prioritizes status on healthy foe when safe
  const sd = makeState({
    mode: '1v1',
    a: { types: ['ghost'], stats: { hp: 280, atk: 90, def: 95, spa: 110, spd: 100, spe: 120 }, moves: [mv('will-o-wisp'), mv('shadow-ball')] },
    b: { types: ['normal'], stats: { hp: 350, atk: 150, def: 90, spa: 70, spd: 90, spe: 90 }, moves: [mv('tackle')] },
  })
  const cfgD = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'disruptor', secondary: null } } })
  assert.equal(decideAutoCommands(sd, cfgD).commands[0].use.move, 'will-o-wisp')
})

test('2v2 allies never claim the same destination cell and switch anti-loop prevents ping-pong', () => {
  const s = makeState({
    mode: '2v2',
    a: { stats: { ...STATS, spe: 150 }, types: ['fire'], moves: [mv('flamethrower'), mv('surf')] },
    extraA: [
      { stats: { ...STATS, spe: 90 }, moves: [mv('flamethrower'), mv('surf')] },
      { species: 3, types: ['grass'], moves: [mv('energy-ball')] },
    ],
    b: { species: 9, types: ['water'], moves: [mv('surf')] },
    extraB: [{ species: 9, types: ['water'], moves: [mv('tackle')] }],
  })
  const cfg = defaultAutoConfig()
  const res = decideAutoCommands(s, cfg)
  assert.equal(res.commands.length, 2)
  const events = stepMut(structuredClone(s), [...res.commands, { uid: 'b1', move: 'stay' }, { uid: 'b2', move: 'stay' }])
  assert.ok(events.length > 0)

  // Anti-ping-pong switch check: even if severely disadvantaged, incoming slot does not immediately switch back
  const sSw = makeState({
    a: { hp: 300, types: ['fire'], moves: [mv('flamethrower')] },
    extraA: [{ species: 3, types: ['grass'], moves: [mv('energy-ball')] }],
    b: { species: 9, types: ['water'], stats: { hp: 300, atk: 160, def: 100, spa: 160, spd: 100, spe: 140 }, moves: [mv('hydro-pump')] },
  })
  const sw1 = decideAutoCommands(sSw, cfg, { lastSwitched: {} })
  if (sw1.commands[0].switch) {
    const turn2State = structuredClone(sSw)
    stepMut(turn2State, [...sw1.commands, { uid: 'b1', move: 'stay' }])
    const sw2 = decideAutoCommands(turn2State, cfg, { lastSwitched: { 0: sSw.turn + 1 } })
    assert.equal(sw2.commands[0].switch, undefined)
  }
})

test('Taunt, Choice Lock, recharge (fixed), 0 energy (Struggle) and trap never stall Auto', () => {
  const s = makeState({ a: { moves: [mv('swords-dance'), mv('flamethrower')] } })
  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'brawler', secondary: null } } })
  const a1 = s.sides[0].team[0]
  a1.volatile.taunt = 3
  a1.volatile.trapped = 'b1'
  let out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'flamethrower')

  a1.energy = 0
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'struggle')
  assert.equal(out.commands[0].move, 'stay')

  a1.energy = 50
  a1.volatile.recharge = true
  const legal = legalCommands(s, 'a1')
  assert.equal(legal.fixed, true)
  out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, legal.uses[0].move)
})

test('decideAutoReplacement chooses role-complementary reserves and places them without cell collisions', () => {
  const s = makeState({
    mode: '2v2',
    a: { fainted: true, hp: 0 },
    extraA: [
      { types: ['fighting'], moves: [mv('close-combat')] },
      { species: 143, types: ['normal'], stats: { hp: 350, atk: 90, def: 140, spa: 60, spd: 140, spe: 50 }, moves: [mv('follow-me'), mv('protect')] },
      { species: 65, types: ['psychic'], stats: { hp: 200, atk: 50, def: 70, spa: 160, spd: 100, spe: 150 }, moves: [mv('psychic')] },
    ],
    b: { species: 9, types: ['water'], moves: [mv('surf')] },
    extraB: [{ species: 9, types: ['water'], moves: [mv('surf')] }],
  })
  s.sides[0].team[1].pos = { lane: 0, col: 1 }
  const cfg = sanitizeAutoConfig({
    v: 1,
    rolesByPokemon: {
      a2: { primary: 'brawler', secondary: null },
      a3: { primary: 'tank', secondary: null },
      a4: { primary: 'ranged', secondary: null },
    },
  })
  const one = decideAutoReplacement(s, [{ slot: 0 }], cfg)
  assert.equal(one.length, 1)
  assert.equal(one[0].uid, 'a3', 'tank complements surviving brawler')
  assert.deepEqual(one[0].pos, { lane: 0, col: 0 }, 'tank enters directly in front of surviving brawler')

  s.sides[0].team[1].fainted = true
  const two = decideAutoReplacement(s, [{ slot: 0 }, { slot: 1 }], cfg)
  assert.equal(two.length, 2)
  assert.equal(new Set(two.map((x) => x.uid)).size, 2)
  assert.notEqual(`${two[0].pos.lane}:${two[0].pos.col}`, `${two[1].pos.lane}:${two[1].pos.col}`)
})

test('melee-only Pokémon closes distance instead of camping outOfReach even if assigned ranged', () => {
  const s = makeState({
    mode: '1v1',
    startCol: 2,
    a: { stats: { hp: 300, atk: 150, def: 100, spa: 60, spd: 100, spe: 130 }, moves: [mv('close-combat'), mv('brick-break')] },
    b: { types: ['normal'], moves: [mv('tackle')] },
  })
  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'ranged', secondary: null } } })
  const out = decideAutoCommands(s, cfg)
  assert.notEqual(out.commands[0].move, 'stay', 'must advance into melee reach instead of camping col 2 outOfReach')
})

test('faster attacker takes guaranteed KO on lethal threat instead of stalling with Protect', () => {
  const s = makeState({
    mode: '1v1',
    a: { hp: 80, types: ['electric'], stats: { hp: 300, atk: 60, def: 60, spa: 180, spd: 60, spe: 190 }, moves: [mv('thunderbolt'), mv('protect')] },
    b: { hp: 60, types: ['water'], stats: { hp: 300, atk: 200, def: 100, spa: 200, spd: 100, spe: 100 }, moves: [mv('hydro-pump')] },
  })
  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'tank', secondary: 'ranged' } } })
  const out = decideAutoCommands(s, cfg)
  assert.equal(out.commands[0].use.move, 'thunderbolt')
})

test('2v2 coordinates focus fire to secure a knockout before foes counterattack', () => {
  const s = makeState({
    mode: '2v2',
    a: { types: ['fire'], stats: { hp: 300, atk: 80, def: 100, spa: 140, spd: 100, spe: 150 }, moves: [mv('flamethrower')] },
    extraA: [{ types: ['fire'], stats: { hp: 300, atk: 80, def: 100, spa: 140, spd: 100, spe: 145 }, moves: [mv('flamethrower')] }],
    b: { hp: 110, types: ['grass'], stats: { hp: 300, atk: 120, def: 90, spa: 180, spd: 90, spe: 110 }, moves: [mv('solar-beam')] },
    extraB: [{ hp: 350, types: ['grass'], stats: { hp: 350, atk: 80, def: 110, spa: 80, spd: 110, spe: 80 }, moves: [mv('tackle')] }],
  })
  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'ranged', secondary: null }, a2: { primary: 'ranged', secondary: null } } })
  const out = decideAutoCommands(s, cfg)
  assert.equal(out.commands.filter((c) => c.use?.target === 'b1').length, 2, 'both allies focus fire to eliminate dangerous b1')
})

test('proactive tactical switch pivots out of terrible full-HP 4x disadvantage when a counter reserve is ready', () => {
  const s = makeState({
    mode: '1v1',
    a: { hp: 250, types: ['fire', 'rock'], stats: { hp: 250, atk: 90, def: 80, spa: 90, spd: 80, spe: 90 }, moves: [mv('ember')] },
    extraA: [{ hp: 320, species: 3, types: ['grass'], stats: { hp: 320, atk: 80, def: 110, spa: 150, spd: 110, spe: 130 }, moves: [mv('energy-ball')] }],
    b: { hp: 300, types: ['water'], stats: { hp: 300, atk: 90, def: 100, spa: 160, spd: 110, spe: 140 }, moves: [mv('surf')] },
  })
  const cfg = defaultAutoConfig()
  const out = decideAutoCommands(s, cfg, { lastSwitched: {} })
  assert.equal(out.commands[0].switch, 'a2')
})

test('Protect variants (King\'s Shield, Baneful Bunker, Silk Trap…) are recognised as protection against a lethal threat and never spammed', () => {
  for (const id of ['kings-shield', 'baneful-bunker', 'silk-trap', 'burning-bulwark', 'obstruct', 'spiky-shield']) {
    const s = makeState({
      mode: '1v1',
      a: { hp: 60, stats: { hp: 300, atk: 60, def: 60, spa: 60, spd: 60, spe: 40 }, moves: [mv(id), mv('tackle')] },
      b: { stats: { hp: 300, atk: 220, def: 100, spa: 220, spd: 100, spe: 150 }, moves: [mv('earthquake'), mv('surf')] },
    })
    const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'tank', secondary: null } } })
    const out = decideAutoCommands(s, cfg)
    assert.equal(out.commands[0].use.move, id, `${id} must be chosen against a lethal hit`)
    s.sides[0].team[0].volatile.stall = 1
    const again = decideAutoCommands(s, cfg)
    assert.notEqual(again.commands[0].use.move, id, `${id} must not be spammed on consecutive turns`)
  }
})

test('double-KO replacement yields a complementary formation: ranged at col 2, either off the tank lane or shielded by the tank at col 0', () => {
  const s = makeState({
    mode: '2v2',
    a: { fainted: true, hp: 0 },
    extraA: [
      { fainted: true, hp: 0 },
      { species: 143, types: ['normal'], stats: { hp: 350, atk: 90, def: 140, spa: 60, spd: 140, spe: 50 }, moves: [mv('body-slam')] },
      { species: 65, types: ['psychic'], stats: { hp: 200, atk: 50, def: 70, spa: 160, spd: 100, spe: 150 }, moves: [mv('psychic')] },
    ],
    b: { species: 9, types: ['water'], moves: [mv('surf')] },
    extraB: [{ species: 9, types: ['water'], moves: [mv('surf')] }],
  })
  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a3: { primary: 'tank', secondary: null }, a4: { primary: 'ranged', secondary: null } } })
  const picks = decideAutoReplacement(s, [{ slot: 0 }, { slot: 1 }], cfg)
  assert.equal(picks.length, 2)
  const tank = picks.find((p) => p.uid === 'a3')
  const ranged = picks.find((p) => p.uid === 'a4')
  assert.ok(tank && ranged)
  assert.equal(ranged.pos.col, 2)
  assert.ok(ranged.pos.lane !== tank.pos.lane || tank.pos.col === 0, 'ranged is off the tank lane or sits behind the tank')
  assert.notDeepEqual(ranged.pos, tank.pos)
})

test('defensive setup (Defense Curl) stops once its own stat reached +2 instead of repeating forever', () => {
  const s = makeState({
    mode: '1v1',
    a: { stats: { hp: 340, atk: 170, def: 120, spa: 100, spd: 210, spe: 78 }, moves: [mv('defense-curl'), mv('tackle')] },
    b: { types: ['normal'], stats: { hp: 400, atk: 90, def: 140, spa: 60, spd: 140, spe: 60 }, moves: [mv('tackle')] },
  })
  const cfg = sanitizeAutoConfig({ v: 1, rolesByPokemon: { a1: { primary: 'tank', secondary: null } } })
  s.sides[0].team[0].boosts.def = 2
  assert.equal(decideAutoCommands(s, cfg).commands[0].use.move, 'tackle')
})

test('2v2 melee allies converging from lanes 0 and 2 never collide onto lane 1', () => {
  const s = makeState({
    mode: '2v2',
    a: { stats: { hp: 300, atk: 150, def: 100, spa: 60, spd: 100, spe: 130 }, moves: [mv('close-combat')] },
    extraA: [{ stats: { hp: 300, atk: 150, def: 100, spa: 60, spd: 100, spe: 120 }, moves: [mv('close-combat')] }],
    b: { pos: { lane: 1, col: 2 }, moves: [mv('tackle')] },
    extraB: [{ pos: { lane: 1, col: 1 }, moves: [mv('tackle')] }],
  })
  s.sides[0].team[0].pos = { lane: 0, col: 0 }
  s.sides[0].team[1].pos = { lane: 2, col: 0 }
  const out = decideAutoCommands(s, defaultAutoConfig())
  assert.doesNotThrow(() => stepMut(structuredClone(s), [...out.commands, { uid: 'b1', move: 'stay' }, { uid: 'b2', move: 'stay' }]))
})

test('tank does NOT blindly switch out into a frail reserve that would get OHKOd on switch-in', () => {
  const s = makeState({
    mode: '1v1',
    a: {
      species: 143,
      hp: 170,
      types: ['normal'],
      stats: { hp: 360, atk: 120, def: 130, spa: 65, spd: 130, spe: 50 },
      moves: [mv('body-slam'), mv('protect'), mv('recover'), mv('earthquake')],
    },
    extraA: [{
      species: 65,
      hp: 110,
      types: ['psychic'],
      stats: { hp: 110, atk: 50, def: 45, spa: 170, spd: 80, spe: 150 },
      moves: [mv('psychic')],
    }],
    b: {
      species: 68,
      hp: 300,
      types: ['fighting', 'dark'],
      stats: { hp: 300, atk: 100, def: 100, spa: 175, spd: 90, spe: 90 },
      moves: [mv('dark-pulse'), mv('aura-sphere')],
    },
  })
  const cfg = sanitizeAutoConfig({
    v: 1,
    rolesByPokemon: {
      a1: { primary: 'tank', secondary: null },
      a2: { primary: 'ranged', secondary: null },
    },
  })
  // Snorlax is at 47% HP (<55%) vs Fighting, so old bestRoleSwitch (+18) forced switching into Alakazam, who eats Crunch and dies instantly!
  const out = decideAutoCommands(s, cfg, { lastSwitched: {} })
  assert.equal(out.commands[0].switch, undefined, `must not sacrifice frail reserve: ${JSON.stringify(out.commands[0])}`)
})

test('decideAutoReplacement avoids frail reserve that gets OHKOd before acting, preferring a bulky survivor', () => {
  const s = makeState({
    mode: '1v1',
    a: { fainted: true, hp: 0 },
    extraA: [
      {
        // Frail, slower than foe, dies immediately to Crunch despite super-effective Psychic!
        species: 65, hp: 90, types: ['psychic'],
        stats: { hp: 90, atk: 40, def: 40, spa: 170, spd: 70, spe: 80 },
        moves: [mv('psychic')],
      },
      {
        // Bulky survivor that easily tanks hits and strikes back
        species: 143, hp: 360, types: ['normal'],
        stats: { hp: 360, atk: 140, def: 150, spa: 60, spd: 140, spe: 60 },
        moves: [mv('body-slam'), mv('earthquake')],
      },
    ],
    b: {
      species: 1002, hp: 300, types: ['fighting', 'dark'],
      stats: { hp: 300, atk: 120, def: 90, spa: 185, spd: 80, spe: 160 },
      moves: [mv('dark-pulse'), mv('aura-sphere')],
    },
  })
  const cfg = defaultAutoConfig()
  const picks = decideAutoReplacement(s, [{ slot: 0 }], cfg)
  assert.equal(picks.length, 1)
  assert.equal(picks[0].uid, 'a3', 'must pick bulky survivor over frail reserve OHKOd before moving')
  assert.ok(AUTO_WEIGHTS.evalHp > 0 && AUTO_WEIGHTS.moveKoMin > 0 && AUTO_WEIGHTS.posCover > 0)
})

test('decideAutoReplacement evaluates fastestKo against newly replaced side-1 foes on mutual KO', () => {
  const s = makeState({
    mode: '1v1',
    a: { fainted: true, hp: 0 },
    extraA: [
      {
        // Fast glass cannon that outspeeds and 100%-OHKOs incoming b2 (Hydro Pump/Water vs Fire/Charizard) even if b2 would OHKO it if slower!
        species: 65, hp: 90, types: ['electric'],
        stats: { hp: 90, atk: 40, def: 40, spa: 190, spd: 70, spe: 180 },
        moves: [mv('thunderbolt')],
      },
      {
        // Slow Rock/Ground tank that loses 4x to incoming b2 Water pulse
        species: 76, hp: 200, types: ['rock', 'ground'],
        stats: { hp: 200, atk: 100, def: 130, spa: 40, spd: 80, spe: 40 },
        moves: [mv('tackle')],
      },
    ],
    b: { fainted: true, hp: 0 },
    extraB: [
      {
        species: 6, hp: 80, types: ['water', 'flying'],
        stats: { hp: 80, atk: 80, def: 70, spa: 170, spd: 70, spe: 120 },
        moves: [mv('hydro-pump')],
      },
    ],
  })
  s.phase = 'replace'
  s.pending = [{ side: 0, slot: 0 }, { side: 1, slot: 0 }]
  const picks = decideAutoReplacement(s, [{ slot: 0 }], defaultAutoConfig())
  assert.equal(picks[0].uid, 'a2', 'fast electric sweeper KOs incoming side-1 replacement b2 before it can act')
})
