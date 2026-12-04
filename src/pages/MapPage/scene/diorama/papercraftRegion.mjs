// Nine authored papercraft compositions (pure, deterministic). Each region gets its own coast silhouette, signature
// landforms (peaks, plateaus, lakes, rivers, islets) and biome; paperLayout re-places towns/habitats/landmark on it.
import { hashSeed, makeRng } from '../../rng.mjs'
import { REGION_R } from '../../layout.mjs'

const sm = (t) => t * t * (3 - 2 * t)
const c01 = (v) => Math.min(1, Math.max(0, v))
const smoothstep = (a, b, x) => sm(c01((x - a) / (b - a)))
const R = REGION_R

// kind: peak (cone/volcano), plateau (flat-topped mesa), lake (basin), islet (separate land), ridge (elongated range)
const DEF = {
  kanto: { biome: 'temperate', landmark: 'tower', lobes: [0.05, 0.04, 0.03], features: [['peak', -0.42, -0.34, 50, 0.38], ['peak', -0.1, -0.44, 32, 0.24], ['plateau', -0.16, 0.08, 17, 0.28], ['lake', -0.06, 0.1, 0, 0.12]] },
  johto: { biome: 'forest', landmark: 'pagoda', lobes: [0.07, 0.03, 0.04], features: [['ridge', -0.4, 0.1, 38, 0.32], ['peak', 0.3, -0.38, 30, 0.22], ['lake', 0.18, 0.18, 0, 0.13], ['plateau', -0.12, -0.28, 12, 0.2]] },
  hoenn: { biome: 'tropical', landmark: 'volcano', lobes: [0.09, 0.06, 0.04], features: [['volcano', -0.3, -0.1, 62, 0.32], ['islet', 0.86, 0.15, 7, 0.12], ['islet', -0.6, 0.66, 6, 0.1], ['lake', 0.12, -0.5, 0, 0.1]] },
  sinnoh: { biome: 'alpine', landmark: 'spire', lobes: [0.04, 0.07, 0.03], features: [['ridge', 0, -0.2, 64, 0.42], ['lake', -0.5, 0.3, 0, 0.11], ['lake', 0.5, 0.32, 0, 0.1], ['lake', 0.05, 0.5, 0, 0.09]] },
  unova: { biome: 'urban', landmark: 'ferris', lobes: [0.06, 0.05, 0.02], features: [['plateau', 0.32, 0.1, 9, 0.34], ['lake', -0.32, 0.12, 0, 0.14], ['peak', -0.34, -0.42, 34, 0.24], ['bay', 0.0, 0.8, 0, 0.18]] },
  kalos: { biome: 'garden', landmark: 'prism', lobes: [0.05, 0.03, 0.05], features: [['plateau', 0, -0.05, 11, 0.3], ['lake', 0.34, 0.28, 0, 0.12], ['peak', -0.44, -0.36, 36, 0.26], ['ridge', 0.42, -0.42, 24, 0.2]] },
  alola: { biome: 'beach', landmark: 'palmhut', lobes: [0.1, 0.07, 0.05], features: [['volcano', 0.12, -0.2, 52, 0.28], ['islet', -0.82, -0.3, 8, 0.15], ['islet', 0.7, 0.62, 6, 0.12], ['islet', -0.4, 0.82, 5, 0.1]] },
  galar: { biome: 'moor', landmark: 'castle', lobes: [0.06, 0.06, 0.03], features: [['ridge', 0.05, -0.48, 46, 0.3], ['plateau', -0.32, 0.2, 14, 0.26], ['lake', 0.34, 0.18, 0, 0.12], ['peak', 0.46, -0.1, 28, 0.18]] },
  paldea: { biome: 'mesa', landmark: 'crater', lobes: [0.07, 0.04, 0.06], features: [['crater', 0, 0, 38, 0.3], ['plateau', -0.48, -0.32, 22, 0.22], ['plateau', 0.5, -0.28, 18, 0.2], ['plateau', 0.4, 0.44, 14, 0.18]] },
}
export const PAPER_REGIONS = Object.keys(DEF)
// few, tall treads read as stacked cardstock; many thin ones read as voxel stairs
export const PAPER_LEVELS = [0.3, 2.6, 6.4, 11.5, 18, 26, 35, 46, 58, 70]

