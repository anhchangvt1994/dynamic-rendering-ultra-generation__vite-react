import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { HANDLED } from './handled.mjs'
import { SPECIAL } from './special.mjs'
import { createBattle, makeCombatant } from './state.mjs'
import { legalCommands, stepMut } from './turn.mjs'
import { energyCost } from './constants.mjs'

const ids = Object.keys(MOVES)
const mv = (id) => ({ id, energyCost: energyCost(MOVES[id].pp) })
const STATS = { hp: 400, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }
const fighter = (uid, side, o = {}) => makeCombatant({ uid, side, species: 25, level: 50, types: ['normal'], stats: STATS, moves: [mv('tackle')], ...o })
const battle = (moveId, seed, mode = '1v1') => {
  const a = [fighter('a', 0, { moves: [mv(moveId), mv('tackle')], item: 'oranberry' }), fighter('a2', 0, { species: 4 }), fighter('a3', 0, { species: 7 })]
  const b = [fighter('b', 1, { item: 'oranberry' }), fighter('b2', 1, { species: 19 }), fighter('b3', 1, { species: 16 })]
  return createBattle({ seed, mode, sides: [{ name: 'A', team: a }, { name: 'B', team: b }], terrain: 'grass', startCol: 1 })
}
/** Everyone on the field acts; the tested Pokémon uses `id` whenever it can. A replacement phase is answered in team order. */
const turn = (s, id) => {
  if (s.phase === 'replace') {
    stepMut(s, s.pending.map((p) => ({ replace: { side: p.side, uid: s.sides[p.side].team.find((c) => !c.fainted && !s.sides[p.side].active.includes(c.uid)).uid } })))
    return
  }
  const cmds = s.sides.flatMap((side) => side.active).filter((uid) => !s.sides.some((x) => x.team.some((c) => c.uid === uid && c.fainted))).map((uid) => {
    const l = legalCommands(s, uid)
    const use = l.uses.find((u) => u.move === id) ?? l.uses[0]
    return { uid, move: 'stay', ...(use ? { use } : {}) }
  })
  stepMut(s, cmds)
}

test('no move is flagged unsupported: every one of them can be brought into a fight', () => {
  assert.deepEqual(ids.filter((id) => MOVES[id].unsupported), [])
})

test('the registry and the list the data generator reads are the same set, and every id is a real move', () => {
  assert.deepEqual([...HANDLED].sort(), Object.keys(SPECIAL).sort())
  for (const id of HANDLED) assert.ok(MOVES[id], `${id} is not a move in the data`)
})

test('every move can be used in a real turn, in several situations, without throwing or leaving a broken state', () => {
  const broken = []
  for (const id of ids) {
    for (const seed of [1, 2, 3]) {
      try {
        const s = battle(id, seed)
        // second turn after a hit so Counter-likes, Encore, Disable and friends have something to act on
        for (let t = 0; t < 4 && !s.over; t++) {
          if (t === 1) {
            s.sides[1].team[0].boosts.atk = 2
            s.sides[0].team[0].statuses = { brn: 3 }
          }
          for (const side of s.sides) for (const c of side.team) c.energy = 100
          turn(s, id)
        }
        for (const side of s.sides) for (const c of side.team) {
          assert.ok(Number.isFinite(c.hp) && c.hp >= 0 && c.hp <= c.maxHp, `${id}: hp ${c.hp}/${c.maxHp}`)
          assert.ok(Object.values(c.boosts).every((v) => v >= -6 && v <= 6), `${id}: boost out of range`)
        }
        assert.ok(s.sides.every((x) => x.active.every((u) => x.team.some((c) => c.uid === u))), `${id}: active slot points nowhere`)
      } catch (e) {
        broken.push(`${id}: ${e.message}`)
        break
      }
    }
  }
  assert.deepEqual(broken, [])
})

test('every move is also legal and survivable in 2v2', () => {
  const broken = []
  for (const id of ids) {
    try {
      const s = createBattle({
        seed: 5, mode: '2v2', terrain: 'grass', startCol: 1,
        sides: [{ name: 'A', team: [fighter('a', 0, { moves: [mv(id), mv('tackle')] }), fighter('a2', 0), fighter('a3', 0)] }, { name: 'B', team: [fighter('b', 1), fighter('b2', 1), fighter('b3', 1)] }],
      })
      const cmds = ['a', 'a2', 'b', 'b2'].map((uid) => {
        const l = legalCommands(s, uid)
        const use = (uid === 'a' && l.uses.find((u) => u.move === id)) || l.uses[0]
        return { uid, move: 'stay', ...(use ? { use } : {}) }
      })
      stepMut(s, cmds)
    } catch (e) {
      broken.push(`${id}: ${e.message}`)
    }
  }
  assert.deepEqual(broken, [])
})

test('a rewriting status move (Skill Swap, Power Split…) always tells the screen it did something', async () => {
  const { battle, team } = await import('../ai/aikit.mjs')
  const { useMove } = await import('./move.mjs')
  for (const id of ['skill-swap', 'power-split', 'guard-swap', 'heart-swap', 'worry-seed', 'reflect-type', 'soak', 'topsy-turvy']) {
    const s = battle({ a: team([150], 50, 0, 1), b: team([143], 50, 1, 1), seed: 3 })
    s.sides[1].team[0].boosts.def = 1
    const ev = []
    useMove(s, s.sides[0].team[0], id, s.sides[1].team[0].uid, ev, { free: true })
    assert.ok(ev.some((e) => ['volatile', 'fail', 'boost', 'immune'].includes(e.t)), id)
  }
})
