import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'
import { playSessionEncounter } from '../../src/pages/BattlePage/advisor/sessionSimulate.mjs'

export const PILOT = Object.freeze({ teams: Array.from({ length: 12 }, (_, i) => 2161001 + i), gyms: GYMS.map(g => g.id).sort().slice(0,8), draws: 2, workers: 12, maxMs: 20 * 60 * 1000 })
export const pilotJobs = () => PILOT.teams.flatMap(teamId => PILOT.gyms.flatMap(gymId => Array.from({ length: PILOT.draws }, (_, index) => ({ teamId, gymId, index }))))
const seedOf = (job, domain) => createHash('sha256').update(JSON.stringify(['probability-throughput-v1', domain, job.teamId, job.gymId, job.index])).digest().readUInt32LE()
export function sampleArgs(job, team) {
  const gym = GYMS.find(g => g.id === job.gymId)
  if (!gym) throw Error('Unknown pilot gym')
  return {
    pick: { kind: 'gym', id: gym.id, rosterSeed: seedOf(job, 'roster') },
    seed: seedOf(job, 'battle'), playerTeam: structuredClone(team),
    playerLevel: team.length ? Math.round(team.reduce((s,c) => s + c.level, 0) / team.length) : 1,
    mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
  }
}
export function measureBattle(job, team, play = playSessionEncounter) {
  const start = performance.now()
  const result = play(sampleArgs(job, team))
  if (result.blocked || ![0,1,'draw','timeout'].includes(result.winner)) throw Error('Invalid pilot battle result')
  return { ...job, winner: result.winner, turns: result.turns, policyVersion: result.policyVersion, ms: performance.now() - start }
}
