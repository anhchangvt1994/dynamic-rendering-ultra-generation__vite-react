import { MATERIALS } from '../../materials.mjs'

const m = MATERIALS.ground
export default {
  id: 'earthquake',
  tier: 'S',
  archetype: 'quake',
  material: m,
  variant: 904,
  timing: { anticipation: 0.28, travel: 0.25, impact: 0.48 },
  camera: { zoom: 0.035, shake: 1.5 },
  decal: 'crack',
  tileFx: 'telegraph',
  tracks: [
    { phase: 'cast', layer: 'under', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'crack', radius: 58, spin: 0.4, color: m.color, rings: 2, flat: true } },
    { phase: 'cast', layer: 'under', primitive: 'vfx', at: 0, dur: 1, params: { kind: 'fissure', wc: 2.6, hc: 1.7, dy: 0.35, seed: 41 } },
    { phase: 'cast', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 22, frame: 'dust', color: m.color, accent: m.accent, spread: 64, speed: 55, gravity: -40, drag: 0.92, size: [14, 26], life: [0.22, 0.45], stretch: 1, additive: false, seed: 401 } },
    { phase: 'travel', layer: 'under', primitive: 'ribbon', at: 0, dur: 1, params: { path: 'wave', width: 42, frame: 'crack', color: m.color, scroll: 2.5 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0.05, dur: 0.9, params: { kind: 'rock', wc: 3.2, seed: 43 } },
    { phase: 'impact', layer: 'under', primitive: 'vfx', at: 0, dur: 1, params: { kind: 'fissure', wc: 5.4, hc: 3.4, dy: 0.3, seed: 42 } },
    { phase: 'impact', layer: 'over', primitive: 'shards', at: 0, dur: 0.95, params: { kind: 'rock', count: 28, burst: 185, gravity: 320, color: m.color, seed: 402 } },
    { phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.95, params: { count: 44, frame: 'dust', color: m.color, accent: m.accent, spread: 72, speed: 145, gravity: 110, drag: 0.91, size: [16, 32], life: [0.28, 0.6], stretch: 1.2, additive: false, seed: 403 } },
    { phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 16, frame: 'dust', color: m.color, accent: m.accent, spread: 58, speed: 28, gravity: 30, drag: 0.96, size: [12, 24], life: [0.35, 0.7], stretch: 1, additive: false, seed: 404 } },
  ],
}
