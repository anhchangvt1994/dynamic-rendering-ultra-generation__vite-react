// Helpers shared by the engine tests (not part of the engine).
import { MOVES } from '../data/battle-data.mjs'
import { energyCost } from './constants.mjs'
import { createBattle, findCombatant, makeCombatant } from './state.mjs'
import { useMove } from './move.mjs'
import { allActive } from './state.mjs'
import { legalCommands, stepMut } from './turn.mjs'

export const mv = (id) => ({ id, energyCost: energyCost(MOVES[id].pp) })
export const STATS = { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 }
export const MOVE_IDS = [
  'tackle', 'flamethrower', 'ice-beam', 'water-gun', 'thunderbolt', 'earthquake', 'thunder-wave', 'swords-dance', 'mach-punch', 'bite',
  'surf', 'vine-whip', 'fissure', 'quick-attack', 'will-o-wisp', 'protect', 'psychic', 'shadow-ball', 'close-combat', 'double-edge', 'giga-drain', 'hyper-beam',
]

export function duel({ a = {}, b = {}, seed = 1, mode = '1v1', extraA = [], extraB = [] } = {}) {
  const make = (uid, side, o) => makeCombatant({ uid, side, species: 1, types: ['normal'], level: 50, stats: STATS, moves: MOVE_IDS.map(mv), ...o, stats: { ...STATS, ...o.stats } })
  return createBattle({
    seed,
    mode,
    sides: [
      { name: 'A', team: [make('a', 0, a), ...extraA.map((o, i) => make(`a${i + 2}`, 0, o))] },
      { name: 'B', team: [make('b', 1, b), ...extraB.map((o, i) => make(`b${i + 2}`, 1, o))] },
    ],
    terrain: 'grass',
  })
}
export const A = (s) => findCombatant(s, 'a')
export const B = (s) => findCombatant(s, 'b')
export const use = (s, uid, id, target = uid[0] === 'a' ? 'b' : 'a') => {
  const ev = []
  useMove(s, findCombatant(s, uid), id, target, ev)
  return ev
}
export const dealt = (ev, uid) => ev.filter((e) => e.t === 'damage' && e.uid === uid && !e.cause).reduce((n, e) => n + e.amount, 0)
export const has = (ev, t, extra = {}) => ev.some((e) => e.t === t && Object.entries(extra).every(([k, v]) => e[k] === v))
export const rate = (n, f) => {
  let c = 0
  for (let seed = 1; seed <= n; seed++) if (f(seed)) c++
  return c / n
}
/** damage of one use with the same seed, so rolls line up between variants */
export const hit = (move, opts) => dealt(use(duel(opts), 'a', move), 'b')

/** Everyone steps nowhere and uses their first legal move. */
export const scripted = (state) =>
  allActive(state).map((c) => ({ uid: c.uid, move: 'stay', use: legalCommands(state, c.uid).uses[0] }))
/** Play until the battle ends (or `max` turns), returning all events. */
export function playOut(state, max = 300, policy = scripted) {
  const events = []
  for (let i = 0; i < max && !state.over; i++) {
    if (state.phase === 'replace') {
      for (const p of state.pending) events.push(...stepMut(state, [{ replace: { side: p.side, uid: state.sides[p.side].team.find((c) => !c.fainted && !state.sides[p.side].active.includes(c.uid)).uid } }]))
      continue
    }
    events.push(...stepMut(state, policy(state)))
  }
  return events
}
