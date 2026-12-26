import { getSupabase } from 'app/supabase/client'
import { readCares } from 'pages/MiniGamePage/client.mjs'
import { fetchBuild, fetchLearnset, setMove } from 'pages/MyPokemonPage/build/client.mjs'
import { mergeLearnset } from 'pages/MyPokemonPage/build/format.mjs'
import { randomId } from 'utils/secure.mjs'
import { loadAutoConfig } from '../auto/store.mjs'
import { membersToCombatants } from '../loadTeam.mjs'
import { applyMoveChanges, undoChanges } from './moveApply.mjs'

const deps = async () => ({ mode: 'server', supabase: await getSupabase() })

/** The roles a real battle would use now (account first, this device's copy when it cannot be read). */
export async function loadSavedRoles() {
  return (await loadAutoConfig({ supabase: await getSupabase() })).rolesByPokemon
}

/** One owned Pokémon as a team of one, with its build read now. */
export async function loadOwnedPokemon(individual) {
  const build = await fetchBuild(await deps(), individual.id)
  const people = new Map([[individual.id, { ...individual, speciesId: build.species }]])
  return membersToCombatants([individual.id], people, new Map([[individual.id, build]]))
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

/** Undo of saved changes by today's rules (it may have evolved since). Resolves to what could not return and how many slots did. */
export async function undoPlayerMoves(members, options) {
  const changed = members.filter((m) => m.changes.length)
  const d = await deps()
  const now = await Promise.all(changed.map(async (m) => {
    const { species, level, moves } = await fetchBuild(d, m.uid)
    return { uid: m.uid, species, level, moves }
  }))
  const { back, kept } = undoChanges(changed, await loadMoveOptions(now), new Map(now.map((c) => [c.uid, c.moves])))
  try {
    await applyPlayerMoves(back, options)
  } catch (e) {
    if (e.code === 'stale') e.message = 'Bộ chiêu đã đổi sau lần lưu này nên không tự trả lại được. Chiêu hiện tại được giữ nguyên.'
    throw e
  }
  return { kept, returned: back.reduce((n, m) => n + m.changes.length, 0) }
}
