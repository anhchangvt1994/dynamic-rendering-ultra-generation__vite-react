/** How a move travels over the grid (research §11): area → homing → melee → long → line; status moves are not spatial. */
export function classifySpatial({ cls, target, acc, flags = [] }) {
  if (cls === 'status') return 'none'
  if (target === 'allAdjacentFoes' || target === 'allAdjacent') return 'area'
  if (target !== 'normal' && target !== 'any' && target !== 'randomNormal' && target !== 'adjacentFoe') return 'none'
  if (acc === true) return 'homing'
  if (flags.includes('contact')) return 'melee'
  if (target === 'any' || flags.includes('distance')) return 'long'
  return 'line'
}