const cache = new Map()
/** The authored composition for one region: terrain queries plus its signature features. */
export function papercraftRegion(id) {
  if (cache.has(id)) return cache.get(id)
  const d = DEF[id], rng = makeRng(hashSeed(id, 'papercraft')), phase = d.lobes.map(() => rng() * Math.PI * 2)
  const coastAt = (a) => R * Math.min(0.97, Math.max(0.66, 0.84 + d.lobes.reduce((s, k, i) => s + k * Math.sin((i + 2) * a + phase[i]), 0)))
  const features = d.features.map(([kind, fx, fz, h, r]) => ({ kind, x: fx * R, z: fz * R, h, r: r * R }))
  const islets = features.filter((f) => f.kind === 'islet')
  const mainE = (x, z) => Math.hypot(x, z) / coastAt(Math.atan2(z, x))
  const ripple = (x, z) => (Math.sin(x * 0.07 + phase[0]) * Math.cos(z * 0.06 + phase[1]) + Math.sin((x + z) * 0.045 + phase[2])) * 0.6
  function heightAt(x, z) {
    const e = mainE(x, z)
    let land = e < 1 ? 1 - smoothstep(0.86, 1, e) : 0
    for (const f of islets) land = Math.max(land, 1 - smoothstep(0.75, 1, Math.hypot(x - f.x, z - f.z) / f.r))
    if (land <= 0) return -3 - Math.min(20, (e - 1) * 30)
    let h = 2.2 + ripple(x, z)
    for (const f of features) {
      // Kanto's peaks are never perfect cones: a lobed footprint and noisy flanks make each terrace ring irregular
      const fa = Math.atan2(z - f.z, x - f.x), lobe = f.kind === 'lake' || f.kind === 'bay' ? 1 : 1 + 0.16 * Math.sin(3 * fa + f.x) + 0.09 * Math.sin(5 * fa + f.z) + 0.06 * ripple(x * 2.3, z * 2.3)
      const t = 1 - Math.hypot(x - f.x, z - f.z) / (f.r * lobe)
      if (t <= 0) continue
      if (f.kind === 'peak' || f.kind === 'ridge') h = Math.max(h, 2 + f.h * sm(c01(t)) ** 1.15)
      else if (f.kind === 'volcano') h = Math.max(h, 2 + f.h * sm(c01(t)) ** 1.1 - (t > 0.8 ? (t - 0.8) * f.h * 1.4 : 0))
      else if (f.kind === 'crater') h = Math.max(h, 2 + f.h * sm(c01(t * 1.6)) * (t > 0.55 ? 1 - (t - 0.55) * 1.6 : 1))
      else if (f.kind === 'plateau') h = Math.max(h, f.h * smoothstep(0, 0.35, t))
      else if (f.kind === 'islet') h = Math.max(h, 1.6 + f.h * sm(c01(t)))
      else if (f.kind === 'lake' || f.kind === 'bay') h = Math.min(h, -1.6 + (1 - smoothstep(0.55, 1, t)) * -1.4 + (1 - c01(t * 1.4)) * 3.6)
    }
    return h * land + -3 * (1 - land)
  }
  const walkable = (x, z) => heightAt(x, z) > 0.9 && features.every((f) => !(f.kind === 'lake' || f.kind === 'bay') || Math.hypot(x - f.x, z - f.z) > f.r * 0.9)
  const slopeAt = (x, z) => Math.max(Math.abs(heightAt(x + 3, z) - heightAt(x - 3, z)), Math.abs(heightAt(x, z + 3) - heightAt(x, z - 3))) / 6
  /** Nearest dry (or, with water, wet) point to (x, z). */
  const settle = (x, z, water = false) => {
    const ok = water ? (a, b) => heightAt(a, b) < -1 && Math.hypot(a, b) < coastAt(Math.atan2(b, a)) * 1.12 + 12 : walkable
    if (ok(x, z)) return { x, z }
    for (let r = 3; r <= 240; r += 3) for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2 + r, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (ok(px, pz)) return { x: px, z: pz } }
    return { x: 0, z: 0 }
  }
  const c = { id, biome: d.biome, landmark: d.landmark, features, coastAt, heightAt, walkable, slopeAt, settle, levels: PAPER_LEVELS, islets }
  cache.set(id, c)
  return c
}

