import { MATERIALS } from '../../materials.mjs'

const m = MATERIALS.fire
export default {
  id: 'flamethrower',
  tier: 'S',
  archetype: 'beam',
  material: m,
  variant: 901,
  timing: { anticipation: 0.24, travel: 0.36, impact: 0.42 },
  camera: { zoom: 0.03, shake: 1.0 },
  decal: 'scorch',
  tileFx: null,
  tracks: [
    { phase: 'cast', layer: 'under', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'rune-floor', radius: 46, spin: 2.6, color: m.color, rings: 2, flat: true } },
    { phase: 'cast', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 28, frame: 'ember', color: m.color, accent: m.accent, spread: 36, speed: 65, gravity: -90, drag: 0.92, size: [10, 22], life: [0.2, 0.38], stretch: 1.5, additive: true, seed: 101 } },
    { phase: 'travel', layer: 'over', primitive: 'vfx', at: 0, dur: 1, params: { kind: 'flame', line: true, hc: 1.9, padc: 1.4, seed: 11 } },
    { phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: 'wave', width: 34, frame: 'flame', color: m.color, scroll: 3.5 } },
    { phase: 'travel', layer: 'over', primitive: 'beam', at: 0.05, dur: 0.95, params: { core: '#fff9c4', shell: '#ff6a24', color: m.color, noise: 1.8, width: 32 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0, dur: 0.9, params: { kind: 'inferno', wc: 2.6, hc: 2.5, dy: -0.15, seed: 12 } },
    { phase: 'impact', layer: 'over', primitive: 'flipbook', at: 0, dur: 0.95, params: { frame: 'fire-loop', size: 124, fps: 28, color: m.color } },
    { phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.9, params: { count: 48, frame: 'ember', color: m.color, accent: m.accent, spread: 42, speed: 170, gravity: -60, drag: 0.9, size: [10, 24], life: [0.25, 0.55], stretch: 2.1, additive: true, seed: 102 } },
    { phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 18, frame: 'smoke', color: '#45405f', accent: '#ff792e', spread: 36, speed: 36, gravity: -45, drag: 0.95, size: [14, 28], life: [0.35, 0.7], stretch: 1, additive: false, seed: 103 } },
  ],
}
