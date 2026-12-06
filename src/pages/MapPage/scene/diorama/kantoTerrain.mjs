// Kanto diorama terrain (pure): a stepped mountain behind, a plateau with a lake that spills as a waterfall into a river
// winding to a bay at the front, a pond on the way, sandy banks and a headland for the lighthouse.
import { hashSeed, makeRng } from '../../rng.mjs'

export const R = 190
export const SEA = -0.2
export const FLOOR = -3.2
export const LAKE = { x: -10, z: 20, r: 24, y: 17 }
export const PLATEAU = { x: -32, z: 14, r: 54 }
export const PEAKS = [
  { x: -80, z: -62, h: 50, r: 72 },
  { x: -18, z: -84, h: 33, r: 46 },
  { x: 86, z: -52, h: 21, r: 44 },
]
export const RIVER = { pts: [[28, 26], [44, 36], [56, 56], [64, 80], [78, 106], [94, 134], [108, 168]], w0: 4.6, w1: 9 }
export const POND = { x: 56, z: 56, r: 15 }
export const FALL = { a: [10, 22], b: [27, 26], w: 4.2 }
export const BAY_ANGLE = Math.atan2(168, 108)

const hash = (i, j, s) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s | 0, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const sm = (t) => t * t * (3 - 2 * t)
const clamp01 = (v) => Math.min(1, Math.max(0, v))
export const smoothstep = (a, b, x) => sm(clamp01((x - a) / (b - a)))
const noise = (s, x, z) => {
  const i = Math.floor(x), j = Math.floor(z)
  const u = sm(x - i), v = sm(z - j)
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const SEED = hashSeed('kanto', 'diorama-terrain')
const fbm = (x, z) => noise(SEED, x, z) * 0.6 + noise(SEED + 5, x * 2.2, z * 2.2) * 0.3 + noise(SEED + 9, x * 4.6, z * 4.6) * 0.1
const phase = Array.from({ length: 4 }, (_, k) => makeRng(hashSeed('kanto', 'coast', k))() * Math.PI * 2)
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))

/** Distance from the centre to the coast at `angle`: a fuller shape than before, with a cove where the river meets the sea. */
export function coastAt(angle) {
  let r = 0.87 + 0.045 * Math.sin(2 * angle + phase[0]) + 0.035 * Math.sin(3 * angle + phase[1]) + 0.025 * Math.sin(5 * angle + phase[2]) + 0.014 * Math.sin(8 * angle + phase[3])
  r -= 0.1 * Math.exp(-((angDiff(angle, BAY_ANGLE) / 0.34) ** 2))
  return R * Math.min(0.97, Math.max(0.7, r))
}
/** The water tray hugs the coast (a pool, not a disc). */
export const trayAt = (angle) => coastAt(angle) * 1.17 + 16

const segDist = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az
  const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))
  return { d: Math.hypot(x - (ax + dx * t), z - (az + dz * t)), t }
}
const LEN = RIVER.pts.slice(1).map((p, i) => Math.hypot(p[0] - RIVER.pts[i][0], p[1] - RIVER.pts[i][1]))
const TOTAL = LEN.reduce((a, b) => a + b, 0)
/** Nearest river point: distance, half-width there and progress 0..1 (source → mouth). */
export function riverAt(x, z) {
  let best = { d: Infinity, t: 0 }
  let acc = 0
  for (let i = 0; i < RIVER.pts.length - 1; i++) {
    const [ax, az] = RIVER.pts[i], [bx, bz] = RIVER.pts[i + 1]
    const s = segDist(x, z, ax, az, bx, bz)
    if (s.d < best.d) best = { d: s.d, t: (acc + s.t * LEN[i]) / TOTAL }
    acc += LEN[i]
  }
  return { ...best, w: RIVER.w0 + (RIVER.w1 - RIVER.w0) * best.t }
}
export const lakeDist = (x, z) => Math.hypot(x - LAKE.x, z - LAKE.z)
export const pondDist = (x, z) => Math.hypot(x - POND.x, z - POND.z)
export const inside = (x, z) => Math.hypot(x, z) < coastAt(Math.atan2(z, x))

