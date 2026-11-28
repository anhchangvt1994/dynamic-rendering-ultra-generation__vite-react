import test from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeAutoConfig } from '../auto/schema.mjs'
import { selectOpeningFormation } from '../auto/formation.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { learnsetFor } from '../data/canonicalLearnsets.mjs'
import { energyCost } from './constants.mjs'
import { emergencyOptions, replaceEmergencyMove } from './emergencyMove.mjs'
import { createBattle, makeCombatant } from './state.mjs'
import { decideAutoCommands, decideAutoReplacement } from './auto.mjs'
import { planEmergencyAuto } from '../session/emergencyAuto.mjs'
import { handle } from '../session/aiProtocol.mjs'

const mv = (id) => ({ id, energyCost: Math.min(20, energyCost(MOVES[id]?.pp ?? 15)) })

function buildMirroredPair() {
  const a1 = makeCombatant({
    uid: 'a1', side: 0, species: 143, level: 50, types: ['normal'],
    stats: { hp: 360, atk: 110, def: 130, spa: 60, spd: 130, spe: 55 },
    moves: [mv('body-slam'), mv('protect'), mv('reflect'), mv('recover')],
  })
  const a2 = makeCombatant({
    uid: 'a2', side: 0, species: 65, level: 50, types: ['psychic'],
    stats: { hp: 200, atk: 50, def: 70, spa: 170, spd: 100, spe: 150 },
    moves: [mv('psychic'), mv('focus-blast'), mv('nasty-plot')],
  })
  const b1 = makeCombatant({
    uid: 'b1', side: 1, species: 143, level: 50, types: ['normal'],
    stats: { hp: 360, atk: 110, def: 130, spa: 60, spd: 130, spe: 55 },
    moves: [mv('body-slam'), mv('protect'), mv('reflect'), mv('recover')],
  })
  const b2 = makeCombatant({
    uid: 'b2', side: 1, species: 65, level: 50, types: ['psychic'],
    stats: { hp: 200, atk: 50, def: 70, spa: 170, spd: 100, spe: 150 },
    moves: [mv('psychic'), mv('focus-blast'), mv('nasty-plot')],
  })
  const s = createBattle({
    seed: 7, mode: '2v2', startCol: 1,
    sides: [{ name: 'A', team: [a1, a2] }, { name: 'B', team: [b1, b2] }],
  })
  s.started = true
  s.sides[0].team[0].pos = { lane: 1, col: 0 }
  s.sides[0].team[1].pos = { lane: 2, col: 2 }
  s.sides[1].team[0].pos = { lane: 1, col: 0 }
  s.sides[1].team[1].pos = { lane: 2, col: 2 }
  s.tacticalRoles = {
    a1: { primary: 'tank', secondary: null },
    a2: { primary: 'ranged', secondary: null },
    b1: { primary: 'tank', secondary: null },
    b2: { primary: 'ranged', secondary: null },
  }
  return s
}

test('decideAutoCommands produces mirrored decisions for side 0 and side 1 on a symmetric board', () => {
  const s = buildMirroredPair()
  // Break exact RNG speed tie cleanly so both mirrored evaluations test identical priority order
  s.sides[0].team[1].stats.spe = 160
  s.sides[1].team[1].stats.spe = 140
  const sMirror = structuredClone(s)
  sMirror.sides = [structuredClone(s.sides[1]), structuredClone(s.sides[0])]
  for (const c of sMirror.sides[0].team) c.side = 0
  for (const c of sMirror.sides[1].team) c.side = 1
  const cfg0 = sanitizeAutoConfig({ v: 1, rolesByPokemon: s.tacticalRoles })
  const out0 = decideAutoCommands(s, cfg0, { side: 0, maxJoints: 6, maxReplies: 2 })
  const out1 = decideAutoCommands(sMirror, cfg0, { side: 1, maxJoints: 6, maxReplies: 2 })
  assert.equal(out0.commands.length, 2)
  assert.equal(out1.commands.length, 2)
  assert.ok(out0.commands.every((c) => c.uid.startsWith('a')), 'out0 commands belong to side 0')
  assert.ok(out1.commands.every((c) => c.uid.startsWith('a')), 'out1 commands belong to mirrored team on side 1')
  assert.deepEqual(
    out1.commands.map((c) => ({ uid: c.uid, move: c.move, use: c.use?.move })),
    out0.commands.map((c) => ({ uid: c.uid, move: c.move, use: c.use?.move })),
    'side 1 and side 0 make identical tactical decisions when sides are mirrored'
  )
})

