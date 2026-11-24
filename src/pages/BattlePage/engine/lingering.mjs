import { MOVES } from '../data/battle-data.mjs'
import { faint, chip, healTo, inflictStatus } from './effects.mjs'
import { activeOf, allActive, findCombatant } from './state.mjs'

const bag = (state, key, init) => (state.field[key] ??= init)
export const sideBag = (state, key) => bag(state, key, [0, 0])
export const guardsOf = (state) => bag(state, 'guards', [{}, {}])

/** Move restrictions that last a few turns: Taunt, Torment, Disable, Encore, Imprison. */
export function restrictMoves(state, c, moves) {
  const v = c.volatile
  let list = moves
  if (v.taunt > 0) list = list.filter((m) => MOVES[m.id]?.cls !== 'status')
  if (v.torment && v.lastMove) list = list.filter((m) => m.id !== v.lastMove)
  if (v.disabled?.turns > 0) list = list.filter((m) => m.id !== v.disabled.move)
  if (v.encore?.turns > 0 && list.some((m) => m.id === v.encore.move)) list = list.filter((m) => m.id === v.encore.move)
  const jailers = activeOf(state, 1 - c.side).filter((f) => f.volatile.imprison)
  if (jailers.length) list = list.filter((m) => !jailers.some((j) => j.moves.some((x) => x.id === m.id)))
  return list
}

/** Trapped by Mean Look/Block, Ingrain, No Retreat or Fairy Lock. */
export function canSwitch(state, c) {
  const v = c.volatile
  if (v.ingrain || v.noRetreat || state.field.fairyLock > 0) return false
  const jailer = v.trapped && findCombatant(state, v.trapped)
  return !(jailer && !jailer.fainted && state.sides[jailer.side].active.includes(jailer.uid))
}

/** Quick Guard and Wide Guard: block priority moves / spread moves aimed at that side this turn. */
export function guardBlocks(state, user, target, move, spread) {
  if (target.side === user.side) return false
  const g = guardsOf(state)[target.side]
  return Boolean((g.quick && move.priority > 0) || (g.wide && spread) || (g.crafty && move.cls === 'status'))
}

const TIMED = ['taunt', 'magnetRise', 'healBlock', 'embargo', 'telekinesis']
const countdown = (arr, i, events, name, side) => {
  if (!(arr[i] > 0)) return
  arr[i]--
  if (arr[i] === 0) events.push({ t: 'field', name, side, on: false })
}

/** The end-of-turn part of the lingering moves, run before the timed conditions tick down. */
export function tickLingering(state, events) {
  const f = state.field
  for (const c of allActive(state)) {
    if (c.fainted) continue
    const v = c.volatile
    if (v.aquaRing) healTo(state, c, Math.floor(c.maxHp / 16), events, { cause: 'aquaring' })
    if (v.ingrain) healTo(state, c, Math.floor(c.maxHp / 16), events, { cause: 'ingrain' })
    if (v.cursed) chip(state, c, c.maxHp / 4, events, 'curse')
    if (c.fainted) continue
    if (v.perish > 0) {
      v.perish--
      events.push({ t: 'volatile', uid: c.uid, name: 'perish', count: v.perish })
      if (v.perish === 0) faint(state, c, events)
    }
    if (c.fainted) continue
    if (v.yawn > 0 && --v.yawn === 0) {
      delete v.yawn
      inflictStatus(state, c, 'slp', events, null)
    }
    for (const k of TIMED) if (v[k] > 0 && --v[k] <= 0) delete v[k]
    for (const k of ['encore', 'disabled']) if (v[k] && --v[k].turns <= 0) delete v[k]
  }
  for (const k of ['gravity', 'magicRoom', 'wonderRoom', 'fairyLock']) if (f[k] > 0 && --f[k] === 0) events.push({ t: 'field', name: k, on: false })
  for (const k of ['mudSport', 'waterSport']) if (f[k] > 0 && --f[k] === 0) events.push({ t: 'field', name: k, on: false })
  for (const key of ['mist', 'safeguard', 'luckychant']) for (const side of [0, 1]) countdown(sideBag(state, key), side, events, key, side)
  const wish = f.wish
  if (wish) {
    for (const side of [0, 1]) {
      const w = wish[side]
      if (!w || --w.turns > 0) continue
      wish[side] = null
      const c = findCombatant(state, state.sides[side].active[w.slot])
      if (c && !c.fainted) healTo(state, c, w.amount, events, { cause: 'wish' })
    }
  }
  for (const c of allActive(state)) for (const k of ['electrify', 'powder', 'coat', 'snatch']) delete c.volatile[k]
  f.guards = [{}, {}]
}
