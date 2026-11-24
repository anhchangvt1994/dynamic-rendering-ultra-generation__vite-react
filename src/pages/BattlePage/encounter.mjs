import { arenaForGym, arenaForZone, fieldFor } from './arena/arenas.mjs'
import { SPECIES } from './data/battle-data.mjs'
import { teamForGym } from './data/gymTeams.mjs'
import { generateNpcTeam, speciesPool } from './engine/npcTeams.mjs'
import { battleBlockReason } from './engine/teamAdapter.mjs'

// what each trainer class likes to field (empty: anything)
const CLASS_TYPES = {
  'bug-catcher': ['bug'], fisher: ['water'], swimmer: ['water'], hiker: ['rock', 'ground'], camper: ['grass', 'bug'], picnicker: ['grass', 'normal'],
  youngster: ['normal'], lass: ['normal', 'fairy'], breeder: ['normal', 'grass'], ranger: ['grass', 'flying'], scientist: ['electric', 'steel'],
  psychic: ['psychic'], 'black-belt': ['fighting'], sailor: ['water', 'fighting'], biker: ['poison', 'dark'], rocker: ['electric'],
  'ruin-maniac': ['rock', 'ground'], miner: ['rock', 'steel'], birdkeeper: ['flying'], 'dragon-tamer': ['dragon'], skier: ['ice'], surfer: ['water'],
  gardener: ['grass'], 'fairy-tale': ['fairy'], stargazer: ['psychic', 'fairy'], diver: ['water'], cook: ['normal', 'fire'], gentleman: ['normal'],
}
const HABITAT_ZONE = { sea: 'sea', lake: 'lake', mountain: 'mountain', cave: 'cave', grass: 'grass', route: 'route' }

const blocked = (blockedReason) => ({ blocked: blockedReason })

/**
 * Everything needed to start a battle from something picked on the map.
 * `mapContext = { gyms, npcs, zoneKind?, regionId? }`; `playerTeam` is the carried team as combatants (side 0).
 * Returns { mode, sides, arena, field, note, title, subtitle } or { blocked: reason }.
 */
export function buildEncounter({ pick, playerTeam, playerLevel, seed, mapContext }) {
  const reason = battleBlockReason(playerTeam)
  if (!playerTeam.length) return blocked(reason)
  const team = playerTeam.map((c) => ({ ...c, side: 0 }))
  const finish = (enemy, extra) => {
    const ai = extra.ai ?? 'npc'
    const foes = enemy.team.map((c) => ({ ...c, side: 1 }))
    const mode = extra.mode
    const arena = extra.arena
    return {
      mode,
      sides: [{ name: 'Bạn', team }, { name: enemy.name, team: foes }],
      arena,
      field: fieldFor(arena),
      note: extra.note ?? null,
      title: enemy.name,
      subtitle: extra.subtitle,
      ai,
    }
  }

  if (pick.kind === 'gym') {
    const gym = mapContext.gyms.find((g) => g.id === pick.id)
    if (!gym) return blocked('Không tìm thấy thủ lĩnh này.')
    const foes = teamForGym(gym, { playerLevel, seed, side: 1 })
    const mode = team.length >= 2 && foes.length >= 2 ? '2v2' : '1v1'
    return finish({ name: gym.leader, team: foes }, { mode, ai: gym.kind, arena: arenaForGym(gym), subtitle: `Gym ${gym.town} · ${gym.region}` })
  }

  if (pick.kind === 'npc') {
    const npc = mapContext.npcs.find((n) => n.id === pick.id)
    if (!npc) return blocked('Không tìm thấy huấn luyện viên này.')
    const count = Math.min(3, team.length)
    const types = CLASS_TYPES[npc.cls] ?? []
    let pool = speciesPool({ types, level: playerLevel, prefer: mapContext.playerSpecies ?? [] })
    if (pool.length < count) pool = speciesPool({ types: [], level: playerLevel })
    const foes = generateNpcTeam({ seed, species: pool, playerLevel, count, side: 1, prefix: 'n' })
    const habitat = HABITAT_ZONE[mapContext.zoneKind] ?? 'grass'
    const arena = types.includes('water') ? 'water' : arenaForZone(habitat, npc.regionId ?? mapContext.regionId)
    return finish({ name: npc.name, team: foes }, { mode: team.length >= 2 && count >= 2 ? '2v2' : '1v1', arena, subtitle: `${npc.cls} · ${npc.regionId ?? ''}` })
  }

  // a wild Pokémon
  const id = Number(pick.id)
  if (!SPECIES[id]) return blocked('Không tìm thấy Pokémon này.')
  const foes = generateNpcTeam({ seed, species: [id], playerLevel, count: 1, side: 1, prefix: 'w', item: false })
  foes[0].legendary = SPECIES[id].legendary
  let mode = '1v1'
  let note = null
  if (SPECIES[id].legendary) {
    if (team.length >= 2) mode = '2v1'
    else note = 'Pokémon huyền thoại rất mạnh — cần ít nhất 2 Pokémon để đấu 2 chọi 1. Lần này đấu 1 chọi 1.'
  }
  const arena = arenaForZone(HABITAT_ZONE[mapContext.zoneKind] ?? 'grass', mapContext.regionId)
  return finish({ name: 'Pokémon hoang dã', team: foes }, { mode, arena, note, subtitle: `#${String(id).padStart(4, '0')}` })
}
