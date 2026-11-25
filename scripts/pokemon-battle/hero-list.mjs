// Prints the tier-S move list (gate heroes + flagship extras) and flags ids missing from the move data.
import { MOVES } from '../../src/pages/BattlePage/data/battle-data.mjs'
import { HERO_IDS } from '../../src/pages/BattlePage/fx/recipes/index.mjs'

const missing = HERO_IDS.filter((id) => !MOVES[id])
console.log(HERO_IDS.join('\n'))
console.error(`${HERO_IDS.length} heroes${missing.length ? `, MISSING: ${missing.join(' ')}` : ''}`)
process.exit(missing.length ? 1 : 0)
