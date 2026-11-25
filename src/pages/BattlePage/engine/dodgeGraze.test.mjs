import test from 'node:test'
import assert from 'node:assert/strict'
import { createBattle, makeCombatant } from './state.mjs'
import { stepMut } from './turn.mjs'
import { incoming } from './preview.mjs'
import { MOVES } from '../data/battle-data.mjs'
import { energyCost } from './constants.mjs'

const mv = (id) => ({ id, energyCost: Math.min(20, energyCost(MOVES[id]?.pp ?? 15)) })
const STATS = { hp: 400, atk: 100, def: 100, spa: 130, spd: 100, spe: 100 }

function makeDuel(seed = 1) {
  const s = createBattle({
    seed, mode: '1v1', terrain: 'grass', startCol: 1,
    sides: [
      { name: 'A', team: [makeCombatant({ uid: 'a', side: 0, species: 65, level: 50, types: ['psychic'], stats: { ...STATS, spe: 80 }, moves: [mv('psybeam')] })] },
      { name: 'B', team: [makeCombatant({ uid: 'b', side: 1, species: 94, level: 50, types: ['ghost', 'poison'], stats: { ...STATS, spe: 140 }, moves: [mv('tackle')] })] },
    ],
  })
  s.started = true
  return s
}

test('1st sidestep dodge reduces accuracy and deals random 0..25% graze damage (never full damage)', () => {
  const fullState = makeDuel(1)
  const fullEv = stepMut(fullState, [{ uid: 'a', move: 'stay', use: { move: 'psybeam', target: 'b' } }, { uid: 'b', move: 'stay' }])
  const fullDmg = fullEv.find((e) => e.t === 'damage' && e.uid === 'b')?.amount ?? 0
  assert.ok(fullDmg >= 40, `expected solid baseline damage, got ${fullDmg}`)

  let cleanDodges = 0
  let grazedHits = 0
  let maxGraze = 0
  for (let seed = 1; seed <= 60; seed++) {
    const s = makeDuel(seed)
    const ev = stepMut(s, [{ uid: 'a', move: 'stay', use: { move: 'psybeam', target: 'b' } }, { uid: 'b', move: 'left' }])
    const dmg = ev.find((e) => e.t === 'damage' && e.uid === 'b')
    const miss = ev.find((e) => e.t === 'miss' && e.uid === 'a' && e.reason === 'dodged')
    if (miss) {
      assert.equal(dmg, undefined)
      cleanDodges++
    } else if (dmg) {
      assert.equal(dmg.grazed, true, `seed ${seed} must be marked grazed`)
      assert.ok(dmg.amount >= 1 && dmg.amount <= Math.ceil(fullDmg * 0.32), `graze ${dmg.amount} exceeds ~25% of ${fullDmg}`)
      maxGraze = Math.max(maxGraze, dmg.amount)
      grazedHits++
    } else {
      assert.fail(`seed ${seed} neither dodged nor grazed`)
    }
  }
  assert.ok(cleanDodges >= 5, `expected some clean 0% dodges, got ${cleanDodges}`)
  assert.ok(grazedHits >= 5, `expected some 1..25% grazed hits, got ${grazedHits}`)
  assert.ok(maxGraze <= Math.ceil(fullDmg * 0.32))
})

test('2nd consecutive sidestep dodge is blocked (anti-dodge-spam): full damage lands normally', () => {
  const s = makeDuel(7)
  // Turn 1: b sidesteps left (streak becomes 1 -> allowed dodge/graze)
  stepMut(s, [{ uid: 'a', move: 'stay', use: { move: 'psybeam', target: 'b' } }, { uid: 'b', move: 'left' }])
  assert.equal(s.streak.b, 1)
  // Turn 2: b sidesteps right (streak becomes 2 -> spam blocked -> full hit!)
  const ev2 = stepMut(s, [{ uid: 'a', move: 'stay', use: { move: 'psybeam', target: 'b' } }, { uid: 'b', move: 'right' }])
  assert.equal(s.streak.b, 2)
  const dmg2 = ev2.find((e) => e.t === 'damage' && e.uid === 'b')
  assert.ok(dmg2, '2nd consecutive sidestep must not dodge')
  assert.notEqual(dmg2.grazed, true)
  assert.ok(dmg2.amount >= 50, `expected full damage on spam-dodge, got ${dmg2.amount}`)
})

test('incoming() preview reflects 25% graze cap on 1st dodge and blocks 2nd consecutive dodge', () => {
  const s = makeDuel(3)
  const stayMax = incoming(s, 'b', 'stay').worst.max
  const firstDodge = incoming(s, 'b', 'left')
  assert.equal(firstDodge.dodged, true)
  assert.ok(firstDodge.worst.max > 0 && firstDodge.worst.max <= Math.ceil(stayMax * 0.25), `expected 25% graze cap, got ${firstDodge.worst.max} vs ${stayMax}`)
  // After 1 prior consecutive sidestep, a 2nd sidestep preview is NOT dodged and takes full damage
  s.streak = { b: 1 }
  const secondDodge = incoming(s, 'b', 'left')
  assert.equal(secondDodge.dodged, false)
  assert.ok(secondDodge.worst.max >= stayMax * 0.8)
})

test('future-sight, psychic, psyshock, hex, thunderbolt, earth-power, moonblast and sound/pulse moves are homing (not lane-dodged)', () => {
  for (const id of ['future-sight', 'psychic', 'psyshock', 'confusion', 'extrasensory', 'hex', 'night-shade', 'thunderbolt', 'thunder', 'earth-power', 'moonblast', 'dark-pulse', 'dragon-pulse', 'bug-buzz', 'giga-drain', 'dragon-darts']) {
    assert.equal(MOVES[id].spatial, 'homing', `${id} should be homing, got ${MOVES[id].spatial}`)
  }
  for (const id of ['psybeam', 'flamethrower', 'ice-beam', 'hyper-beam', 'shadow-ball', 'sludge-bomb', 'hydro-pump']) {
    assert.equal(MOVES[id].spatial, 'line', `${id} should remain line, got ${MOVES[id].spatial}`)
  }
})
