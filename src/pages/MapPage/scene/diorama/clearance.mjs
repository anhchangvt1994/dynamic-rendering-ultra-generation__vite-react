// Character stages: where trainers, leaders and wild Pokémon stand. Tall props and houses are kept off them.
import { GYMS } from '../../data/gyms.mjs'
import { NPC_COUNT, generateNpcs } from '../../npc.mjs'

export function characterZones(L, region = 'kanto') {
  const out = []
  for (const t of L.towns) out.push({ kind: 'town', x: t.x, z: t.z, r: 14 })
  // wild Pokémon stand 1.05-1.6 habitat radii from a habitat's centre
  for (const z of L.zones) if (z.kind !== 'sea' && z.kind !== 'lake') out.push({ kind: z.kind, x: z.x, z: z.z, r: z.r * 1.65 + 3 })
  // leaders stand beside their town, as Billboards places them
  GYMS.filter((g) => g.region === region).forEach((g, i) => {
    const t = L.towns.find((q) => q.id === g.town)
    if (!t) return
    const side = g.kind === 'champion' || g.kind === 'elite4' ? i : 0
    out.push({ kind: 'gym', x: t.x + 34 + side * 8, z: t.z + 8 + side * 4, r: 9 })
  })
  for (const n of generateNpcs({ regionId: region, zones: L.zones, towns: L.towns, seed: 1, count: NPC_COUNT })) out.push({ kind: 'npc', x: n.x, z: n.z, r: 7 })
  return out
}