export function heightAt(x, z) {
  const a = Math.atan2(z, x)
  const cr = coastAt(a)
  const e = Math.hypot(x, z) / cr
  if (e >= 1) return Math.max(FLOOR, 0.2 - (e - 1) * 34)
  let h = 2.4 + (fbm(x * 0.028, z * 0.028) - 0.42) * 3.4
  let m = 0
  let peakNoise
  for (const p of PEAKS) {
    const t = clamp01(1 - Math.hypot(x - p.x, z - p.z) / p.r)
    if (t === 0) continue
    // The noise is shared by every overlapping peak, and irrelevant outside it.
    peakNoise ??= 0.88 + 0.24 * noise(SEED + 3, x * 0.06, z * 0.06)
    m = Math.max(m, p.h * sm(t) ** 1.2 * peakNoise)
  }
  h += m
  if (h > 9) {
    const step = 6.5
    const f = h / step
    const fl = Math.floor(f)
    h = (fl + smoothstep(0.46, 0.54, f - fl)) * step
  }
  const pd = Math.hypot(x - PLATEAU.x, z - PLATEAU.z)
  const p = 1 - smoothstep(PLATEAU.r * 0.9, PLATEAU.r, pd)
  if (p > 0) h += (LAKE.y + 0.5 + (fbm(x * 0.05, z * 0.05) - 0.5) * 1.6 - h) * p
  const b = 1 - smoothstep(LAKE.r * 0.7, LAKE.r * 1.0, lakeDist(x, z))
  if (b > 0) h += (LAKE.y - 2.6 - h) * b
  // the spill: a ramp from the lake rim down to the river's head
  const f = segDist(x, z, FALL.a[0], FALL.a[1], FALL.b[0], FALL.b[1])
  const fm = 1 - smoothstep(FALL.w, FALL.w + 5, f.d)
  if (fm > 0) h += (LAKE.y - 0.6 + (1.2 - (LAKE.y - 0.6)) * sm(f.t) - h) * fm
  const rv = riverAt(x, z)
  const rm = 1 - smoothstep(rv.w, rv.w + 7, rv.d)
  if (rm > 0 && !(rv.t < 0.01 && fm > 0)) h += (Math.min(h, -1.6 - rv.t * 0.6) - h) * rm
  const pn = 1 - smoothstep(POND.r, POND.r + 7, pondDist(x, z))
  if (pn > 0) h += (Math.min(h, -1.7) - h) * pn
  const beach = smoothstep(0.86, 0.99, e)
  return Math.max(FLOOR, h * (1 - beach) + 0.5 * beach - (e > 0.985 ? (e - 0.985) * 80 : 0))
}

// Discrete paper elevations for the upcoming terraced mesh; the current collision surface is unchanged.
export const PAPER_LEVELS = [-3.2, -1.4, -0.75, -0.25, 0.3, 0.75, 1.2, 1.75, 2.4, 3.15, 4, 5, 6.2, 7.4, 8.6, 10, 11.4, 12.9, 14.5, 16.3, 18.2, 20.3, 22.5, 25, 28, 32, 36, 40, 46, 52, 60]
export function paperHeightAt(x, z) {
  const h = heightAt(x, z)
  let level = PAPER_LEVELS[0]
  for (const next of PAPER_LEVELS) { if (next > h) break; level = next }
  return level
}

/** Ground characters stand on (0 = sea level). */
export const groundAt = (x, z) => {
  const h = heightAt(x, z)
  return h <= 0 ? 0 : Math.max(0.2, h)
}
export const slopeAt = (x, z) => {
  const s = 3
  return Math.max(Math.abs(heightAt(x + s, z) - heightAt(x - s, z)), Math.abs(heightAt(x, z + s) - heightAt(x, z - s))) / (2 * s)
}
/** On the island's dry ground: not the sea, the river, the pond or the lake. */
export const walkable = (x, z) => inside(x, z) && heightAt(x, z) > 0.8 && lakeDist(x, z) > LAKE.r * 0.98
export const waterHere = (x, z) => (inside(x, z) ? heightAt(x, z) <= 0.2 && lakeDist(x, z) > LAKE.r : Math.hypot(x, z) < trayAt(Math.atan2(z, x)) * 0.94) || lakeDist(x, z) < LAKE.r * 0.9

/** Nearest dry point to (x, z), so anything placed from older coordinates ends up on the land. */
export function settle(x, z, water = false) {
  const ok = water ? waterHere : walkable
  if (ok(x, z)) return { x, z }
  for (let r = 3; r <= 90; r += 3)
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2 + r
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
      if (ok(px, pz)) return { x: px, z: pz }
    }
  return { x: 40, z: 0 }
}
