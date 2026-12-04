// Kanto diorama layout (pure): towns, habitats, landmark spots and every prop, placed on the new terrain.
import { hashSeed, makeRng } from '../../rng.mjs'
import { characterZones } from './clearance.mjs'
import { LAKE, PLATEAU, POND, R, RIVER, coastAt, groundAt, heightAt, inside, lakeDist, pondDist, riverAt, slopeAt, trayAt, walkable } from './kantoTerrain.mjs'

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const TAU = Math.PI * 2

export function layoutKanto(base) {
  const rng = makeRng(hashSeed('kanto', 'diorama-layout'))
  const riverClear = (x, z, pad) => {
    const r = riverAt(x, z)
    return r.d > r.w + pad && pondDist(x, z) > POND.r + pad
  }
  const lowland = (x, z) => walkable(x, z) && heightAt(x, z) > 1.2 && heightAt(x, z) < 5 && slopeAt(x, z) < 0.12
  const pick = (ok, placed, gap, tries = 1500) => {
    for (let n = 0; n < tries; n++) {
      const a = rng() * TAU
      const d = Math.sqrt(rng()) * R * 0.95
      const p = { x: Math.cos(a) * d, z: Math.sin(a) * d }
      if (ok(p.x, p.z) && placed.every((o) => dist(p, o) >= gap + (o.r ?? 0))) return p
    }
    return null
  }

  // towns on the dry lowland, either bank of the river
  const towns = []
  let gap = 38
  for (const t of base.towns) {
    let p = null
    while (!p) {
      p = pick((x, z) => lowland(x, z) && riverClear(x, z, 14), towns, gap, 700)
      if (!p) gap *= 0.93
    }
    towns.push({ ...t, x: p.x, z: p.z })
  }

  const spots = [...towns.map((t) => ({ ...t, r: 13 }))]
  const zones = []
  const order = { mountain: 0, cave: 1, lake: 2, sea: 3, grass: 4, route: 5 }
  const sorted = [...base.zones].sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9))
  let lakes = 0
  for (const z of sorted) {
    let p = null
    let r = z.r
    if (z.kind === 'lake') p = lakes++ === 0 ? { x: LAKE.x, z: LAKE.z, r: 12.5 } : { x: POND.x, z: POND.z, r: 12 }
    else if (z.kind === 'sea') {
      for (let n = 0; n < 400 && !p; n++) {
        const a = rng() * TAU
        const d = coastAt(a) * 1.045 + r * 0.7
        const c = { x: Math.cos(a) * d, z: Math.sin(a) * d }
        if (d < trayAt(a) - r * 0.6 && zones.concat(spots).every((o) => dist(c, o) >= (r + o.r) * 0.8) && !inside(c.x, c.z)) p = c
      }
    } else {
      const ok =
        z.kind === 'mountain' ? (x, zz) => walkable(x, zz) && heightAt(x, zz) > 20 && heightAt(x, zz) < 40 && slopeAt(x, zz) < 0.75
        : z.kind === 'cave' ? (x, zz) => walkable(x, zz) && heightAt(x, zz) > 6 && heightAt(x, zz) < 16 && slopeAt(x, zz) < 0.7 && Math.hypot(x - PLATEAU.x, zz - PLATEAU.z) > PLATEAU.r + 4
        : (x, zz) => walkable(x, zz) && heightAt(x, zz) > 1.2 && heightAt(x, zz) < 19 && slopeAt(x, zz) < 0.14 && lakeDist(x, zz) > LAKE.r + r + 3 && riverClear(x, zz, r * 0.5)
      while (!p && r > 3) {
        p = pick(ok, zones.concat(spots), r * 0.9, 500)
        if (!p) r *= 0.94
      }
    }
    if (!p) p = { x: 60, z: 0 }
    zones.push({ id: z.id, kind: z.kind, x: p.x, z: p.z, r: p.r ?? r })
  }
  zones.sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id, 'en', { numeric: true }))

  // the lighthouse on the front-left headland
  let best = { a: 2.4, r: 0 }
  for (let a = 1.9; a < 3.0; a += 0.02) if (coastAt(a) > best.r) best = { a, r: coastAt(a) }
  const lx = Math.cos(best.a) * best.r * 0.8
  const lz = Math.sin(best.a) * best.r * 0.8
  const landmark = { kind: 'lighthouse', x: lx, z: lz }

  // houses: each town gets two or three, facing the middle of the village
  const stages = characterZones({ towns, zones }).filter((z) => z.kind !== 'town')
  const KINDS = ['manor', 'thatch', 'tudor']
  const houses = []
  towns.forEach((t, i) => {
    const n = 2 + (i % 2)
    for (let h = 0; h < n; h++) {
      let p = null
      for (let k = 0; k < 60 && !p; k++) {
        const a = rng() * TAU
        const d = 7 + rng() * 6
        const c = { x: t.x + Math.cos(a) * d, z: t.z + Math.sin(a) * d }
        if (lowland(c.x, c.z) && riverClear(c.x, c.z, 8) && houses.every((o) => dist(o, c) > 11) && stages.every((z) => dist(z, c) > z.r * 0.6 + 6)) p = c
      }
      if (p) houses.push({ ...p, kind: KINDS[(i + h) % 3], turn: Math.atan2(t.x - p.x, t.z - p.z) + (rng() - 0.5) * 0.5, s: 0.9 + rng() * 0.25 })
    }
  })
  houses.push({ x: lx + 17, z: lz - 4, kind: 'keeper', turn: Math.atan2(-17, 4) + 0.3, s: 1 })

  // props
  const keep = [
    ...towns.map((t) => ({ x: t.x, z: t.z, r: 14 })),
    ...zones.filter((z) => z.kind !== 'sea' && z.kind !== 'lake').map((z) => ({ x: z.x, z: z.z, r: z.r + 3 })),
    ...houses.map((h) => ({ x: h.x, z: h.z, r: 8 })),
    { x: lx, z: lz, r: 20 },
    { x: LAKE.x - 4, z: LAKE.z - LAKE.r - 12, r: 12 },
  ]
  const placed = []
  const prop = (ok, clear, spacing, tries = 400) => {
    for (let n = 0; n < tries; n++) {
      const a = rng() * TAU
      const d = Math.sqrt(rng()) * R * 0.97
      const x = Math.cos(a) * d, z = Math.sin(a) * d
      if (!ok(x, z)) continue
      if (keep.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + clear)) continue
      if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < spacing + q.c)) continue
      placed.push({ x, z, c: clear })
      return { x, z, y: groundAt(x, z), s: 0.8 + rng() * 0.6, turn: rng() * TAU }
    }
    return null
  }
  const many = (n, ok, clear, spacing) => Array.from({ length: n }, () => prop(ok, clear, spacing)).filter(Boolean)
  const shore = (x, z) => walkable(x, z) && heightAt(x, z) < 3.4 && (Math.hypot(x, z) / coastAt(Math.atan2(z, x)) > 0.74 || riverAt(x, z).d < riverAt(x, z).w + 13)
  const trees = {
    palm: many(15, (x, z) => shore(x, z) && riverClear(x, z, 1.5), 3, 8),
    acacia: many(13, (x, z) => walkable(x, z) && heightAt(x, z) > 6 && heightAt(x, z) < 21 && slopeAt(x, z) < 0.5 && lakeDist(x, z) > LAKE.r + 4, 4, 10),
    pine: many(18, (x, z) => walkable(x, z) && heightAt(x, z) > 14 && heightAt(x, z) < 44 && slopeAt(x, z) < 0.8, 3, 7),
    round: many(22, (x, z) => walkable(x, z) && heightAt(x, z) > 1.4 && heightAt(x, z) < 12 && riverClear(x, z, 3) && slopeAt(x, z) < 0.35, 3, 9),
    bush: many(26, (x, z) => walkable(x, z) && heightAt(x, z) > 1.2 && heightAt(x, z) < 22 && slopeAt(x, z) < 0.5, 2, 5),
  }
  const rocks = many(16, (x, z) => walkable(x, z) && (heightAt(x, z) > 5 || shore(x, z)), 2, 6)
  const spires = many(3, (x, z) => walkable(x, z) && heightAt(x, z) > 8 && heightAt(x, z) < 22 && slopeAt(x, z) < 0.6 && Math.hypot(x + 60, z + 25) < 70, 6, 24)
  const flowers = many(34, (x, z) => walkable(x, z) && heightAt(x, z) > 1.2 && heightAt(x, z) < 19 && slopeAt(x, z) < 0.3, 1, 3)

  const mid = (i, k = 0.5) => [RIVER.pts[i][0] + (RIVER.pts[i + 1][0] - RIVER.pts[i][0]) * k, RIVER.pts[i][1] + (RIVER.pts[i + 1][1] - RIVER.pts[i][1]) * k]
  const [bx, bz] = mid(4)
  const tan = Math.atan2(RIVER.pts[5][0] - RIVER.pts[4][0], RIVER.pts[5][1] - RIVER.pts[4][1])
  const bridge = { x: bx, z: bz, turn: tan, len: (riverAt(bx, bz).w + 5) * 2 }
  const [dx, dz] = RIVER.pts[5]
  const dock = { x: dx + 12, z: dz - 3, turn: tan + Math.PI / 2 }
  const boats = [mid(2, 0.7), mid(5, 0.5), [Math.cos(BAY()) * coastAt(BAY()) * 1.12, Math.sin(BAY()) * coastAt(BAY()) * 1.12]].map(([x, z], i) => ({ x, z, turn: tan + i, kind: i % 2 ? 'sail' : 'row' }))
  const pavilion = { x: LAKE.x - 4, z: LAKE.z - LAKE.r - 12 }
  const stairs = { from: { x: PLATEAU.x, z: PLATEAU.z + PLATEAU.r + 14 }, to: { x: PLATEAU.x, z: PLATEAU.z + PLATEAU.r - 10 } }
  return { towns, zones, routes: base.routes, landmark, houses, trees, rocks, spires, flowers, bridge, dock, boats, pavilion, stairs }
}

function BAY() {
  return Math.atan2(168, 108)
}
