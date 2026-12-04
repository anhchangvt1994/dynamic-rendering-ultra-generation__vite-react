// The sea under the island: one transparent block, a sandy seabed that shelves up to the shore, and a few reef clusters.
import { PALETTES } from './artBible.mjs'
import { BAY_ANGLE } from './kantoTerrain.mjs'

export const OCEAN_D = 32
const sm = (t) => t * t * (3 - 2 * t)
const c01 = (v) => Math.min(1, Math.max(0, v))
/** Seabed height by tray-radius fraction: flat at the wall (rf ≥ 0.95), rising to meet the island's edge (-3) at rf 0.86. */
export const seabedY = (rf) => (rf >= 0.95 ? -OCEAN_D + 0.4 : -3.5 - (OCEAN_D - 3.9) * sm(c01((rf - 0.86) / 0.09)))

const lerpHex = (a, b, u) => {
  const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16)
  return '#' + [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * u).toString(16).padStart(2, '0')).join('')
}
/** One gradient for surface (0), wall and floor (1): the same turquoise-to-blue everywhere. */
export const waterTone = (u) => lerpHex(PALETTES.kanto.water, PALETTES.kanto.waterDeep, c01(u) * 1.0)

/** Reef clusters spread ±1.2 rad around `front` (Kanto's bay by default). */
export function reefSites(front = BAY_ANGLE) {
  const S = (kind, da, rf, dy = 0, extra = {}) => ({ kind, a: front + da, rf, y: seabedY(rf) + dy, ...extra })
  const out = []
  // five clusters along the front of the island
  const C = [-1.1, -0.55, 0, 0.55, 1.1]
  C.forEach((da, i) => {
    out.push(S('coral', da - 0.05, 0.955 + (i % 2) * 0.01), S('seaweed', da + 0.04, 0.96), S('seaweed', da + 0.1, 0.95 + (i % 2) * 0.015))
    if (i % 2 === 0) out.push(S('coral', da + 0.14, 0.95))
    out.push(S('starfish', da - 0.12, 0.955))
  })
  out.push(S('seaweed', 1.7, 0.96), S('seaweed', -1.7, 0.96))
  out.push(S('crab', -0.5, 0.955, 0, { swing: 0.1 }), S('crab', 0.6, 0.95, 0, { swing: 0.08 }))
  out.push(S('shrimp', 0.05, 0.955), S('shrimp', -0.95, 0.95), S('shrimp', 0.95, 0.955))
  out.push(S('jelly', -0.75, 0.955, 25, { swing: 0.1, speed: 0.15 }), S('jelly', 0.45, 0.955, 22, { swing: 0.1, speed: 0.12 }), S('jelly', 1.0, 0.955, 27, { swing: 0.1, speed: 0.1 }))
  out.push(S('turtle', 0.2, 0.955, 9, { swing: 0.55, speed: 0.1 }))
  const fy = [[-1.0, 8, 0], [-0.4, 14, 1], [0.1, 18, 0], [0.7, 11, 1], [1.2, 16, 0], [0.4, 22, 1]]
  fy.forEach(([da, dy, hue], i) => out.push(S('fish', da, 0.955, dy, { swing: 0.22, speed: 0.35 + (i % 3) * 0.1, hue })))
  return out
}
