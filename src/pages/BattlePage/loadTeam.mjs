import { combatantFromBuild } from './engine/teamAdapter.mjs'

/**
 * The carried team (positional ids, null = empty slot) as combatants for side 0. `people` maps an individual id to
 * { speciesId, nickname? }, `builds` to its pokemon_build() result. Anything missing is left out.
 */
export function membersToCombatants(members, people, builds) {
  const out = []
  for (const id of members ?? []) {
    if (!id || out.length >= 6) continue
    const who = people.get(id)
    const build = builds.get(id)
    if (!who || !build) continue
    out.push(combatantFromBuild({ ...build, nickname: who.nickname ?? null }, who.speciesId, { uid: id, side: 0 }))
  }
  return out
}

export const averageLevel = (team) => (team.length ? Math.round(team.reduce((n, c) => n + c.level, 0) / team.length) : 5)
