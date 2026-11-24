import { metaOf } from './data/species-meta.mjs'
import { encounterScoreOf } from './data/encounter-score.mjs'

// Relative spawn weight of each rarity tier.
export const WEIGHTS = {
  common: 100,
  uncommon: 50,
  rare: 20,
  veryRare: 6,
  pseudo: 2,
  legendary: 0.4,
  mythical: 0.15,
}
export const TIERS = Object.keys(WEIGHTS)

// Final forms of the pseudo-legendary lines (600 BST, three stages).
export const PSEUDO = [149, 248, 373, 376, 445, 635, 706, 784, 887, 998]

/** The rarity tier of a species; unknown ids count as common. */
export function tierOf(id) {
  const meta = metaOf(id)
  if (!meta) return 'common'
  if (meta.flag === 2) return 'mythical'
  if (meta.flag === 1) return 'legendary'
  if (PSEUDO.includes(Number(id))) return 'pseudo'
  // how widely and how often PokéAPI lists the species in the wild (not its capture rate)
  const seen = encounterScoreOf(id)
  if (seen >= 1500) return 'common'
  if (seen >= 600) return 'uncommon'
  if (seen >= 200) return 'rare'
  return 'veryRare'
}
