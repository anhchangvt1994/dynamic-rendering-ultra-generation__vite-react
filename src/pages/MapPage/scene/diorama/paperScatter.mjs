// Scenery for a papercraft composition (pure, deterministic): village houses, biome trees, flowers and grass tufts,
// kept on dry gentle ground and off every town / habitat / landmark stage.
import { hashSeed, makeRng } from '../../rng.mjs'

export const BIOME_FLORA = {
  temperate: ['round', 'pine', 'acacia'], forest: ['pine', 'round', 'pine'], tropical: ['palm', 'round', 'palm'],
  alpine: ['pine', 'pine', 'round'], urban: ['round', 'round', 'pine'], garden: ['acacia', 'round', 'acacia'],
  beach: ['palm', 'palm', 'round'], moor: ['round', 'pine', 'pine'], mesa: ['acacia', 'round', 'palm'],
}
const KINDS = ['tudor', 'manor', 'thatch', 'cabin']

export function paperScatter(c, L) {
  const rng = makeRng(hashSeed(c.id, 'paper-scatter')), flora = BIOME_FLORA[c.biome]
  const stages = [...L.towns.map((t) => ({ ...t, r: 10 })), ...L.zones.filter((z) => z.kind !== 'sea'), { ...L.landmark, r: 16 }]
  const taken = []
  const ok = (x, z, gap) => c.walkable(x, z) && c.slopeAt(x, z) < 0.55 && stages.every((s) => Math.hypot(x - s.x, z - s.z) > s.r * 0.55 + 1) && taken.every((o) => Math.hypot(x - o.x, z - o.z) > gap + o.g)
  const houses = []
  L.towns.forEach((t, ti) => {
    for (let k = 0, made = 0; k < 40 && made < 3; k++) {
      const a = (k / 7) * Math.PI * 2 + ti, d = 15 + (k % 4) * 4, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
      if (!ok(x, z, 5)) continue
      houses.push({ x, z, kind: KINDS[(ti + made) % KINDS.length], turn: Math.atan2(t.x - x, t.z - z), s: 0.75 + rng() * 0.2, tone: ti + made })
      taken.push({ x, z, g: 5 }); made++
    }
  })
  const trees = [], flowers = [], tufts = []
  // trees grow in clusters around a few seeds, so the land reads as groves and open meadow
  for (let g = 0, tries = 0; g < 14 && tries < 4000; tries++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 0.85, sx = Math.cos(a) * c.coastAt(a) * d, sz = Math.sin(a) * c.coastAt(a) * d
    if (!ok(sx, sz, 3)) continue
    g++
    for (let n = 0; n < 14 && trees.length < 200; n++) {
      const x = sx + (rng() - 0.5) * 34, z = sz + (rng() - 0.5) * 34
      if (!ok(x, z, 2.6)) continue
      trees.push({ x, z, kind: flora[Math.floor(rng() * flora.length)], s: 0.75 + rng() * 0.45, turn: rng() * Math.PI * 2, i: trees.length })
      taken.push({ x, z, g: 2.6 })
    }
  }
  for (let tries = 0; tries < 6000 && (flowers.length < 90 || tufts.length < 700); tries++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * 0.9, x = Math.cos(a) * c.coastAt(a) * d, z = Math.sin(a) * c.coastAt(a) * d
    if (!c.walkable(x, z) || c.slopeAt(x, z) > 0.55 || !stages.every((s) => Math.hypot(x - s.x, z - s.z) > s.r * 0.55 + 1)) continue
    if (rng() < 0.14 && flowers.length < 90) { flowers.push({ x, z, i: flowers.length }); continue }
    if (tufts.length < 700) tufts.push({ x, z, turn: rng() * Math.PI * 2, h: 0.9 + rng() * 1.6, blades: 3 + Math.floor(rng() * 3) })
  }
  return { houses, trees, flowers, tufts }
}
