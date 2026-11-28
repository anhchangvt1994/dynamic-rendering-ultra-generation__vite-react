import { arenaForGym, arenaForZone, fieldFor } from './arena/arenas.mjs'
import { SPECIES } from './data/battle-data.mjs'
import { teamForGym } from './data/gymTeams.mjs'
import { buildOpponentRoles, CLASS_PROFILES, opponentProfile } from './data/opponentProfiles.mjs'
import { generateNpcTeam, speciesPool } from './engine/npcTeams.mjs'
import { battleBlockReason } from './engine/teamAdapter.mjs'

const HABITAT_ZONE = { sea: 'sea', lake: 'lake', mountain: 'mountain', cave: 'cave', grass: 'grass', route: 'route' }

const blocked = (blockedReason) => ({ blocked: blockedReason })

/**
 * Everything needed to start a battle from something picked on the map.
 * `pick.rosterSeed` (pinned on the server ticket at 00:00 UTC) drives the opponent's daily themed roster
 * independently of the battle RNG `seed`.
 */
export function buildEncounter({ pick, playerTeam, playerLevel, seed, mapContext }) {
  const reason = battleBlockReason(playerTeam)
  if (!playerTeam.length) return blocked(reason)
  const team = playerTeam.map((c) => ({ ...c, side: 0 }))
  const rosterSeed = (pick.rosterSeed != null ? Number(pick.rosterSeed) : Number(seed)) >>> 0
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
      enemyRoles: extra.enemyRoles ?? buildOpponentRoles(foes),
      rosterDay: pick.rosterDay ?? null,
      rosterVersion: pick.rosterVersion ?? 1,
    }
  }

  if (pick.kind === 'gym') {
    const gym = mapContext.gyms.find((g) => g.id === pick.id)
    if (!gym) return blocked('Không tìm thấy thủ lĩnh này.')
    const prof = opponentProfile('gym', gym.id)
    const foes = teamForGym(gym, { playerLevel, seed: rosterSeed, side: 1, roles: prof.roles, prefer: prof.prefer })
    const mode = team.length >= 2 && foes.length >= 2 ? '2v2' : '1v1'
    return finish({ name: gym.leader, team: foes }, {
      mode, ai: gym.kind, arena: arenaForGym(gym),
      subtitle: `Gym ${gym.town} · ${gym.region}`,
      enemyRoles: buildOpponentRoles(foes, prof.roles),
    })
  }

  if (pick.kind === 'npc') {
    const npc = mapContext.npcs.find((n) => n.id === pick.id)
    if (!npc) return blocked('Không tìm thấy huấn luyện viên này.')
    const count = Math.min(3, team.length)
    const prof = opponentProfile('npc', npc.id, npc.cls)
    const types = CLASS_PROFILES[npc.cls]?.types ?? prof.types
    const prefer = [...(prof.prefer ?? []), ...(mapContext.playerSpecies ?? [])]
    let pool = speciesPool({ types, level: playerLevel, prefer })
    if (pool.length < count) pool = speciesPool({ types: [], level: playerLevel })
    const foes = generateNpcTeam({ seed: rosterSeed, species: pool, playerLevel, count, side: 1, prefix: 'n', roles: prof.roles })
    const habitat = HABITAT_ZONE[mapContext.zoneKind] ?? 'grass'
    const arena = types.includes('water') ? 'water' : arenaForZone(habitat, npc.regionId ?? mapContext.regionId)
    return finish({ name: npc.name, team: foes }, {
      mode: team.length >= 2 && count >= 2 ? '2v2' : '1v1',
      arena,
      subtitle: `${npc.cls} · ${npc.regionId ?? ''}`,
      enemyRoles: buildOpponentRoles(foes, prof.roles),
    })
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
  return finish({ name: 'Pokémon hoang dã', team: foes }, { mode, ai: 'wild', arena, note, subtitle: `#${String(id).padStart(4, '0')}` })
}
