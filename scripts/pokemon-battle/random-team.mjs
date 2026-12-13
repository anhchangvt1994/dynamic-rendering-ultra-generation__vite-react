/** Reproducible random rosters for training and judging Auto and the Team Advisor on many different teams. */
import { SPECIES } from '../../src/pages/BattlePage/data/battle-data.mjs'
import { pickMoves } from '../../src/pages/BattlePage/engine/npcTeams.mjs'
import { computeStats, usableMoves } from '../../src/pages/BattlePage/engine/teamAdapter.mjs'
import { makeCombatant } from '../../src/pages/BattlePage/engine/state.mjs'
import { createRng, nextInt, shuffle } from '../../src/pages/BattlePage/engine/rng.mjs'
import { HELD_ITEMS, typeItemFor } from '../../src/pages/BattlePage/heldItems.mjs'

/**
 * Seed -> a roster: 4–6 species from the battle-capable pool (base-stat total >= 380), a team level of 30–44 and a few
 * levels of spread per member (-3..+2), like a real player's line-up.
 */
export const randomSpec = (seed) => {
  const rng = createRng(Math.imul(seed + 1, 2654435761))
  const pool = Object.keys(SPECIES).map(Number).filter((id) => SPECIES[id].base.reduce((a, b) => a + b, 0) >= 380).sort((a, b) => a - b)
  const ids = shuffle(rng, pool).slice(0, 4 + nextInt(rng, 3))
  const level = 30 + nextInt(rng, 15)
  return { ids, level, jit: ids.map(() => nextInt(rng, 6) - 3) }
}

/** The item a player who read the item text would give member `i`: half the time its own type's boosting item, otherwise a general item. */
export const heldFor = (teamSeed, i, types) => {
  const rng = createRng(Math.imul(teamSeed + 1, 40503) + i * 977 + 5)
  const own = nextInt(rng, 2) === 0 ? typeItemFor(types[nextInt(rng, types.length)]) : null
  if (own) return own
  const general = HELD_ITEMS.filter((it) => !it.type)
  return general[nextInt(rng, general.length)].id
}

/**
 * 'real' = what a trained player carries: IV 31, EV 252 on the main attack + speed, level just above the gym floor
 * (or `level + jitter[i]` for a random roster). With `heldSeed`, every member carries an item (heldFor).
 */
export const buildRealTeam = ({ ids, level, jitter = null, heldSeed = null }) =>
  ids.map((id, i) => {
    const sp = SPECIES[id]
    const phys = sp.base[1] >= sp.base[3]
    const ev = [0, phys ? 252 : 0, 0, phys ? 0 : 252, 0, 252]
    const memberLevel = jitter ? Math.max(5, level + jitter[i]) : level + 3
    const [hp, atk, def, spa, spd, spe] = computeStats(sp.base, memberLevel, { iv: 31, ev })
    const stats = { hp, atk, def, spa, spd, spe }
    return makeCombatant({
      uid: `p${i + 1}`, side: 0, species: id, level: memberLevel, types: sp.types, stats,
      moves: usableMoves(pickMoves(sp.types, memberLevel, stats, createRng(i + 3))),
      ability: sp.abilities[0] ?? null,
      item: heldSeed != null ? heldFor(heldSeed, i, sp.types) : null,
    })
  })
