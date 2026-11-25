import { MATERIALS } from '../materials.mjs'
import { moveHash } from './schema.mjs'

export const ARCHETYPES = [
  'projectile', 'beam', 'lightning', 'barrage', 'lob', 'homing',
  'rush', 'slash', 'bite', 'punch', 'slam',
  'burst', 'quake', 'sweep', 'rain', 'storm',
  'drain', 'swap',
  'power-up', 'dance', 'shield', 'heal', 'terrain', 'weather',
]

const FLIP_FOR = { fire: 'fire-loop', water: 'water-burst', poison: 'smoke-puff', ghost: 'smoke-puff', dark: 'smoke-puff' }
const SHARD_FOR = { ice: 'ice', rock: 'rock', ground: 'rock', steel: 'metal', fairy: 'glass' }

const V = (phase, params, o = {}) => ({ phase, layer: o.layer ?? 'over', primitive: 'vfx', at: o.at ?? 0, dur: o.dur ?? 1, params })
const LINE = { line: true, hc: 1.6, padc: 0.5 }
/** Signature set-pieces per element: how the move travels and how it lands. Ground-truth look is body.mjs/vfx.mjs shaders. */
const TYPE_PIECES = {
  fire: { travel: (h) => V('travel', { kind: 'flame', line: true, hc: 1.9, padc: 1.4, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'inferno', wc: 2.4, hc: 2.3, dy: -0.15, seed: h % 90 }, { dur: 0.95 })] },
  water: { travel: (h) => V('travel', { kind: 'tidal', line: true, hc: 2.3, padc: 1.6, seed: h % 90 }), impact: (h, m) => [V('impact', { kind: 'barrage', wc: 2.6, color: m.accent, seed: h % 90 }, { dur: 0.85 })] },
  electric: { travel: (h, m) => ({ phase: 'travel', layer: 'over', primitive: 'bolt', at: 0, dur: 1, params: { branches: 3 + (h % 3), color: m.color, flicker: 1, width: 16, seed: h & 0xffff } }), impact: (h) => [V('impact', { kind: 'bolt', wc: 1.5, hc: 3.6, dy: -1.35, seed: h % 90 }, { dur: 0.85 }), V('impact', { kind: 'barrage', wc: 2.2, seed: h % 90 }, { at: 0.12, dur: 0.7 })] },
  grass: { travel: (h) => V('travel', { kind: 'leaf', line: true, hc: 1.8, padc: 0.3, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'leaf', wc: 2.8, seed: h % 90 })] },
  ice: { travel: (h, m) => V('travel', { kind: 'gust', color: m.color, ...LINE, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'frost', wc: 2.5, seed: h % 90 })] },
  poison: { travel: (h) => V('travel', { kind: 'venom', travel: true, wc: 1.9, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'venom', wc: 2.6, seed: h % 90 })] },
  ground: { travel: null, impact: (h) => [V('impact', { kind: 'fissure', wc: 4.4, hc: 2.9, dy: 0.3, seed: h % 90 }, { layer: 'under' }), V('impact', { kind: 'rock', wc: 2.6, seed: h % 90 }, { at: 0.1 })] },
  rock: { travel: (h) => V('travel', { kind: 'rock', travel: true, wc: 1.9, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'rock', wc: 2.8, seed: h % 90 }), V('impact', { kind: 'barrage', wc: 2.0, seed: h % 90 }, { at: 0.05, dur: 0.6 })] },
  flying: { travel: (h) => V('travel', { kind: 'gust', ...LINE, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'barrage', wc: 2.0, color: '#f5fcff', seed: h % 90 }, { dur: 0.7 })] },
  psychic: { travel: (h) => V('travel', { kind: 'psychic', travel: true, wc: 1.7, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'psychic', wc: 2.8, seed: h % 90 })] },
  bug: { travel: (h) => V('travel', { kind: 'gust', color: '#9fcf3a', line: true, hc: 1.3, padc: 0.4, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'barrage', wc: 2.2, seed: h % 90 }, { dur: 0.8 }), V('impact', { kind: 'leaf', wc: 2.2, color: '#83b52a', seed: h % 90 }, { at: 0.1, dur: 0.8 })] },
  ghost: { travel: (h) => V('travel', { kind: 'shadow', travel: true, wc: 1.9, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'shadow', wc: 2.6, seed: h % 90 }, { dur: 0.95 })] },
  dragon: { travel: (h) => V('travel', { kind: 'dragon', travel: true, wc: 1.4, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'dragon', wc: 2.8, seed: h % 90 })] },
  dark: { travel: (h) => V('travel', { kind: 'shadow', travel: true, wc: 1.7, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'slash', wc: 2.7, seed: h % 90 }), V('impact', { kind: 'shadow', wc: 1.9, seed: h % 90 }, { at: 0.15, dur: 0.8 })] },
  steel: { travel: (h, m) => V('travel', { kind: 'gust', color: m.accent, ...LINE, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'slash', wc: 2.9, seed: h % 90 }), V('impact', { kind: 'barrage', wc: 2.0, seed: h % 90 }, { at: 0.1, dur: 0.6 })] },
  fairy: { travel: (h) => V('travel', { kind: 'sparkle', travel: true, wc: 1.6, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'sparkle', wc: 2.8, seed: h % 90 })] },
  fighting: { travel: null, impact: (h) => [V('impact', { kind: 'barrage', wc: 1.8, dy: -0.2, seed: h % 90 }, { dur: 0.45 }), V('impact', { kind: 'barrage', wc: 2.0, dy: 0.15, seed: (h + 7) % 90 }, { at: 0.25, dur: 0.45 }), V('impact', { kind: 'slash', wc: 2.6, seed: h % 90 }, { at: 0.45, dur: 0.55 })] },
  normal: { travel: (h) => V('travel', { kind: 'gust', ...LINE, hc: 1.3, seed: h % 90 }), impact: (h) => [V('impact', { kind: 'barrage', wc: 2.3, seed: h % 90 })] },
}
const MELEE = new Set(['rush', 'slash', 'bite', 'punch', 'slam'])
const AREA = new Set(['quake', 'sweep', 'storm', 'burst', 'rain'])
const STATUS_ARCH = new Set(['power-up', 'dance', 'shield', 'heal', 'terrain', 'weather'])

