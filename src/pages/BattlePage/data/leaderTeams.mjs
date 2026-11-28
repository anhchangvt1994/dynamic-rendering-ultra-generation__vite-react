// Gym leaders, Elite Four and champions: final-form teams, strongest at the top of the ladder.
import { GYMS } from '../../MapPage/data/gyms.mjs'
import { SPECIES } from './battle-data.mjs'
import { isFinalForm } from './final-forms.mjs'
import { pickMoves } from '../engine/npcTeams.mjs'
import { createRng, nextInt, shuffle } from '../engine/rng.mjs'
import { makeCombatant } from '../engine/state.mjs'
import { computeStats, usableMoves } from '../engine/teamAdapter.mjs'

const bst = (id) => SPECIES[id].base.reduce((a, b) => a + b, 0)
const IDS = Object.keys(SPECIES).map(Number)
const FINALS = IDS.filter((id) => isFinalForm(id) && !SPECIES[id].legendary)
const LEGENDS = IDS.filter((id) => SPECIES[id].legendary)
const GROUP = { gym: 'gym', kahuna: 'gym', elite4: 'elite4', champion: 'champion' }
const ITEMS = ['leftovers', 'lifeorb', 'focussash', 'sitrusberry', 'assaultvest']

/** Where a leader stands in its region's ladder: { rank, count } within its own group. */
export function ladderOf(gym) {
  const mates = GYMS.filter((g) => g.region === gym.region && GROUP[g.kind] === GROUP[gym.kind])
  return { rank: Math.max(0, mates.findIndex((g) => g.id === gym.id)), count: mates.length }
}

/** [team size, legendary count] of a leader. */
export function sizeOf(gym) {
  const { rank, count } = ladderOf(gym)
  if (gym.kind === 'champion') return [6, 2]
  if (gym.kind === 'elite4') return rank === count - 1 ? [6, 2] : rank === count - 2 && count > 2 ? [6, 1] : [5, 1]
  return [4, 0]
}

/** The BST floor of the leader's non-legendary Pokémon. */
export function floorOf(gym) {
  const { rank } = ladderOf(gym)
  return gym.kind === 'champion' ? 560 : gym.kind === 'elite4' ? 540 : 480 + rank * 5
}

const hasType = (id, type) => SPECIES[id].types.includes(type)

/** `n` species from `pool` (shuffled), widening the BST floor, then the type, until there are enough. */
function draw(rng, n, type, floor, taken, anyType = false) {
  const out = []
  const take = (list) => {
    for (const id of shuffle(rng, list)) if (out.length < n && !taken.has(id)) (taken.add(id), out.push(id))
  }
  for (let f = floor; f >= 400 && out.length < n; f -= 20) take(FINALS.filter((id) => bst(id) >= f && (anyType || hasType(id, type))))
  for (let f = floor; f >= 400 && out.length < n; f -= 20) take(FINALS.filter((id) => bst(id) >= f))
  return out
}

function legends(rng, n, type, kind, taken) {
  const cap = kind === 'champion' ? 800 : 680
  const typed = LEGENDS.filter((id) => hasType(id, type) && bst(id) <= cap)
  const out = []
  for (const id of [...shuffle(rng, typed), ...shuffle(rng, LEGENDS.filter((id) => bst(id) <= cap))]) if (out.length < n && !taken.has(id)) (taken.add(id), out.push(id))
  return out
}

/**
 * The leader's team as combatants for `side`. `canon` ({ species: [{ id }] }) keeps its final forms; the rest is
 * drawn by seed from final forms of the leader's type. The legendary ace comes last.
 */
export function leaderTeam(gym, { playerLevel, seed, side, canon = null, roles = [], prefer = [] }) {
  const rng = createRng((seed ^ 0x51ed270b) >>> 0)
  const [size, legend] = sizeOf(gym)
  const taken = new Set()
  const picked = []
  const floor = floorOf(gym)
  for (const m of [...prefer.map((id) => ({ id })), ...(canon?.species ?? [])]) if (SPECIES[m.id] && isFinalForm(m.id) && !SPECIES[m.id].legendary && bst(m.id) >= 480 && picked.length < size - legend && !taken.has(m.id)) (taken.add(m.id), picked.push(m.id))
  const own = gym.kind === 'champion' ? 2 : size - legend
  picked.push(...draw(rng, Math.max(0, own - picked.length), gym.type, floor, taken))
  picked.push(...draw(rng, size - legend - picked.length, gym.type, floor, taken, true))
  picked.push(...legends(rng, legend, gym.type, gym.kind, taken))
  const { rank, count } = ladderOf(gym)
  const level = Math.min(100, Math.max(5, playerLevel + (gym.kind === 'champion' ? 10 : gym.kind === 'elite4' ? 8 : 3 + Math.floor((rank * 4) / count))))
  return picked.map((id, i) => {
    const sp = SPECIES[id]
    const stats = computeStats(sp.base, level, { iv: 31, ev: 85 })
    const [hp, atk, def, spa, spd, spe] = stats
    const s = { hp, atk, def, spa, spd, spe }
    return makeCombatant({
      uid: `g${i + 1}`,
      side,
      species: id,
      level,
      types: sp.types,
      legendary: sp.legendary,
      stats: s,
      moves: usableMoves(pickMoves(sp.types, level, s, rng, id, roles[i] ?? null)),
      ability: sp.abilities[0] ?? null,
      item: i === picked.length - 1 ? 'lifeorb' : ITEMS[nextInt(rng, ITEMS.length)],
    })
  })
}
