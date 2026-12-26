import { buildEncounter } from '../encounter.mjs'
import { matchupFeatures } from './features.mjs'
import { winChanceJobs, summarizeWinChance } from './winChance.mjs'

export const SEARCH = Object.freeze({ builds: 24, alternatives: 3, draws: 8, concurrency: 4 })
const key = (team) => team.map((c) => c.uid).join('|')
export const lineupChanged = (current, proposed) => key(current) !== key(proposed)

/** A cheap shortlist score, not a win probability. Actual average level scales the gym as in battle. */
function score(team, gymId) {
  const job = winChanceJobs({ gymId, team, draws: 1, domain: 'team-shortlist' })[0]
  const encounter = buildEncounter({ ...job, playerTeam: structuredClone(team) })
  if (encounter.blocked) return -Infinity
  const f = matchupFeatures(team, encounter.sides[1].team)
  return f[0] + 0.2 * f[1] + 0.15 * f[2] + 0.1 * f[7]
}

export function candidateTeams({ current, pool, slots, gymId }) {
  const limit = Math.min(6, Math.max(1, slots))
  const unique = [...new Map(pool.map((c) => [c.uid, c])).values()].sort((a,b) => a.uid.localeCompare(b.uid))
  const teams = current.length ? [structuredClone(current)] : []
  const seen = new Set(teams.map(key))
  // Different first choices diversify a greedy, bounded set instead of enumerating combinations.
  const ranked = unique.map((c) => ({ c, score: score([c], gymId) })).sort((a,b) => b.score-a.score || a.c.uid.localeCompare(b.c.uid))
  for (let start=0; start<Math.min(SEARCH.alternatives,ranked.length); start++) {
    const team = [ranked[start].c]
    while (team.length < Math.min(limit, unique.length)) {
      const next = unique.filter((c) => !team.some((x) => x.uid===c.uid))
        .map((c) => ({ c, score: score([...team,c],gymId) }))
        .sort((a,b) => b.score-a.score || a.c.uid.localeCompare(b.c.uid))[0]
      if (!next) break
      team.push(next.c)
    }
    if (!seen.has(key(team))) { teams.push(structuredClone(team)); seen.add(key(team)) }
  }
  return teams.slice(0,4)
}

export async function searchTeams({ teams, gymId, estimate, signal }) {
  if (!teams.length) throw Error('Không có Pokémon hợp lệ để đề xuất.')
  if (signal?.aborted) throw Object.assign(Error('Cancelled'),{code:'aborted'})
  const tested = teams.slice(0,4)
  const jobs = tested.flatMap((team) => winChanceJobs({ gymId,team,draws:SEARCH.draws,domain:'owned-team-search-v1',comparison:true }))
  const outcomes = await estimate({ jobs, signal, raw:true })
  if (signal?.aborted) throw Object.assign(Error('Cancelled'),{code:'aborted'})
  if (!Array.isArray(outcomes) || outcomes.length!==jobs.length) throw Error('Incomplete candidate comparison')
  const results = tested.map((team,i) => ({ team, summary:summarizeWinChance(outcomes.slice(i*SEARCH.draws,(i+1)*SEARCH.draws)) }))
  let bestIndex=0
  results.forEach((r,i) => { if (r.summary.wins>results[bestIndex].summary.wins) bestIndex=i })
  return {results,bestIndex}
}