/** Swap the weak flipbook/ribbon pieces of a generated recipe for the element's signature set-pieces. */
function withPieces(tracks, name, type, mat, h, damaging) {
  const piece = TYPE_PIECES[type] ?? TYPE_PIECES.normal
  const keepRibbon = name === 'drain' || name === 'swap'
  let out = tracks.filter((t) => !(t.phase === 'impact' && t.primitive === 'flipbook') && !(t.phase === 'travel' && t.primitive === 'ribbon' && !keepRibbon))
  if (STATUS_ARCH.has(name)) {
    const kind = name === 'heal' ? 'sparkle' : name === 'weather' || name === 'terrain' ? null : 'status'
    if (kind) out.push(V('impact', { kind, wc: 2.2, color: name === 'heal' ? '#34d399' : mat.color, seed: h % 90 }, { dur: 1 }))
    return out
  }
  if (name === 'swap') {
    if (damaging) out.push(...piece.impact(h, mat))
    return out
  }
  const hasTravel = out.some((t) => t.phase === 'travel')
  if (!MELEE.has(name) && piece.travel && name !== 'beam' && name !== 'lightning' && name !== 'quake' && name !== 'burst') out.push(piece.travel(h, mat))
  else if (name === 'beam' && !hasTravel && piece.travel) out.push(piece.travel(h, mat))
  const scale = AREA.has(name) ? 1.35 : 1
  let impacts = piece.impact(h, mat)
  if (name === 'slash' || name === 'bite') impacts = [V('impact', { kind: 'slash', wc: 2.6, seed: h % 90 }), ...impacts.slice(0, 1)]
  if (name === 'punch' || name === 'slam' || name === 'rush') impacts = [V('impact', { kind: 'barrage', wc: 2.0, seed: h % 90 }, { dur: 0.6 }), ...impacts]
  for (const im of impacts) {
    if (scale !== 1) im.params = { ...im.params, wc: (im.params.wc ?? 2) * scale, hc: im.params.hc ? im.params.hc * scale : undefined }
    out.push(im)
  }
  return out
}

