import { MATERIALS } from '../../materials.mjs'

const m = MATERIALS.psychic
export default {
  id: 'psychic',
  tier: 'S',
  archetype: 'burst',
  material: m,
  variant: 905,
  timing: { anticipation: 0.24, travel: 0.3, impact: 0.42 },
  camera: { zoom: 0.03, shake: 0.9 },
  decal: 'rune-floor',
  tileFx: null,
  tracks: [
    { phase: 'cast', layer: 'under', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'rune-floor', radius: 48, spin: 2.4, color: m.color, rings: 3, flat: true } },
    { phase: 'cast', layer: 'over', primitive: 'vfx', at: 0, dur: 1, params: { kind: 'psychic', wc: 1.7, seed: 51 } },
    { phase: 'cast', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 24, frame: 'rune', color: m.color, accent: m.accent, spread: 40, speed: 50, gravity: -30, drag: 0.93, size: [10, 20], life: [0.22, 0.45], stretch: 1, additive: true, seed: 501 } },
    { phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: 'spiral', width: 24, frame: 'rune', color: m.color, scroll: 3.5 } },
    { phase: 'impact', layer: 'under', primitive: 'glyph', at: 0, dur: 0.95, params: { frame: 'rune-floor', radius: 64, spin: -3.2, color: m.color, rings: 3, flat: true } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0, dur: 1, params: { kind: 'psychic', wc: 2.8, seed: 52 } },
    { phase: 'impact', layer: 'over', primitive: 'glyph', at: 0.05, dur: 0.9, params: { frame: 'rune', radius: 48, spin: 2.8, color: m.accent, rings: 2 } },
    { phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.9, params: { count: 40, frame: 'glint', color: m.color, accent: m.accent, spread: 54, speed: 120, gravity: -20, drag: 0.9, size: [10, 22], life: [0.22, 0.5], stretch: 1.4, additive: true, seed: 502 } },
    { phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 14, frame: 'rune', color: m.color, accent: m.accent, spread: 38, speed: 24, gravity: -25, drag: 0.96, size: [8, 16], life: [0.3, 0.65], stretch: 1, additive: true, seed: 503 } },
  ],
}
