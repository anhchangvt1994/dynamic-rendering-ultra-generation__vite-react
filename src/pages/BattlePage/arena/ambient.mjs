const P = (frame, color, o = {}) => ({
  layer: o.layer ?? 'over', primitive: 'particles', t0: 0, t1: Infinity, clock: 'wall',
  params: { ambient: true, count: o.count ?? 8, frame, color, accent: '#ffffff', spread: o.spread ?? 260, speed: o.speed ?? 14, gravity: o.gravity ?? 0, drag: 0.99, size: o.size ?? [8, 14], life: [1.6, 3.2], stretch: 1, additive: Boolean(o.additive), alpha: o.alpha ?? 0.35, seed: o.seed ?? 7, area: true },
})

const BY_ARENA = {
  grass: () => [P('leaf', '#7bd35a', { gravity: 12, speed: 18, alpha: 0.4, seed: 3 })],
  water: () => [P('bubble', '#bfeaff', { gravity: -14, speed: 10, alpha: 0.3, seed: 5 })],
  desert: () => [P('dust', '#e8c47a', { gravity: 4, speed: 26, alpha: 0.28, seed: 9 })],
  snow: () => [P('frost', '#ffffff', { gravity: 22, speed: 12, alpha: 0.45, seed: 11 })],
  volcano: () => [P('ember', '#ff9a3c', { gravity: -22, speed: 16, alpha: 0.4, additive: true, seed: 13 })],
  cave: () => [P('glint', '#c7f58a', { gravity: -4, speed: 8, alpha: 0.4, additive: true, size: [6, 10], seed: 15 })],
  city: () => [P('dust', '#dfe6ff', { gravity: -6, speed: 8, alpha: 0.2, seed: 17 })],
}

/** Low-intensity backdrop jobs of an arena (always weaker than a real weather); [] when the arena has none. */
export function ambientFor(arena) {
  const key = Object.keys(BY_ARENA).find((k) => arena?.surface && ({ grass: 'grass', water: 'water', sand: 'desert', snow: 'snow', lava: 'volcano', rock: 'cave', stone: 'city' })[arena.surface] === k)
  return key ? BY_ARENA[key]() : []
}

const TINT = { electric: '#ffd24a', grassy: '#5fe39a', misty: '#ff9ad8', psychic: '#c79bff' }
/** The colour a terrain gives the edge of every cell. */
export const terrainTint = (terrain) => TINT[terrain] ?? null
