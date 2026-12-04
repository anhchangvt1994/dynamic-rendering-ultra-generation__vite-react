// Where the beach/camp props go: raft by the dock, beached boat + drying net at the harbor, campfire at the camp, ladder at the stairs.
import { SEA, groundAt, walkable } from './kantoTerrain.mjs'
import { characterZones } from './clearance.mjs'

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

export function beachSites(L, story) {
  const harbor = story.scenes.find((s) => s.kind === 'harbor') ?? L.dock
  const camp = story.scenes.find((s) => s.kind === 'camp') ?? story.scenes[0]
  const stages = characterZones(L)
  const free = (p) => walkable(p.x, p.z) && stages.every((z) => dist(p, z) > Math.min(z.r, 9) + 1)
  // nearest free spot on a spiral around the wanted point
  const g = (x, z) => {
    for (let k = 0; k < 160; k++) {
      const a = k * 2.4, r = k * 0.45
      const p = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }
      if (free(p)) return { ...p, y: groundAt(p.x, p.z) }
    }
    return { x, z, y: groundAt(x, z) }
  }
  const away = Math.atan2(L.dock.z, L.dock.x)
  return {
    raft: { x: L.dock.x + Math.cos(away) * 14, z: L.dock.z + Math.sin(away) * 14, y: SEA + 0.35, turn: L.dock.turn },
    boat: { ...g(harbor.x + 9, harbor.z - 7), turn: 0.7 },
    net: { ...g(harbor.x - 9, harbor.z - 5), turn: 0.2 },
    fire: { ...g(camp.x, camp.z - 7) },
    ladder: { ...g(L.stairs.from.x + 9, L.stairs.from.z + 1), turn: 0 },
  }
}