/** Relocate every town/habitat/landmark onto the new composition; ids, names, gyms, radii and routes are kept. */
export function paperLayout(region, base) {
  const c = papercraftRegion(region.id), rng = makeRng(hashSeed(region.id, 'paper-layout'))
  const placed = [], lakes = new Set()
  const free = (p, r) => placed.every((o) => Math.hypot(p.x - o.x, p.z - o.z) >= (r + o.r) * 0.75)
  const flat = (p) => c.walkable(p.x, p.z) && c.slopeAt(p.x, p.z) < 0.7
  const spot = (r, ok, rMax = 0.82) => {
    for (let n = 0; n < 4000; n++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * rMax
      const p = { x: Math.cos(a) * c.coastAt(a) * d, z: Math.sin(a) * c.coastAt(a) * d }
      if (ok(p) && free(p, n > 2500 ? r * 0.6 : r)) return p
    }
    throw new Error(`papercraft layout: no spot in ${region.id}`)
  }
  const towns = base.towns.map((t) => { const p = spot(12, flat); placed.push({ ...p, r: 12 }); return { ...t, x: p.x, z: p.z } })
  const zones = base.zones.map((z) => {
    if (z.kind === 'sea') {
      for (let n = 0; n < 2000; n++) {
        const a = rng() * Math.PI * 2, d = c.coastAt(a) + z.r * (0.7 + rng() * 0.3) + 4
        const p = { x: Math.cos(a) * d, z: Math.sin(a) * d }
        if (c.heightAt(p.x, p.z) < -1 && free(p, z.r * 0.5)) return { ...z, ...p }
      }
      throw new Error(`papercraft layout: no sea spot in ${region.id}`)
    }
    if (z.kind === 'lake') {
      // a lake habitat sits in a lake basin; once the basins are used up, on the shallow shelf just off the coast
      const basin = c.features.find((f) => (f.kind === 'lake' || f.kind === 'bay') && !lakes.has(f))
      if (basin) lakes.add(basin)
      for (let n = 0; n < 2000; n++) {
        const a = rng() * Math.PI * 2
        const p = basin ? { x: basin.x + Math.cos(a) * basin.r * 0.3 * rng(), z: basin.z + Math.sin(a) * basin.r * 0.3 * rng() } : { x: Math.cos(a) * (c.coastAt(a) + 8 + rng() * 6), z: Math.sin(a) * (c.coastAt(a) + 8 + rng() * 6) }
        if (c.heightAt(p.x, p.z) < -1 && free(p, z.r * 0.6)) { placed.push({ ...p, r: z.r * 0.6 }); return { ...z, ...p } }
      }
      throw new Error(`papercraft layout: no lake spot in ${region.id}`)
    }
    const ok = z.kind === 'mountain' ? (p) => c.walkable(p.x, p.z) && c.heightAt(p.x, p.z) > 6 || flat(p) : flat
    const p = spot(z.r, ok)
    placed.push({ ...p, r: z.r })
    return { ...z, x: p.x, z: p.z }
  })
  const lm = spot(16, flat, 0.7)
  return { towns, zones, routes: base.routes, landmark: { kind: base.landmark.kind, x: lm.x, z: lm.z } }
}
