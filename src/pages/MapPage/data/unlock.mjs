// Who can be challenged when. Each region is a ladder: gyms/kahunas in order, then the Elite Four, then the champion.
// An opponent opens when the one before it is beaten; a few are open from the start (`free`).
// The server enforces the same rule (battle_unlock() / battle_issue in 20261125000200_battle_unlock.sql).
import { GYMS } from './gyms.mjs'
import { REGIONS } from './regions.mjs'

const rank = (g) => (g.kind === 'elite4' ? 1 : g.kind === 'champion' ? 2 : 0)

/** { regionId: [gym id, …] } in ladder order. */
export const ORDER = Object.fromEntries(REGIONS.map((r) => [r.id, GYMS.filter((g) => g.region === r.id).sort((a, b) => rank(a) - rank(b)).map((g) => g.id)]))

const leaders = (region) => GYMS.filter((g) => g.region === region && g.kind !== 'elite4' && g.kind !== 'champion')
const elite = (region) => GYMS.filter((g) => g.region === region && g.kind === 'elite4')

/** Open from the start: the first gym, the fifth (the last kahuna in Alola) and the second Elite Four member of each region. */
export const FREE = REGIONS.flatMap((r) => {
  const gyms = leaders(r.id)
  return [gyms[0]?.id, (gyms[4] ?? gyms.at(-1))?.id, elite(r.id)[1]?.id].filter(Boolean)
})

export const UNLOCK = { order: ORDER, free: FREE }

/** null when `gymId` can be challenged; else { need } = the opponent to beat first. `beaten` = Set of gym ids. */
export function challengeStates(keys = []) {
  const beaten = new Set(keys.filter((k) => k.startsWith('gym:')).map((k) => k.slice(4)))
  return new Map(GYMS.map((g) => [g.id, lockOf(g.id, beaten)]))
}

export function lockOf(gymId, beaten = new Set()) {
  if (beaten.has(gymId) || FREE.includes(gymId)) return null
  for (const ids of Object.values(ORDER)) {
    const i = ids.indexOf(gymId)
    if (i < 0) continue
    return i === 0 || beaten.has(ids[i - 1]) ? null : { need: ids[i - 1] }
  }
  return null
}
