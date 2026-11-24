const clamp01 = (value) => Math.min(1, Math.max(0, value))
const COLORS = { fire: '#f06b32', water: '#3f9de0', ice: '#8de5f2', electric: '#f4ca35', grass: '#63bd57', poison: '#ad63c7', ground: '#c99a55', rock: '#9b8d7d', flying: '#8ba9ed', psychic: '#eb6a91', bug: '#9eaf45', ghost: '#7558a8', dragon: '#7555dc', dark: '#62565d', steel: '#9aa9b4', fairy: '#ed9ed1', fighting: '#cf604e', normal: '#b5aa9d' }

/** Interpolate between measured screen-space cell centers for one step beat. */
export function interpolateStep(from, to, progress, reduced = false) {
  if (reduced || progress >= 1) return { x: to.x, y: to.y }
  const t = clamp01(progress)
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
}

/** A fainted unit only desaturates and fades; no positional transform. */
export function faintPresentation(progress) {
  const p = clamp01(progress)
  return { grayscale: 1, opacity: 1 - p, hidden: p >= 1 }
}

/** Pure renderer choice and visual vocabulary, independent of battle outcome. */
export function attackStyleFor({ type, mode }, webgl = true) {
  const travel = ({ lane: 'line', arc: 'arc', area: 'area', melee: 'burst' })[mode] ?? 'burst'
  const shape = travel === 'area' ? 'ring' : travel === 'line' ? 'bolt' : travel === 'arc' ? 'comet' : 'burst'
  return { color: COLORS[type] ?? COLORS.normal, shape, travel, renderer: webgl ? 'webgl' : 'css' }
}

/** Pick only stable presentation fields from a beat; never derives battle outcomes. */
export function effectDescriptor(beat) {
  const { at, dur, kind, uid, target, type, palette, fx } = beat
  return { at, dur, kind, uid, target, type, palette, fx }
}
