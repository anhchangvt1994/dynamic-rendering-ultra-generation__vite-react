import { MATERIALS } from '../../materials.mjs'

const m = MATERIALS.fighting
export default {
  id: 'close-combat',
  tier: 'S',
  archetype: 'punch',
  material: m,
  variant: 907,
  timing: { anticipation: 0.18, travel: 0.24, impact: 0.46 },
  camera: { zoom: 0.035, shake: 1.4 },
  decal: 'crack',
  tileFx: null,
  tracks: [
    { phase: 'cast', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 22, frame: 'spark', color: m.color, accent: m.accent, spread: 30, speed: 110, gravity: 0, drag: 0.88, size: [10, 20], life: [0.15, 0.3], stretch: 2.2, additive: true, seed: 701 } },
    { phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: 'line', width: 26, frame: 'fist', color: m.accent, scroll: 4.5 } },
    // 4 rapid strikes + 1 finishing burst
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0, dur: 0.4, params: { kind: 'barrage', wc: 1.7, dy: -0.25, seed: 71 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0.2, dur: 0.4, params: { kind: 'barrage', wc: 1.9, dy: 0.15, seed: 72 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0.42, dur: 0.58, params: { kind: 'barrage', wc: 3.0, seed: 73 } },
    { phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.75, params: { count: 36, frame: 'fist', color: m.color, accent: m.accent, spread: 44, speed: 185, gravity: 0, drag: 0.86, size: [16, 28], life: [0.16, 0.35], stretch: 1.6, additive: true, seed: 702 } },
    { phase: 'impact', layer: 'over', primitive: 'shards', at: 0.4, dur: 0.6, params: { kind: 'rock', count: 16, burst: 160, gravity: 240, color: m.accent, seed: 703 } },
    { phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 14, frame: 'dust', color: m.accent, accent: '#ffffff', spread: 40, speed: 45, gravity: 20, drag: 0.94, size: [10, 20], life: [0.25, 0.55], stretch: 1, additive: false, seed: 704 } },
  ],
}
