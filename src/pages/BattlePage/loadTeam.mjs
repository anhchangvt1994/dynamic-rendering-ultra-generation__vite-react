import { combatantFromBuild } from './engine/teamAdapter.mjs'
import { ITEMS } from './engine/items.mjs'
import { fetchDistinctLearnsets } from './learnsetLoader.mjs'

/**
 * The carried team (positional ids, null = empty slot) as combatants for side 0. `people` maps an individual id to
 * { speciesId, nickname?, appearance? }, `builds` to its pokemon_build() result. Missing entries fail visibly instead of silently shrinking the team.
 */
export function membersToCombatants(members, people, builds, speciesName = (id) => `#${id}`, learnsets = null) {
  const out = []
  for (const id of members ?? []) {
    if (!id || out.length >= 6) continue
    const who = people.get(id)
    const build = builds.get(id)
    if (!who) throw new Error('Có Pokémon trong đội hình không còn trong tài khoản. Tải lại đội hình rồi thử lại.')
    const label = who.nickname ?? speciesName(who.speciesId)
    if (!build) throw new Error(`Không tải được build của ${label}.`)
    const battleLearnset = learnsets?.get(who.speciesId) ?? build.battleLearnset ?? null
    // an item the engine no longer implements is ignored rather than breaking the battle
    const item = ITEMS[who.heldItem] ? who.heldItem : null
    out.push(combatantFromBuild({ ...build, nickname: who.nickname ?? null, appearance: who.appearance ?? null, battleLearnset }, who.speciesId, { uid: id, side: 0, label, item }))
  }
  return out
}

/** The build of every carried individual; a failure names the Pokémon it belongs to. */
export async function fetchBuilds(ids, people, fetchBuild, speciesName = (id) => `#${id}`) {
  const builds = new Map()
  await Promise.all(ids.map(async (id) => {
    try {
      builds.set(id, await fetchBuild(id))
    } catch {
      const who = people.get(id)
      throw new Error(`Không tải được build của ${who ? (who.nickname ?? speciesName(who.speciesId)) : 'một Pokémon trong đội'}. Thử lại sau.`)
    }
  }))
  return builds
}

export const averageLevel = (team) => (team.length ? Math.round(team.reduce((n, c) => n + c.level, 0) / team.length) : 5)

export async function loadPlayerTeam() {
  const [{ fetchBuild, fetchLearnset }, { readTeams }, { fetchIndividuals }, { getSupabase }] = await Promise.all([
    import('pages/MyPokemonPage/build/client.mjs'),
    import('pages/MiniGamePage/client.mjs'),
    import('pages/BagPage/individuals/individualStore'),
    import('app/supabase/client'),
  ])
  const deps = { mode: 'server', supabase: await getSupabase() }
  const { rows, active } = await readTeams(deps)
  const team = rows?.find((t) => t.slot === active) ?? rows?.[0]
  const ids = (team?.members ?? []).filter(Boolean)
  if (!ids.length) return []
  const individuals = await fetchIndividuals('server', null)
  const people = new Map(individuals.map((i) => [i.id, { speciesId: i.speciesId, nickname: i.nickname, appearance: i.appearance ?? null, heldItem: i.heldItem ?? null }]))
  const { default: catalog } = await import('pages/QuizPage/shards/catalog.json')
  const { pokemonLabel } = await import('components/pokemon-page/format.mjs')
  const names = new Map(catalog.species.map((sp) => [sp.id, pokemonLabel(sp.name)]))
  const nameOf = (id) => names.get(id) ?? `#${id}`
  const speciesList = ids.map((id) => people.get(id)?.speciesId).filter(Boolean)
  const [builds, { learnsets }] = await Promise.all([
    fetchBuilds(ids, people, (id) => fetchBuild(deps, id), nameOf),
    fetchDistinctLearnsets(speciesList, (sp) => fetchLearnset(deps, sp)),
  ])
  return membersToCombatants(ids, people, builds, nameOf, learnsets)
}
