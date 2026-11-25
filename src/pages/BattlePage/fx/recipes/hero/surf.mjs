import { MATERIALS } from '../../materials.mjs'

const m = MATERIALS.water
export default {
  id: 'surf',
  tier: 'S',
  archetype: 'sweep',
  material: m,
  variant: 903,
  timing: { anticipation: 0.25, travel: 0.38, impact: 0.44 },
  camera: { zoom: 0.03, shake: 1.0 },
  decal: 'puddle',
  tileFx: 'telegraph',
  tracks: [
    { phase: 'cast', layer: 'under', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'puddle', radius: 52, spin: 1.6, color: m.color, rings: 2, flat: true } },
    { phase: 'cast', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 24, frame: 'bubble', color: m.color, accent: m.accent, spread: 46, speed: 60, gravity: -60, drag: 0.93, size: [10, 20], life: [0.22, 0.45], stretch: 1, additive: false, seed: 301 } },
    { phase: 'travel', layer: 'over', primitive: 'vfx', at: 0, dur: 1, params: { kind: 'tidal', line: true, hc: 2.3, padc: 1.6, seed: 31 } },
    { phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: 'wave', width: 52, frame: 'splash', color: m.color, scroll: 3.2 } },
    { phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0.08, dur: 0.92, params: { path: 'wave', width: 28, frame: 'bubble', color: '#e0f7ff', scroll: 4.0 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0, dur: 0.8, params: { kind: 'barrage', wc: 2.6, color: '#e0f7ff', seed: 32 } },
    { phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.9, params: { count: 46, frame: 'droplet', color: m.color, accent: m.accent, spread: 56, speed: 165, gravity: 240, drag: 0.94, size: [10, 22], life: [0.25, 0.55], stretch: 1.9, additive: false, seed: 302 } },
    { phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 16, frame: 'bubble', color: m.accent, accent: '#ffffff', spread: 44, speed: 30, gravity: -35, drag: 0.95, size: [8, 16], life: [0.3, 0.65], stretch: 1, additive: true, seed: 303 } },
  ],
}
