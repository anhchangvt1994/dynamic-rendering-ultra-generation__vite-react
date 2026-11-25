import { MATERIALS } from '../../materials.mjs'

const m = MATERIALS.ice
export default {
  id: 'ice-beam',
  tier: 'S',
  archetype: 'beam',
  material: m,
  variant: 908,
  timing: { anticipation: 0.22, travel: 0.34, impact: 0.42 },
  camera: { zoom: 0.03, shake: 0.95 },
  decal: 'frost',
  tileFx: null,
  tracks: [
    { phase: 'cast', layer: 'under', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'frost', radius: 46, spin: 1.8, color: m.color, rings: 2, flat: true } },
    { phase: 'cast', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 24, frame: 'shard', color: m.color, accent: '#ffffff', spread: 34, speed: 60, gravity: 0, drag: 0.92, size: [10, 20], life: [0.2, 0.38], stretch: 1.5, additive: true, seed: 801 } },
    { phase: 'travel', layer: 'over', primitive: 'beam', at: 0, dur: 1, params: { core: '#ffffff', shell: '#88e7ff', color: m.color, noise: 1.1, width: 58 } },
    { phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0.05, dur: 0.95, params: { path: 'wave', width: 40, frame: 'shard', color: '#e0f7ff', scroll: 4.0 } },
    { phase: 'impact', layer: 'over', primitive: 'vfx', at: 0, dur: 1, params: { kind: 'frost', wc: 2.5, seed: 81 } },
    { phase: 'impact', layer: 'over', primitive: 'shards', at: 0, dur: 0.95, params: { kind: 'ice', count: 26, burst: 165, gravity: 200, color: m.color, seed: 802 } },
    { phase: 'impact', layer: 'over', primitive: 'glyph', at: 0, dur: 0.9, params: { frame: 'frost', radius: 52, spin: 0.8, color: '#ffffff', rings: 2 } },
    { phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: 16, frame: 'frost', color: m.color, accent: '#ffffff', spread: 44, speed: 28, gravity: 45, drag: 0.95, size: [10, 18], life: [0.35, 0.7], stretch: 1, additive: true, seed: 803 } },
  ],
}
