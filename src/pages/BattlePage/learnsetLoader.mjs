/** Fetch canonical learnset rows once per distinct species without failing the whole batch when one fails. */
export async function fetchDistinctLearnsets(speciesIds, fetchOne) {
  const unique = [...new Set((speciesIds ?? []).filter((id) => Number.isInteger(id) && id > 0))]
  const learnsets = new Map()
  const failed = []
  await Promise.all(unique.map(async (species) => {
    try {
      const data = await fetchOne(species)
      learnsets.set(species, Array.isArray(data?.learnset) ? data.learnset : [])
    } catch {
      learnsets.set(species, null)
      failed.push(species)
    }
  }))
  return { learnsets, failed }
}

/** Browser helper to retry a single species' canonical learnset on demand. */
export async function fetchBattleLearnset(species) {
  const [{ fetchLearnset }, { getSupabase }] = await Promise.all([
    import('../MyPokemonPage/build/client.mjs'),
    import('../../app/supabase/client'),
  ])
  const supabase = await getSupabase()
  const data = await fetchLearnset({ mode: 'server', supabase }, species)
  return Array.isArray(data?.learnset) ? data.learnset : []
}
