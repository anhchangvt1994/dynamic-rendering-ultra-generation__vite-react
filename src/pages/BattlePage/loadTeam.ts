import { fetchBuild } from 'pages/MyPokemonPage/build/client.mjs'
import { readTeams } from 'pages/MiniGamePage/client.mjs'
import { fetchIndividuals } from 'pages/BagPage/individuals/individualStore'
import { getSupabase } from 'app/supabase/client'
import { membersToCombatants } from './loadTeam.mjs'

/** The player's active team as combatants. Needs a signed-in account; any Pokémon that cannot be read is skipped. */
export async function loadPlayerTeam(): Promise<any[]> {
  const deps = { mode: 'server' as const, supabase: await getSupabase() }
  const { rows, active } = await readTeams(deps)
  const team = (rows as { slot: number; members: (string | null)[] }[]).find((t) => t.slot === active) ?? rows[0]
  const ids = (team?.members ?? []).filter(Boolean) as string[]
  if (!ids.length) return []
  const individuals = await fetchIndividuals('server', null)
  const people = new Map(individuals.map((i) => [i.id, { speciesId: i.speciesId, nickname: i.nickname }]))
  const builds = new Map<string, unknown>()
  await Promise.all(
    ids.map(async (id) => {
      try {
        builds.set(id, await fetchBuild(deps, id))
      } catch {
        /* skipped: the Pokémon just does not join */
      }
    })
  )
  return membersToCombatants(ids, people, builds)
}
