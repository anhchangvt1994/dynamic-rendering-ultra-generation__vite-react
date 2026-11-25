import { MATERIALS } from '../../materials.mjs'

const m = MATERIALS.ghost
export default {
  id: 'shadow-ball',
  tier: 'S',
  archetype: 'lob',
  material: m,
  variant: 906,
  timing: { anticipation: 0.24, travel: 0.34, impact: 0.42 },
  camera: { zoom: 0.03, shake: 1.0 },
  decal: 'shadow-pool',
  tileFx: null,
  tracks: [
    { phase: 'cast', layer: 'under', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'shadow-pool', radius: 46, spin: -2.2, color: m.color, rings: 2, flat: true } },
    { phase: 'cast', layer: 'over', primitive: 'flipbook', at: 0.1, dur: 0.9, params: { frame: 'smoke-puff', size: 68, fps: 20, color: m.color } },
    { phase: 'travel', layer: 'over', primitive: 'vfx', at: 0, dur: 1, params: { kind: 'shadow', travel: true, wc: 1.9, seed: 61 } },
    { phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: 'spiral', width: 32, frame: 'smoke', color: m.color, scroll: 3.0 } },
    { phase: 'travel', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 28, frame: 'skull', color: m.color, accent: m.accent, spread: 24, speed: 80, gravity: -30, drag: 0.92, size: [12, 22], life: [0.18, 0.38], stretch: 1.2, additive: true, seed: 601 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0, dur: 0.95, params: { kind: 'shadow', wc: 2.6, seed: 62 } },
    { phase: 'impact', layer: 'over', primitive: 'flipbook', at: 0, dur: 0.95, params: { frame: 'smoke-puff', size: 128, fps: 24, color: m.color } },
    { phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.95, params: { count: 44, frame: 'skull', color: m.color, accent: m.accent, spread: 50, speed: 140, gravity: -90, drag: 0.9, size: [12, 26], life: [0.25, 0.55], stretch: 1.4, additive: true, seed: 602 } },
    { phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 16, frame: 'smoke', color: '#2b1d45', accent: m.accent, spread: 42, speed: 30, gravity: -50, drag: 0.95, size: [14, 26], life: [0.35, 0.7], stretch: 1, additive: false, seed: 603 } },
  ],
}
