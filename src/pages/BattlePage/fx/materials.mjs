import { ARENAS } from '../arena/arenas.mjs'

export const PARTICLE_KINDS = ['flame', 'ember', 'smoke', 'splash', 'droplet', 'bubble', 'leaf', 'petal', 'shard', 'spark', 'dust', 'feather', 'star', 'glint', 'skull', 'rune', 'fist', 'crumb', 'berry']
export const TRAIL_KINDS = ['fire', 'water', 'electric', 'vine', 'frost', 'force', 'poison', 'earth', 'wind', 'rune', 'silk', 'stone', 'shadow', 'dragon', 'dark', 'metal', 'ribbon', 'plain']
export const DECAL_KINDS = ['scorch', 'frost', 'crack', 'puddle', 'web', 'grass', 'rune-floor', 'spark-mark', 'stone-chips', 'shadow-pool']
export const MOTIONS = ['rise', 'surge', 'chain', 'bloom', 'spread', 'impact', 'curl', 'arc', 'swarm', 'fall', 'erupt', 'warp', 'scatter', 'twist', 'slash', 'glimmer', 'whirl', 'burst']

const ROWS = {
  fire: ['#ff6a24', '#ffe766', 'flame', 'fire', 'scorch', 'rise', 1.0],
  water: ['#35b8ff', '#d8f8ff', 'splash', 'water', 'puddle', 'surge', 0.8],
  electric: ['#ffe34d', '#fffde0', 'spark', 'electric', 'spark-mark', 'chain', 1.2],
  grass: ['#53c75c', '#d9ff72', 'leaf', 'vine', 'grass', 'bloom', 0.7],
  ice: ['#88e7ff', '#ffffff', 'shard', 'frost', 'frost', 'spread', 0.8],
  fighting: ['#ff684c', '#fff0d0', 'fist', 'force', 'crack', 'impact', 0.6],
  poison: ['#ae55df', '#ef9aff', 'bubble', 'poison', 'shadow-pool', 'curl', 0.7],
  ground: ['#be8a45', '#ffe09a', 'dust', 'earth', 'crack', 'erupt', 0.5],
  flying: ['#80caff', '#f5fcff', 'feather', 'wind', null, 'arc', 0.5],
  psychic: ['#ed72bc', '#ffe5ff', 'rune', 'rune', 'rune-floor', 'warp', 0.9],
  bug: ['#83b52a', '#ecff76', 'dust', 'silk', 'web', 'swarm', 0.5],
  rock: ['#9f8764', '#e8d8b8', 'shard', 'stone', 'stone-chips', 'fall', 0.4],
  ghost: ['#7854ba', '#d7baff', 'skull', 'shadow', 'shadow-pool', 'warp', 1.0],
  dragon: ['#5f6cff', '#ffd58a', 'star', 'dragon', 'rune-floor', 'twist', 1.1],
  dark: ['#51405e', '#e06a8e', 'smoke', 'dark', 'shadow-pool', 'scatter', 0.7],
  steel: ['#9faec9', '#f4fbff', 'glint', 'metal', 'stone-chips', 'slash', 0.7],
  fairy: ['#ff8cc8', '#fff4ff', 'glint', 'ribbon', 'rune-floor', 'glimmer', 0.8],
  normal: ['#b5aa92', '#fff7dd', 'dust', 'plain', null, 'burst', 0.4],
}

const rgb = (hex) => hex.match(/[\da-f]{2}/gi).map((x) => parseInt(x, 16))
const lum = (hex) => {
  const c = rgb(hex).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const tint = (hex, target, amount) => `#${rgb(hex).map((v, i) => Math.round(v + (target[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`
const BLACK = [0, 0, 0], WHITE = [255, 255, 255]
export const MATERIALS = Object.fromEntries(Object.entries(ROWS).map(([type, row]) => [type, { color: row[0], accent: row[1], particle: row[2], trail: row[3], decal: row[4], motion: row[5], glow: row[6] }]))

/** Lift the material to a contrast-safe light colour for dark arenas. */
export function materialFor(type, arena) {
  const base = MATERIALS[type] ?? MATERIALS.normal
  const background = arena?.tile?.[0] ?? ARENAS.grass.tile[0]
  let color = base.color
  if (contrast(color, background) < 3) {
    const target = lum(background) > 0.45 ? BLACK : WHITE
    let lo = 0, hi = 1
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; const c = tint(base.color, target, mid); if (contrast(c, background) >= 3) hi = mid; else lo = mid }
    color = tint(base.color, target, hi)
  }
  return { ...base, color }
}
