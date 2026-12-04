import { MOVES } from '../data/battle-data.mjs'
import { IDLE_LIMIT } from './constants.mjs'

/** Per turn, from its events: consecutive misses per (Pokémon, damaging move) and turns in which nobody lost HP. */
export function trackProgress(state, events) {
  const streak = (state.missStreak ??= {})
  const cur = new Map()
  const close = (uid) => {
    const u = cur.get(uid)
    cur.delete(uid)
    if (!u || MOVES[u.move]?.cls === 'status') return
    const own = (streak[uid] ??= {})
    if (u.hit) { if (u.move in own) own[u.move] = 0 } else if (u.miss) own[u.move] = (own[u.move] ?? 0) + 1
    if (!Object.keys(own).length) delete streak[uid]
  }
  let progress = false
  for (const e of events) {
    if (e.t === 'move') { close(e.uid); cur.set(e.uid, { move: e.move, hit: false, miss: false }) }
    else if (e.t === 'miss' && cur.has(e.uid)) cur.get(e.uid).miss = true
    else if (e.t === 'damage' && e.amount > 0) {
      progress = true
      if (e.by && cur.has(e.by)) cur.get(e.by).hit = true
    }
  }
  for (const uid of [...cur.keys()]) close(uid)
  state.idleTurns = progress ? 0 : (state.idleTurns ?? 0) + 1
}

const share = (side) => side.team.reduce((s, c) => s + (c.fainted ? 0 : c.hp / Math.max(1, c.maxHp)), 0) / side.team.length

/** Side holding more of its team's HP when nobody can hurt anybody; 'draw' when level. */
export function stalemateWinner(state) {
  const a = share(state.sides[0]), b = share(state.sides[1])
  return Math.abs(a - b) < 1e-9 ? 'draw' : a > b ? 0 : 1
}

export const isStalemate = (state) => (state.idleTurns ?? 0) >= IDLE_LIMIT
