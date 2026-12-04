// Hoenn's reef rings the island in eight calm clusters: a few large, readable creatures. Pure.
import { DEPTH } from './hoennTerrain.mjs'
export const hoennFloor = -DEPTH + 0.4
export function hoennReefSites() {
  const out = [], at = (kind, a, rf, dy = 0, x = {}) => out.push({ kind, a, rf, y: hoennFloor + dy, ...x })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2, rf = 0.94 + (i % 2) * 0.015
    at('coral', a, rf); at('seaweed', a + 0.08, rf + 0.005)
    if (i % 2 === 0) at('starfish', a + 0.14, rf - 0.01); else at('seaweed', a - 0.08, rf)
  }
  for (const a of [0.9, 2.9, 4.9]) at('crab', a, 0.95, 0, { swing: 0.1 })
  for (const a of [1.7, 3.6, 5.6]) at('shrimp', a, 0.95)
  for (const a of [0.5, 3.6]) at('turtle', a, 0.95, 9, { swing: 0.5, speed: 0.08 })
  for (const a of [1.2, 3.2, 5.2]) at('jelly', a, 0.955, 14, { swing: 0.1, speed: 0.12 })
  for (let i = 0; i < 8; i++) at('fish', (i / 8) * Math.PI * 2 + 0.1, 0.95, 6 + (i % 4) * 3, { swing: 0.2, speed: 0.3 + (i % 3) * 0.1, hue: i % 2 })
  return out
}
