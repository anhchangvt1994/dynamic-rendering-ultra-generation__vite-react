// Calm selection of scatter props: fewer, grown as small clusters around well-spread seeds, clear of trails and story scenes.
// Pure and deterministic.
import { characterZones } from './clearance.mjs'
import { groundAt, heightAt, slopeAt, walkable } from './kantoTerrain.mjs'

export const CAPS = { palm: 7, acacia: 6, pine: 11, round: 9, bush: 7, rocks: 9, flowers: 14 }
const SPREAD = { palm: 9, acacia: 8, pine: 7, round: 7, bush: 5, rocks: 6, flowers: 4 }
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

/**
 * Up to `cap` props in clusters of 2..4: seeds are the original props, picked farthest-first so clusters spread over the
 * island; satellites sit `reach` away on stable ground at a similar height. Never returns a lone prop.
 */
export function clusterPick(props, cap, reach, ok) {
  const pool = [...props].sort((a, b) => a.x - b.x || a.z - b.z)
  const kept = []
  const seeds = []
  while (kept.length + 2 <= cap && pool.length) {
    let seed = pool[0], far = -1
    for (const p of pool) {
      const d = seeds.length ? Math.min(...seeds.map((s) => dist(p, s))) : 0
      if (d > far) { far = d; seed = p }
    }
    pool.splice(pool.indexOf(seed), 1)
    const want = Math.min(cap - kept.length, 2 + (seeds.length % 3))
    const group = [seed]
    for (let k = 0; k < 24 && group.length < want; k++) {
      const a = k * 2.399963 + seeds.length * 0.7
      const r = reach * (0.55 + 0.45 * ((k % 4) / 3))
      const q = { x: seed.x + Math.cos(a) * r, z: seed.z + Math.sin(a) * r }
      if (!walkable(q.x, q.z) || slopeAt(q.x, q.z) > 0.45 || Math.abs(heightAt(q.x, q.z) - heightAt(seed.x, seed.z)) > 3) continue
      if (!ok(q) || group.some((g) => dist(g, q) < reach * 0.45)) continue
      group.push({ x: q.x, z: q.z, y: groundAt(q.x, q.z), s: seed.s * (0.85 + 0.3 * ((k % 3) / 2)), turn: seed.turn + k })
    }
    if (group.length < 2) continue
    seeds.push(seed)
    kept.push(...group)
  }
  return kept
}

export function calmProps(L, story) {
  const stages = characterZones(L)
  const ok = (p) =>
    stages.every((z) => dist(p, z) > z.r + 1)
    && story.scenes.every((s) => dist(p, s) > 18)
    && story.paths.every((path) => path.points.every((q) => dist(p, q) > path.width + 3))
  const pick = (list, key) => clusterPick(list.filter(ok), CAPS[key], SPREAD[key], ok)
  return {
    trees: Object.fromEntries(Object.entries(L.trees).map(([k, v]) => [k, pick(v, k)])),
    rocks: pick(L.rocks, 'rocks'),
    flowers: pick(L.flowers, 'flowers'),
    spires: L.spires.filter(ok),
  }
}
