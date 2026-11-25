const finale = (type, h) => {
  const V = (phase, params, o = {}) => ({ phase, layer: o.layer ?? 'over', primitive: 'vfx', at: o.at ?? 0, dur: o.dur ?? 1, params: { seed: h % 90, ...params } })
  switch (type) {
    case 'fire': return [V('cast', { kind: 'flame', wc: 1.4, hc: 1.8, dy: -0.4 }, { dur: 0.9 }), V('impact', { kind: 'flame', wc: 2.6, hc: 2.6, rot: -1.57, dy: -0.5 }, { at: 0.1, dur: 0.8 })]
    case 'water': return [V('impact', { kind: 'tidal', wc: 2.8, hc: 2.4, dy: -0.2 }, { dur: 0.9 })]
    case 'electric': return [V('impact', { kind: 'bolt', wc: 1.8, hc: 4.2, dy: -1.6 }, { at: 0.05, dur: 0.8 }), V('impact', { kind: 'bolt', wc: 1.4, hc: 3.6, dy: -1.3 }, { at: 0.3, dur: 0.6 })]
    case 'grass': return [V('impact', { kind: 'leaf', wc: 2.8 }, { dur: 1 })]
    case 'ice': return [V('impact', { kind: 'frost', wc: 2.8, hc: 3.0, dy: -0.2 }, { dur: 1 })]
    case 'poison': return [V('impact', { kind: 'venom', wc: 2.8 }, { at: 0.05, dur: 0.95 })]
    case 'ground': return [V('impact', { kind: 'fissure', wc: 5.0, hc: 3.2, dy: 0.3 }, { layer: 'under' }), V('impact', { kind: 'rock', wc: 2.8 }, { at: 0.1 })]
    case 'rock': return [V('impact', { kind: 'rock', wc: 2.8 }, { dur: 1 })]
    case 'flying': return [V('impact', { kind: 'gust', wc: 2.6, hc: 1.8 }, { dur: 0.9 })]
    case 'psychic': return [V('impact', { kind: 'psychic', wc: 2.8 }, { dur: 1 })]
    case 'ghost': return [V('impact', { kind: 'shadow', wc: 2.6 }, { dur: 1 })]
    case 'dragon': return [V('impact', { kind: 'dragon', wc: 2.8 }, { dur: 1 })]
    case 'dark': return [V('impact', { kind: 'slash', wc: 2.6 }, { dur: 0.7 }), V('impact', { kind: 'shadow', wc: 2.6 }, { at: 0.2, dur: 0.8 })]
    case 'steel': return [V('impact', { kind: 'slash', wc: 2.6 }, { dur: 0.7 }), V('impact', { kind: 'barrage', wc: 2.8 }, { at: 0.15, dur: 0.6 })]
    case 'fairy': return [V('impact', { kind: 'sparkle', wc: 2.8 }, { dur: 1 })]
    case 'fighting': return [V('impact', { kind: 'barrage', wc: 2.6 }, { at: 0.55, dur: 0.45 }), V('impact', { kind: 'slash', wc: 3.0 }, { at: 0.6, dur: 0.4 })]
    case 'bug': return [V('impact', { kind: 'slash', wc: 3.0 }, { dur: 0.7 }), V('impact', { kind: 'leaf', wc: 2.6, color: '#83b52a' }, { at: 0.2, dur: 0.8 })]
    default: return [V('impact', { kind: 'barrage', wc: 2.8 }, { dur: 0.9 })]
  }
}

/** Promote a generated recipe to tier S: a larger signature finale, a longer wind-up, camera punch and a ground mark. */
export function upgradeToHero(recipe, move) {
  const h = recipe.variant + 17
  return {
    ...recipe,
    tier: 'S',
    timing: { anticipation: 0.24, travel: Math.min(0.4, Math.max(0.22, recipe.timing.travel || 0.3)), impact: 0.44 },
    camera: { zoom: 0.03, shake: move?.power >= 90 ? 1.3 : 1.0 },
    tracks: [...recipe.tracks, ...finale(move?.type ?? 'normal', h)],
  }
}
