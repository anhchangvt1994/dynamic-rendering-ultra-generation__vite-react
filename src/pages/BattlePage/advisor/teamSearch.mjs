import { buildEncounter } from '../encounter.mjs'
import { matchupFeatures } from './features.mjs'
import { winChanceJobs, summarizeWinChance } from './winChance.mjs'

export const SEARCH = Object.freeze({ builds: 24, alternatives: 3, draws: 8, concurrency: 4 })
const key = (team) => team.map((c) => c.uid).join('|')
export const lineupChanged = (current, proposed) => key(current) !== key(proposed)

/** A cheap shortlist score, not a win probability. Actual average level scales the gym as in battle. */
function score(team, gymId, roles) {
  const job = winChanceJobs({ gymId, team, draws: 1, domain: 'team-shortlist' })[0]
  const encounter = buildEncounter({ ...job, playerTeam: structuredClone(team) })
  if (encounter.blocked) return -Infinity
  const f = matchupFeatures(team, encounter.sides[1].team, { roles: Object.fromEntries(Object.entries(roles ?? {}).map(([uid, r]) => [uid, r.primary])) })
  return f[0] + 0.2 * f[1] + 0.15 * f[2] + 0.1 * f[7]
}

export function candidateTeams({ current, pool, slots, gymId, roles = null }) {
  const limit = Math.min(6, Math.max(1, slots))
  const unique = [...new Map(pool.map((c) => [c.uid, c])).values()].sort((a,b) => a.uid.localeCompare(b.uid))
  const teams = current.length ? [structuredClone(current)] : []
  const seen = new Set(teams.map(key))
  // Different first choices diversify a greedy, bounded set instead of enumerating combinations.
  const ranked = unique.map((c) => ({ c, score: score([c], gymId, roles) })).sort((a,b) => b.score-a.score || a.c.uid.localeCompare(b.c.uid))
  for (let start=0; start<Math.min(SEARCH.alternatives,ranked.length); start++) {
    const team = [ranked[start].c]
    while (team.length < Math.min(limit, unique.length)) {
      const next = unique.filter((c) => !team.some((x) => x.uid===c.uid))
        .map((c) => ({ c, score: score([...team,c],gymId,roles) }))
        .sort((a,b) => b.score-a.score || a.c.uid.localeCompare(b.c.uid))[0]
      if (!next) break
      team.push(next.c)
    }
    if (!seen.has(key(team))) { teams.push(structuredClone(team)); seen.add(key(team)) }
  }
  return teams.slice(0,4)
}

/** Plays the same `draws` battles with every team. `results[i].outcomes` stay paired by index across teams. */
export async function searchTeams({ teams, gymId, estimate, signal, roles = null, draws = SEARCH.draws, domain = 'owned-team-search-v1' }) {
  if (!teams.length) throw Error('Không có Pokémon hợp lệ để đề xuất.')
  if (signal?.aborted) throw Object.assign(Error('Cancelled'),{code:'aborted'})
  const tested = teams.slice(0,4)
  const jobs = tested.flatMap((team) => winChanceJobs({ gymId,team,draws,domain,comparison:true,roles }))
  const outcomes = await estimate({ jobs, signal, raw:true })
  if (signal?.aborted) throw Object.assign(Error('Cancelled'),{code:'aborted'})
  if (!Array.isArray(outcomes) || outcomes.length!==jobs.length) throw Error('Incomplete candidate comparison')
  const results = tested.map((team,i) => {
    const own = outcomes.slice(i*draws,(i+1)*draws)
    return { team, outcomes: own, summary: summarizeWinChance(own) }
  })
  let bestIndex=0
  results.forEach((r,i) => { if (r.summary.wins>results[bestIndex].summary.wins) bestIndex=i })
  return {results,bestIndex}
}
