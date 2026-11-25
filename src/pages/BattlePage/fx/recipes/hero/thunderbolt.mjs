import { MATERIALS } from '../../materials.mjs'

const m = MATERIALS.electric
export default {
  id: 'thunderbolt',
  tier: 'S',
  archetype: 'lightning',
  material: m,
  variant: 902,
  timing: { anticipation: 0.2, travel: 0.28, impact: 0.4 },
  camera: { zoom: 0.035, shake: 1.1 },
  decal: 'spark-mark',
  tileFx: null,
  tracks: [
    { phase: 'cast', layer: 'under', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'bolt', radius: 44, spin: 3.4, color: m.color, rings: 2, flat: true } },
    { phase: 'cast', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 24, frame: 'spark', color: m.color, accent: m.accent, spread: 40, speed: 95, gravity: 0, drag: 0.88, size: [12, 22], life: [0.15, 0.3], stretch: 2.4, additive: true, seed: 201 } },
    { phase: 'travel', layer: 'over', primitive: 'bolt', at: 0, dur: 1, params: { branches: 4, color: m.color, flicker: 1, width: 18, seed: 202 } },
    { phase: 'travel', layer: 'over', primitive: 'bolt', at: 0.15, dur: 0.85, params: { branches: 3, color: '#ffffff', flicker: 1, width: 10, seed: 203 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0, dur: 0.85, params: { kind: 'bolt', wc: 1.5, hc: 3.6, dy: -1.35, seed: 21 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0.12, dur: 0.7, params: { kind: 'barrage', wc: 2.2, seed: 22 } },
    { phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.9, params: { count: 52, frame: 'spark', color: m.color, accent: '#ffffff', spread: 48, speed: 210, gravity: 40, drag: 0.86, size: [10, 24], life: [0.18, 0.42], stretch: 2.8, additive: true, seed: 204 } },
    { phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 14, frame: 'bolt', color: m.color, accent: '#ffffff', spread: 40, speed: 45, gravity: 0, drag: 0.9, size: [8, 16], life: [0.25, 0.55], stretch: 1.5, additive: true, seed: 205 } },
  ],
}