/** Build a complete phase-tracked recipe from one of the 24 archetypes and a type material. */
export function archetypeRecipe(name, material, move, salt = 0) {
  const mat = material ?? MATERIALS[move?.type] ?? MATERIALS.normal
  const id = move?.id ?? name
  const h = moveHash(id, salt)
  const type = move?.type ?? 'normal'
  const flip = FLIP_FOR[type] ?? 'explode'
  const shardKind = SHARD_FOR[type] ?? 'glass'
  const countBase = 18 + (h % 21)
  const spin = Number((1.2 + ((h >>> 5) % 24) * 0.12).toFixed(2))
  const width = 14 + ((h >>> 10) % 18)
  const radius = 34 + ((h >>> 15) % 26)
  const tracks = []
  let tileFx = null

  // Cast anticipation (magic circle + gathering particles)
  tracks.push({ phase: 'cast', layer: 'under', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'rune-floor', radius, spin, color: mat.color, rings: 1 + (h % 2), flat: true } })
  tracks.push({ phase: 'cast', layer: 'over', primitive: 'particles', at: 0.1, dur: 0.9, params: { count: Math.round(countBase * 0.6), frame: mat.particle, color: mat.color, accent: mat.accent, spread: 26, speed: 48, gravity: 0, drag: 0.9, size: [8, 16], life: [0.15, 0.3], stretch: 1.2, additive: mat.glow >= 0.7, seed: h & 0xffff } })

  // Travel + Impact by archetype
  switch (name) {
    case 'beam':
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'beam', at: 0, dur: 1, params: { core: mat.accent, shell: mat.color, color: mat.color, noise: 1 + (h % 3) * 0.3, width: width + 30 } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'flipbook', at: 0, dur: 0.85, params: { frame: flip, size: 78 + (h % 24), fps: 24, color: mat.color } })
      break
    case 'lightning':
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'bolt', at: 0, dur: 1, params: { branches: 2 + (h % 3), color: mat.color, flicker: 1, width: 12 + (h % 6), seed: h & 0xffff } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.8, params: { count: countBase + 10, frame: 'spark', color: mat.color, accent: mat.accent, spread: 34, speed: 140, gravity: 40, drag: 0.88, size: [10, 22], life: [0.15, 0.4], stretch: 2.2, additive: true, seed: (h >>> 3) & 0xffff } })
      break
    case 'barrage':
    case 'rain':
      if (name === 'rain') tileFx = 'telegraph'
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: countBase + 16, frame: mat.particle, color: mat.color, accent: mat.accent, spread: 48, speed: 150, gravity: 180, drag: 0.96, size: [12, 22], life: [0.22, 0.45], stretch: 1.8, additive: mat.glow >= 0.7, seed: h & 0xffff } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'shards', at: 0, dur: 0.9, params: { kind: shardKind, count: 10 + (h % 10), burst: 110, gravity: 220, color: mat.color, seed: h & 0xffff } })
      break
    case 'lob':
    case 'homing':
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: name === 'lob' ? 'arc' : 'spiral', width, frame: mat.particle, color: mat.color, scroll: 2 } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'flipbook', at: 0, dur: 0.9, params: { frame: flip, size: 84 + (h % 20), fps: 24, color: mat.color } })
      break
    case 'rush':
    case 'slash':
    case 'bite':
    case 'punch':
    case 'slam':
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 0.9, params: { path: name === 'slash' ? 'arc' : 'line', width: width * 0.9, frame: mat.particle, color: mat.color, scroll: 3 } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: name === 'slash' || name === 'bite' ? 'shards' : 'flipbook', at: 0, dur: 0.85, params: name === 'slash' || name === 'bite' ? { kind: shardKind, count: 12 + (h % 8), burst: 130, gravity: 140, color: mat.color, seed: h & 0xffff } : { frame: flip, size: 86 + (h % 22), fps: 26, color: mat.color } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'particles', at: 0.05, dur: 0.8, params: { count: countBase + 6, frame: mat.particle, color: mat.color, accent: mat.accent, spread: 24, speed: 150, gravity: 90, drag: 0.88, size: [10, 20], life: [0.18, 0.4], stretch: 1.9, additive: mat.glow >= 0.65, seed: (h >>> 2) & 0xffff } })
      break
    case 'quake':
    case 'sweep':
    case 'storm':
    case 'burst':
      if (move?.spatial === 'area' || name === 'quake' || name === 'sweep' || name === 'storm') tileFx = 'telegraph'
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: name === 'storm' ? 'spiral' : 'wave', width: width + 10, frame: mat.particle, color: mat.color, scroll: 2.5 } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: name === 'quake' ? 'shards' : 'flipbook', at: 0, dur: 0.95, params: name === 'quake' ? { kind: 'rock', count: 18 + (h % 10), burst: 140, gravity: 260, color: mat.color, seed: h & 0xffff } : { frame: flip, size: 96 + (h % 24), fps: 22, color: mat.color } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.9, params: { count: countBase + 14, frame: mat.particle, color: mat.color, accent: mat.accent, spread: 56, speed: 120, gravity: 60, drag: 0.9, size: [12, 24], life: [0.25, 0.55], stretch: 1.4, additive: mat.glow >= 0.7, seed: (h >>> 4) & 0xffff } })
      break
    case 'drain':
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: 'spiral', width: width * 0.8, frame: 'glint', color: mat.color, scroll: -2.5, reverse: true } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.9, params: { count: countBase, frame: 'glint', color: '#4ade80', accent: mat.accent, spread: 24, speed: 70, gravity: -60, drag: 0.92, size: [9, 18], life: [0.25, 0.5], stretch: 1.2, additive: true, seed: h & 0xffff } })
      break
    case 'swap':
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'glyph', at: 0, dur: 1, params: { frame: 'rune', radius: radius * 0.8, spin: spin * 1.5, color: mat.color, rings: 2 } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'ribbon', at: 0, dur: 0.9, params: { path: 'arc', width: 16, frame: 'glint', color: mat.accent, scroll: 3 } })
      break
    case 'power-up':
    case 'dance':
    case 'shield':
    case 'heal':
    case 'terrain':
    case 'weather':
      tracks.push({ phase: 'impact', layer: name === 'terrain' ? 'under' : 'over', primitive: 'glyph', at: 0, dur: 1, params: { frame: name === 'heal' ? 'glint' : 'rune-floor', radius: radius + 12, spin: spin * (name === 'dance' ? 2 : 1), color: name === 'heal' ? '#4ade80' : mat.color, rings: name === 'shield' ? 3 : 2, flat: name === 'terrain' } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.95, params: { count: countBase, frame: name === 'heal' ? 'glint' : mat.particle, color: name === 'heal' ? '#4ade80' : mat.color, accent: mat.accent, spread: 40, speed: 75, gravity: -70, drag: 0.93, size: [10, 20], life: [0.25, 0.6], stretch: 1.1, additive: true, seed: h & 0xffff } })
      break
    default: // projectile
      tracks.push({ phase: 'travel', layer: 'over', primitive: 'ribbon', at: 0, dur: 1, params: { path: 'line', width, frame: mat.particle, color: mat.color, scroll: 2 } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'flipbook', at: 0, dur: 0.85, params: { frame: flip, size: 78 + (h % 20), fps: 24, color: mat.color } })
      tracks.push({ phase: 'impact', layer: 'over', primitive: 'particles', at: 0, dur: 0.85, params: { count: countBase, frame: mat.particle, color: mat.color, accent: mat.accent, spread: 30, speed: 120, gravity: 50, drag: 0.9, size: [10, 20], life: [0.2, 0.45], stretch: 1.6, additive: mat.glow >= 0.7, seed: h & 0xffff } })
      break
  }

  // Aftermath embers/smoke
  tracks.push({ phase: 'after', layer: 'over', primitive: 'particles', at: 0, dur: 1, params: { count: Math.max(6, Math.round(countBase * 0.4)), frame: mat.particle, color: mat.color, accent: mat.accent, spread: 34, speed: 34, gravity: -20, drag: 0.94, size: [6, 14], life: [0.3, 0.65], stretch: 1, additive: false, seed: (h ^ 0x55aa) & 0xffff } })

  const finalTracks = withPieces(tracks, name, type, mat, h, move?.cls !== 'status')
  return {
    id,
    tier: move?.cls === 'status' ? 'B' : 'A',
    archetype: name,
    material: mat,
    variant: h % 997,
    timing: { anticipation: 0.18, travel: move?.cls === 'status' ? 0 : 0.3, impact: 0.35 },
    tracks: finalTracks,
    camera: { shake: move?.power >= 90 ? 1 : 0.6 },
    decal: mat.decal,
    tileFx,
  }
}
