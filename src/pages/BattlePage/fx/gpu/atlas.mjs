/** Browser-safe FX atlas contract: frame names, normalized UV lookup and Three.js loader. */
export const TILE = 128
export const COLS = 16

export const REQUIRED_FRAMES = [
  'flame', 'ember', 'smoke', 'splash', 'droplet', 'bubble', 'leaf', 'petal', 'shard', 'spark', 'dust', 'feather', 'star', 'glint', 'skull', 'rune',
  'fire-loop', 'smoke-puff', 'explode', 'water-burst',
  'scorch', 'frost', 'crack', 'puddle', 'web', 'grass', 'rune-floor',
  'stat-atk', 'stat-def', 'stat-spa', 'stat-spd', 'stat-spe', 'stat-acc', 'stat-eva', 'chevron',
  'zzz', 'bolt', 'bubble-p', 'chain', 'spiral',
]
export const EXTRA_FRAMES = ['fist', 'crumb', 'berry', 'spark-mark', 'stone-chips', 'shadow-pool']
export const ALL_FRAMES = [...REQUIRED_FRAMES, ...EXTRA_FRAMES]
export const FLIPBOOK_FRAMES = new Set(['fire-loop', 'smoke-puff', 'explode', 'water-burst'])

/** Normalized UV rect (top-left origin, matching texture.flipY = false); `frame` selects a cell inside a flipbook. */
export function uv(meta, name, frame = 0) {
  const f = meta.frames[name]
  if (!f) throw new RangeError(`unknown FX atlas frame: ${name}`)
  const cols = f.cols ?? 1
  const rows = f.rows ?? 1
  const count = f.count ?? cols * rows
  const idx = ((Math.floor(frame) % count) + count) % count
  const cw = f.w / cols
  const ch = f.h / rows
  const col = f.x + (idx % cols) * cw
  const row = f.y + Math.floor(idx / cols) * ch
  return { u0: col / meta.size.width, v0: row / meta.size.height, u1: (col + cw) / meta.size.width, v1: (row + ch) / meta.size.height }
}

/** Load atlas texture + JSON metadata for Three.js. */
export async function loadAtlas(THREE, url = '/fx/atlas.webp', { metaUrl = url.replace(/\.webp(\?.*)?$/, '.json$1'), fetchMeta = (u) => fetch(u).then((r) => r.json()) } = {}) {
  const [meta, texture] = await Promise.all([
    fetchMeta(metaUrl),
    new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader()
      loader.load(url, resolve, undefined, reject)
    }),
  ])
  texture.flipY = false
  if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace
  return { meta, texture, uv: (name, frame = 0) => uv(meta, name, frame) }
}
