// Backdrop sampled from the paper references: warm cream sky fading to pale sage, cream paper clouds.
export const PAPER_SKY = { top: '#d9e3c9', mid: '#e9e5c9', low: '#dfe3c4', background: '#e4e5c6', fog: '#e8e6c8', cloud: '#fbf6e4', cloudShade: '#e6dfc0', sun: '#fff1c4' }

import { makeRng } from '../rng.mjs'
/** The camera looks from +z at the island: anything in front of it, near its height and within its width hides it. */
export const cloudBlocksIsland = (x, y, z) => z > -150 && Math.abs(x) < 500 && y > -250 && y < 450

/** Backdrop cloud placements (deterministic): rejection-sampled so none blocks the island, none is huge. */
export function skyCloudSlots(count) {
  const rng = makeRng(31), out = []
  while (out.length < count) {
    const a = rng() * Math.PI * 2, d = 520 + rng() * 700, i = out.length
    const x = Math.cos(a) * d * 0.8, y = i % 3 ? 120 + rng() * 260 : -140 - rng() * 120, z = Math.sin(a) * d * 0.8 + 140, scale = 28 + rng() * 14, v = 3 + rng() * 5
    if (!cloudBlocksIsland(x, y, z)) out.push({ x, y, z, scale, v })
  }
  return out
}

/** Hot-air balloon placements: behind or beside the island, never near the camera (z < 50), kept 150+ apart. */
export function skyBalloonSlots(count) {
  const rng = makeRng(77), out = []
  for (let tries = 0; out.length < count && tries < 4000; tries++) {
    const s = { x: (rng() - 0.5) * 1700, y: 110 + rng() * 270, z: -700 + rng() * 740, scale: 1.2 + rng() * 1.2, phase: rng() * 6.28, drift: 1.5 + rng() * 2.5 }
    if (cloudBlocksIsland(s.x, s.y, s.z) || s.z >= 50) continue
    if (out.some((o) => Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z) < 150)) continue
    out.push(s)
  }
  return out
}
