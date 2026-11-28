import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, makeCombatant } from '../engine/state.mjs'
import { decideAutoCommands } from '../engine/auto.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { planEmergencyAuto } from './emergencyAuto.mjs'

const mk = (uid, side, species, types, moves, learn = null) => makeCombatant({
  uid, side, species, level: 50, types,
  stats: { hp: 140, atk: 70, def: 80, spa: 150, spd: 110, spe: 130 },
  moves: moves.map(id => ({ id, energyCost: 10 })),
  build: { moves: [...moves], battleLearnset: learn ? learn.map(move => ({ move })) : null },
})

test('planEmergencyAuto is pure, deterministic, prefers status slot then last slot, and picks highest power then id', () => {
  const p1 = mk('p1', 0, 65, ['psychic'], ['psychic', 'reflect', 'future-sight', 'zen-headbutt'], ['shadow-ball', 'focus-blast', 'energy-ball', 'dazzling-gleam'])
  const p2 = mk('p2', 0, 150, ['psychic'], ['psychic', 'future-sight'], ['aura-sphere', 'flamethrower', 'ice-beam'])
  const f1 = mk('f1', 1, 1002, ['dark', 'ice'], ['tackle'], ['surf'])
  const s = createBattle({ seed: 5, mode: '2v2', sides: [{ team: [p1, p2] }, { team: [f1] }] })
  const before = structuredClone(s)
  const plan = planEmergencyAuto(s)
  assert.deepEqual(s, before)
  assert.deepEqual(plan, [
    { uid: 'p1', slot: 1, moveId: 'focus-blast' },
    { uid: 'p2', slot: 1, moveId: 'flamethrower' },
  ])
})

test('planEmergencyAuto skips enemy side, skips unavailable learnset, and ties break by move id', () => {
  const p1 = mk('p1', 0, 65, ['psychic'], ['psychic'], null)
  const p2 = mk('p2', 0, 65, ['psychic'], ['psychic', 'zen-headbutt'], ['aura-sphere', 'brick-break', 'energy-ball'])
  const f1 = mk('f1', 1, 1002, ['dark', 'ice'], ['foul-play'], ['surf'])
  const s = createBattle({ seed: 7, mode: '2v2', sides: [{ team: [p1, p2] }, { team: [f1] }] })
  // aura-sphere (80) vs energy-ball (90) -> energy-ball; wait test tie break with aura-sphere (80) & dazzling-gleam (80)
  p2.build.battleLearnset = [{ move: 'dazzling-gleam' }, { move: 'aura-sphere' }]
  const plan = planEmergencyAuto(s)
  assert.deepEqual(plan, [{ uid: 'p2', slot: 1, moveId: 'aura-sphere' }])
})

test('Auto rescues support-only survivor with an effective attack, but preserves swap for an effective moveset',()=>{
 const p=mk('p',0,143,['normal'],['reflect','rest'],['recover','psychic','focus-blast'])
 const f=mk('f',1,1002,['dark','ice'],['tackle'])
 const s=createBattle({seed:4,mode:'1v1',sides:[{team:[p]},{team:[f]}]})
 assert.deepEqual(planEmergencyAuto(s),[{uid:'p',slot:0,moveId:'focus-blast'}])
 s.sides[0].team[0].moves=[{id:'tackle',energyCost:10}]
 assert.deepEqual(planEmergencyAuto(s),[])
})

test('when Auto replaces a move on an immune mon, decideAutoCommands immediately uses the new legal move', () => {
  const p1 = mk('p1', 0, 65, ['psychic'], ['psychic', 'reflect'], ['focus-blast'])
  const f1 = mk('f1', 1, 1002, ['dark', 'ice'], ['tackle'])
  const s = createBattle({ seed: 9, mode: '1v1', sides: [{ team: [p1] }, { team: [f1] }] })
  p1.moves[1] = { id: 'focus-blast', energyCost: 10 }
  const cfg = defaultAutoConfig()
  cfg.rolesByPokemon.p1 = { primary: 'ranged', secondary: null }
  const { commands } = decideAutoCommands(s, cfg)
  assert.equal(commands.length, 1)
  assert.equal(commands[0].use.move, 'focus-blast')
})
