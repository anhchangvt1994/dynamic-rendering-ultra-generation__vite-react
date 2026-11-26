import test from 'node:test'
import assert from 'node:assert/strict'
import { battle, team } from './aikit.mjs'
import { rankCommands } from './policy.mjs'
import { cellAfterPath, distance, normalizePath } from '../engine/grid.mjs'

function setup() {
  const s = battle({ a: team([65], 50, 0), b: team([1002], 50, 1) })
  for (const [i, side] of s.sides.entries()) {
    side.team[0].pos = { lane: i ? 2 : 1, col: 1 }
    side.team[0].moves = [{ id: i ? 'foul-play' : 'psychic', energyCost: 10 }]
  }
  return s
}

test('Foul Play user closes distance instead of repeatedly attacking outside melee reach', () => {
  const s = setup()
  const me = s.sides[1].team[0], foe = s.sides[0].team[0]
  const pick = rankCommands(s, me.uid)[0].cmd
  const moved = { ...me, pos: cellAfterPath(me.pos, normalizePath(pick.move)) }
  assert.ok(distance(moved, foe) < distance(me, foe), JSON.stringify(pick))
})

test('approaching does not invent damage on the turn melee started outside reach', () => {
  const s = setup()
  const me = s.sides[1].team[0]
  const stay = rankCommands(s, me.uid).find(x => x.cmd.move === 'stay')
  assert.equal(stay.score, 0)
})
