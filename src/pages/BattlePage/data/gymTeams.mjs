import { SPECIES } from './battle-data.mjs'
import { generateNpcTeam, speciesPool } from '../engine/npcTeams.mjs'
import { computeStats, usableMoves } from '../engine/teamAdapter.mjs'
import { makeCombatant } from '../engine/state.mjs'

// Canon rosters (Bulbapedia, Gen 1–3 era levels). Other regions use a themed generated team (teamForGym).
const r = (id, level, moves) => ({ id, level, moves })
export const GYM_TEAMS = {
  'kanto-brock': { name: 'Brock', species: [r(74, 12, ['tackle', 'rock-throw', 'harden']), r(95, 14, ['rock-throw', 'tackle', 'screech'])] },
  'kanto-misty': { name: 'Misty', species: [r(120, 18, ['water-gun', 'tackle', 'rapid-spin', 'bubble-beam']), r(121, 21, ['water-gun', 'bubble-beam', 'swift', 'recover'])] },
  'kanto-lt-surge': { name: 'Lt. Surge', species: [r(100, 21, ['thunder-shock', 'tackle', 'screech']), r(25, 18, ['thunder-shock', 'quick-attack', 'thunder-wave']), r(26, 24, ['thunderbolt', 'quick-attack', 'thunder-wave', 'body-slam'])] },
  'kanto-erika': { name: 'Erika', species: [r(71, 29, ['vine-whip', 'razor-leaf', 'sleep-powder', 'acid']), r(114, 24, ['vine-whip', 'bind', 'mega-drain', 'sleep-powder']), r(45, 29, ['mega-drain', 'giga-drain', 'sleep-powder', 'acid'])] },
  'kanto-koga': { name: 'Koga', species: [r(109, 37, ['sludge', 'smokescreen', 'tackle', 'smog']), r(109, 37, ['sludge', 'smokescreen', 'tackle', 'smog']), r(89, 39, ['sludge-bomb', 'screech', 'tackle', 'poison-gas']), r(110, 43, ['sludge-bomb', 'smokescreen', 'tackle', 'toxic'])] },
  'kanto-sabrina': { name: 'Sabrina', species: [r(64, 38, ['psybeam', 'recover', 'psychic', 'shadow-ball']), r(122, 37, ['psybeam', 'reflect', 'light-screen', 'confusion']), r(49, 38, ['psybeam', 'sleep-powder', 'gust', 'sludge-bomb']), r(65, 43, ['psychic', 'recover', 'shadow-ball', 'psybeam'])] },
  'kanto-blaine': { name: 'Blaine', species: [r(58, 42, ['flamethrower', 'bite', 'take-down', 'agility']), r(77, 40, ['flamethrower', 'stomp', 'fire-spin', 'agility']), r(78, 42, ['flamethrower', 'stomp', 'fire-spin', 'agility']), r(59, 47, ['flamethrower', 'extreme-speed', 'bite', 'crunch'])] },
  'kanto-giovanni': { name: 'Giovanni', species: [r(111, 45, ['earthquake', 'rock-blast', 'horn-attack', 'take-down']), r(51, 42, ['earthquake', 'slash', 'sand-attack', 'dig']), r(31, 44, ['earthquake', 'poison-sting', 'body-slam', 'double-kick']), r(34, 45, ['earthquake', 'body-slam', 'horn-attack', 'double-kick']), r(112, 50, ['earthquake', 'rock-slide', 'horn-attack', 'take-down'])] },
}

const SIZE = { gym: 3, kahuna: 3, elite4: 4, champion: 6 }

/**
 * The gym's Pokémon as combatants for `side`: the canon roster when we have it (levels as in the games),
 * otherwise a team of the gym's type around the player's level. Leaders get perfect IVs.
 */
export function teamForGym(gym, { playerLevel, seed, side }) {
  const canon = GYM_TEAMS[gym.id]
  if (canon) {
    return canon.species.map((m, i) => {
      const sp = SPECIES[m.id]
      const [hp, atk, def, spa, spd, spe] = computeStats(sp.base, m.level, { iv: 31, ev: 0 })
      return makeCombatant({
        uid: `g${i + 1}`,
        side,
        species: m.id,
        level: m.level,
        types: sp.types,
        legendary: sp.legendary,
        stats: { hp, atk, def, spa, spd, spe },
        moves: usableMoves(m.moves),
        ability: sp.abilities[0] ?? null,
        item: i === canon.species.length - 1 ? 'sitrusberry' : null,
      })
    })
  }
  const level = Math.max(10, playerLevel + 2)
  const pool = speciesPool({ types: [gym.type], level })
  return generateNpcTeam({ seed, species: pool, playerLevel: level, count: Math.min(SIZE[gym.kind] ?? 3, pool.length), side, prefix: 'g', iv: 31 })
}
