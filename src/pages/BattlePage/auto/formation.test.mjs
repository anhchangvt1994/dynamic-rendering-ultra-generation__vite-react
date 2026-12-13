import test from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeAutoConfig } from './schema.mjs'
import { selectOpeningFormation, planReplacementPlacement } from './formation.mjs'

test('an empty or fully fainted 1v1 roster has no opening formation', () => {
  assert.deepEqual(selectOpeningFormation([], [], '1v1'), { activeUids: [], positions: {} })
  assert.deepEqual(selectOpeningFormation([{ uid: 'a', fainted: true }], [], '1v1'), { activeUids: [], positions: {} })
})

const mon = (uid, species, types, stats, moves) => ({
  uid, species, types, stats, moves: moves.map((id) => ({ id, energyCost: 10 })),
})

test('selectOpeningFormation chooses 1 frontline + 1 carry in 2v2 and places brawler behind frontline on same lane', () => {
  const cfg = sanitizeAutoConfig({
    v: 1,
    rolesByPokemon: {
      p1: { primary: 'ranged', secondary: null },
      p2: { primary: 'brawler', secondary: null },
      p3: { primary: 'support', secondary: 'tank' },
      p4: { primary: 'tank', secondary: null },
    },
  })
  const team = [
    mon('p1', 65, ['psychic'], { hp: 120, atk: 50, def: 60, spa: 170, spd: 100, spe: 150 }, ['psychic']),
    mon('p2', 68, ['fighting'], { hp: 150, atk: 160, def: 90, spa: 50, spd: 80, spe: 100 }, ['close-combat']),
    mon('p3', 35, ['fairy'], { hp: 170, atk: 50, def: 110, spa: 90, spd: 120, spe: 70 }, ['reflect', 'life-dew']),
    mon('p4', 143, ['normal'], { hp: 230, atk: 110, def: 130, spa: 60, spd: 140, spe: 40 }, ['protect', 'body-slam']),
  ]
  const foes = [mon('f1', 1002, ['dark', 'ice'], { hp: 160, atk: 150, def: 90, spa: 90, spd: 80, spe: 150 }, ['foul-play'])]
  const form = selectOpeningFormation(team, foes, '2v2', cfg)
  assert.equal(form.activeUids.length, 2)
  const frontUid = form.activeUids.find((u) => ['tank', 'support'].includes(cfg.rolesByPokemon[u].primary))
  const carryUid = form.activeUids.find((u) => ['brawler', 'ranged', 'disruptor'].includes(cfg.rolesByPokemon[u].primary))
  assert.ok(frontUid && carryUid)
  const pf = form.positions[frontUid]
  const pc = form.positions[carryUid]
  assert.equal(pf.col, 0)
  assert.notEqual(`${pf.lane}:${pf.col}`, `${pc.lane}:${pc.col}`)
  if (cfg.rolesByPokemon[carryUid].primary === 'brawler') {
    assert.equal(pc.lane, pf.lane)
    assert.equal(pc.col, 1)
  } else {
    assert.equal(pc.col, 2)
  }
})

test('selectOpeningFormation handles 1v1 and 2-mon pure offense teams without colliding cells', () => {
  const cfg = sanitizeAutoConfig({
    v: 1,
    rolesByPokemon: {
      p1: { primary: 'ranged', secondary: null },
      p2: { primary: 'brawler', secondary: null },
    },
  })
  const team = [
    mon('p1', 65, ['psychic'], { hp: 120, atk: 50, def: 60, spa: 170, spd: 100, spe: 150 }, ['psychic']),
    mon('p2', 68, ['fighting'], { hp: 150, atk: 160, def: 90, spa: 50, spd: 80, spe: 100 }, ['close-combat']),
  ]
  const f1 = selectOpeningFormation(team, [], '1v1', cfg)
  assert.equal(f1.activeUids.length, 1)
  assert.equal(f1.positions[f1.activeUids[0]].col, cfg.rolesByPokemon[f1.activeUids[0]].primary === 'ranged' ? 2 : 1)

  const f2 = selectOpeningFormation(team, [], '2v2', cfg)
  assert.deepEqual(f2.activeUids.sort(), ['p1', 'p2'])
  assert.equal(f2.positions.p1.col, 2)
  assert.equal(f2.positions.p2.col, 1)
  assert.notEqual(`${f2.positions.p1.lane}:${f2.positions.p1.col}`, `${f2.positions.p2.lane}:${f2.positions.p2.col}`)
})

test('planReplacementPlacement puts incoming tank in front of surviving brawler and ranged in back off-lane', () => {
  const cfg = sanitizeAutoConfig({
    v: 1,
    rolesByPokemon: {
      b1: { primary: 'brawler', secondary: null },
      t1: { primary: 'tank', secondary: null },
      r1: { primary: 'ranged', secondary: null },
    },
  })
  const brawler = { ...mon('b1', 68, ['fighting'], {}, ['close-combat']), side: 0, pos: { lane: 0, col: 1 }, fainted: false }
  const tank = { ...mon('t1', 143, ['normal'], {}, ['protect']), side: 0, pos: { lane: 2, col: 0 }, fainted: false }
  const ranged = { ...mon('r1', 65, ['psychic'], {}, ['psychic']), side: 0, pos: { lane: 2, col: 2 }, fainted: false }
  const foe = { ...mon('f1', 6, ['fire'], {}, ['flamethrower']), side: 1, pos: { lane: 0, col: 1 }, fainted: false }

  const stateWithBrawler = {
    sides: [{ team: [brawler, tank, ranged], active: ['b1', 't1'] }, { team: [foe], active: ['f1'] }],
  }
  const tankPos = planReplacementPlacement(stateWithBrawler, 't1', 1, cfg)
  assert.deepEqual(tankPos, { lane: 0, col: 0 })

  const rangedPos = planReplacementPlacement(stateWithBrawler, 'r1', 1, cfg)
  assert.equal(rangedPos.col, 2)
  assert.notEqual(rangedPos.lane, 0)

  // Double replacement: takenPositions prevents landing on the same cell
  const doubleTaken = [tankPos]
  const secondPos = planReplacementPlacement(stateWithBrawler, 'r1', 1, cfg, doubleTaken)
  assert.notEqual(`${secondPos.lane}:${secondPos.col}`, `${tankPos.lane}:${tankPos.col}`)
})
