/**
 * Moves that manifest directly on/around the target (telekinesis, curses, sky lightning/meteors,
 * ground eruptions, vortex traps, life-drains, canon homing strikes) rather than flying as a
 * narrow straight-line beam down one lane. Sound and pulse flagged moves are also homing.
 */
export const HOMING_MOVES = new Set([
  // Psychic telekinesis / mind / future sight
  'confusion', 'dream-eater', 'expanding-force', 'extrasensory', 'future-sight',
  'lumina-crash', 'luster-purge', 'mystical-power', 'photon-geyser', 'psychic',
  'psycho-boost', 'psyshock', 'psystrike', 'psywave', 'stored-power',
  // Ghost curses / spirit manifestations
  'hex', 'last-respects', 'night-shade', 'ominous-wind', 'poltergeist',
  // Sky lightning / meteors / storms / divine strikes
  'thunder', 'thunderbolt', 'thunder-shock', 'thunder-cage', 'rising-voltage', 'thunderclap',
  'draco-meteor', 'hurricane', 'gust', 'sky-attack', 'oblivion-wing', 'doom-desire',
  'grav-apple', 'judgment', 'spacial-rend', 'roar-of-time', 'icicle-crash', 'sheer-cold', 'freeze-dry',
  // Ground / fire / water / rock eruptions & vortex traps under the target
  'earth-power', 'fissure', 'sand-tomb', 'scorching-sands', 'whirlpool', 'brine',
  'fire-spin', 'magma-storm', 'overheat', 'inferno', 'burn-up', 'raging-fury',
  'frenzy-plant', 'grass-pledge', 'fire-pledge', 'water-pledge', 'drum-beating',
  'leaf-storm', 'leaf-tornado', 'seed-flare', 'ancient-power', 'rock-tomb', 'stone-edge', 'salt-cure',
  'gigaton-hammer', 'malignant-chain', 'venoshock',
  // Fairy / Dark / Bug / Normal direct energy & drains & canon homing
  'moonblast', 'natures-madness', 'fairy-wind', 'ruination', 'night-daze', 'beat-up',
  'attack-order', 'silver-wind', 'absorb', 'mega-drain', 'giga-drain', 'dragon-darts',
  'order-up', 'feint', 'hidden-power', 'secret-power', 'revelation-dance', 'tera-starstorm',
])

/** How a move travels over the grid: area → homing → melee → long → line; status moves are not spatial. */
export function classifySpatial({ id = '', cls, target, acc, flags = [] }) {
  if (cls === 'status') return 'none'
  if (target === 'allAdjacentFoes' || target === 'allAdjacent') return 'area'
  if (target !== 'normal' && target !== 'any' && target !== 'randomNormal' && target !== 'adjacentFoe') return 'none'
  if (acc === true) return 'homing'
  if (flags.includes('sound') || flags.includes('pulse')) return 'homing'
  if (id && HOMING_MOVES.has(id)) return 'homing'
  if (flags.includes('contact')) return 'melee'
  if (target === 'any' || flags.includes('distance')) return 'long'
  return 'line'
}
