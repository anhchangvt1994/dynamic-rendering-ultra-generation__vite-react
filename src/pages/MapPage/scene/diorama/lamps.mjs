// Where the lights are: a few street lamps, a warm window glow per house and the lighthouse lantern. Pure.
import { groundAt } from './kantoTerrain.mjs'

export const LANTERN_H = (7.7 + 45 - 4.5 + 3.4) * 1.05
export function lampSites(L) {
  const posts = L.towns.slice(0, 7).map((t, i) => {
    const a = 0.9 + i * 1.7
    const x = t.x + Math.cos(a) * 9, z = t.z + Math.sin(a) * 9
    return { x, z, y: groundAt(x, z) }
  })
  const windows = L.houses.map((h) => {
    const x = h.x + Math.sin(h.turn) * 4.6 * h.s, z = h.z + Math.cos(h.turn) * 4.6 * h.s
    return { x, z, y: groundAt(h.x, h.z) + 3.6 * h.s, s: h.s }
  })
  const beam = { x: L.landmark.x, z: L.landmark.z, y: groundAt(L.landmark.x, L.landmark.z) + LANTERN_H }
  return { posts, windows, beam }
}
