import { getSupabase } from 'app/supabase/client'
import { readCares } from 'pages/MiniGamePage/client.mjs'
import { fetchBuild, fetchLearnset, setMove } from 'pages/MyPokemonPage/build/client.mjs'
import { mergeLearnset } from 'pages/MyPokemonPage/build/format.mjs'
import { randomId } from 'utils/secure.mjs'
import { loadAutoConfig } from '../auto/store.mjs'
import { applyMoveChanges } from './moveApply.mjs'

const deps = async () => ({ mode: 'server', supabase: await getSupabase() })

/** The roles a real battle would use now (account first, this device's copy when it cannot be read). */
export async function loadSavedRoles() {
  return (await loadAutoConfig({ supabase: await getSupabase() })).rolesByPokemon
}

/** Map(uid -> picker rows): what each member can learn and, when it cannot be set yet, why. Same rules as the move picker. */
export async function loadMoveOptions(team) {
  const d = await deps()
  const species = [...new Set(team.map((c) => c.species))]
  const [bagRows, cares, learnsets] = await Promise.all([
    d.supabase.from('bag').select('item_id, count'),
    readCares(d),
    Promise.all(species.map((id) => fetchLearnset(d, id))),
  ])
  if (bagRows.error) throw Error('Không đọc được túi đồ. Thử lại sau.')
  const bag = Object.fromEntries(bagRows.data.map((row) => [row.item_id, row.count]))
  const bySpecies = new Map(species.map((id, i) => [id, learnsets[i]]))
  return new Map(team.map((c) => {
    const { learnset, moves } = bySpecies.get(c.species)
    return [c.uid, mergeLearnset(learnset, moves, { level: c.level }, bag, cares[c.uid]?.affection ?? 0)]
  }))
}

export async function applyPlayerMoves(members, options) {
  const d = await deps()
  return applyMoveChanges({
    readMoves: async (uid) => (await fetchBuild(d, uid)).moves,
    setMove: (uid, slot, move) => setMove(d, randomId(), uid, slot, move),
  }, members, options)
}