test('decideAutoReplacement supports side 1 with role-aware survival and non-colliding placement', () => {
  const s = buildMirroredPair()
  const b3 = makeCombatant({
    uid: 'b3', side: 1, species: 68, level: 50, types: ['fighting'],
    stats: { hp: 310, atk: 160, def: 110, spa: 60, spd: 100, spe: 95 },
    moves: [mv('close-combat'), mv('earthquake')],
  })
  s.sides[1].team.push(b3)
  s.sides[1].team[0].fainted = true
  s.sides[1].team[0].hp = 0
  s.sides[1].team[1].pos = { lane: 0, col: 1 }
  s.tacticalRoles.b3 = { primary: 'tank', secondary: null }
  s.phase = 'replace'
  s.pending = [{ side: 1, slot: 0 }]

  const picks = decideAutoReplacement(s, [{ slot: 0 }], sanitizeAutoConfig({ v: 1, rolesByPokemon: s.tacticalRoles }), { side: 1 })
  assert.equal(picks.length, 1)
  assert.equal(picks[0].uid, 'b3')
  assert.deepEqual(picks[0].pos, { lane: 0, col: 0 }, 'side-1 tank enters directly in front of surviving partner')
})

test('side-1 Auto can use canonical emergency move swap once per battle without touching DB', () => {
  const s = createBattle({
    seed: 9, mode: '1v1',
    sides: [
      { name: 'A', team: [makeCombatant({ uid: 'a1', side: 0, species: 1002, level: 50, types: ['dark', 'ice'], stats: { hp: 250, atk: 120, def: 90, spa: 90, spd: 90, spe: 130 }, moves: [mv('crunch')] })] },
      { name: 'B', team: [makeCombatant({ uid: 'b1', side: 1, species: 65, level: 50, types: ['psychic'], stats: { hp: 200, atk: 50, def: 70, spa: 150, spd: 100, spe: 120 }, moves: [mv('psychic'), mv('reflect')] })] },
    ],
  })
  // Default (player manual): side 1 blocked; with allowSide: 1: allowed using canonical Alakazam learnset
  assert.equal(emergencyOptions(s, 'b1', learnsetFor(65).map((move) => ({ move }))).eligible, false)
  const plan = planEmergencyAuto(s, null, { side: 1 })
  assert.equal(plan.length, 1)
  assert.equal(plan[0].uid, 'b1')
  assert.ok(learnsetFor(65).includes(plan[0].moveId))
  assert.ok(MOVES[plan[0].moveId].cls !== 'status')

  replaceEmergencyMove(s, plan[0].uid, plan[0].slot, plan[0].moveId, learnsetFor(65).map((move) => ({ move })), { allowSide1: true })
  assert.deepEqual(planEmergencyAuto(s, null, { side: 1 }), [], 'only once per Pokémon per battle')

  // Opening formation for side 1 works cleanly with tactical worker protocol
  const f1 = selectOpeningFormation(s.sides[1].team, s.sides[0].team, '1v1', null)
  assert.equal(f1.activeUids.length, 1)
  const h = handle({ id: 4, type: 'choose', state: s, side: 1, opts: { tactical: true, config: { rolesByPokemon: s.tacticalRoles }, maxJoints: 6, maxReplies: 2 } })
  assert.equal(h.type, 'commands')
  assert.equal(h.commands.length, 1)
})
