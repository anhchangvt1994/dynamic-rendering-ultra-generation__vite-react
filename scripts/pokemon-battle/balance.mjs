// Win rates of fixed grid strategies against the one-ply AI on mirrored teams.
// Run: node scripts/pokemon-battle/balance.mjs [pairs]
import { battle, play, speciesPool, team } from '../../src/pages/BattlePage/ai/aikit.mjs'
import { commandsForSide, finalCell } from '../../src/pages/BattlePage/ai/policy.mjs'
import { legalCommands } from '../../src/pages/BattlePage/engine/turn.mjs'
import { activeOf } from '../../src/pages/BattlePage/engine/state.mjs'

const PAIRS = Number(process.argv[2] ?? 300)
const POOL = speciesPool({ types: [], level: 40 })
const PREFER = { stay: ['stay'], retreat: ['down', 'stay'], advance: ['up', 'stay'], dodge: ['left', 'right', 'stay'] }

const strategy = (name) => (state, side) => {
  const base = commandsForSide(state, side)
  const taken = new Set()
  return activeOf(state, side).map((c, i) => {
    const legal = legalCommands(state, c.uid).moves
    let dir = PREFER[name].find((d) => legal.includes(d) && !taken.has(finalCell(c, d))) ?? 'stay'
    const afford = legalCommands(state, c.uid).stepUses
    // a step only works if the chosen move is still affordable afterwards
    if (dir !== 'stay' && base[i].use && !afford.some((u) => u.move === base[i].use.move && u.target === base[i].use.target)) dir = 'stay'
    taken.add(finalCell(c, dir))
    return { ...base[i], move: dir }
  })
}

console.log(`strategy vs one-ply AI, ${PAIRS} mirrored pairs (${PAIRS * 2} games each, draws excluded)`)
for (const name of Object.keys(PREFER)) {
  let wins = 0
  let decisive = 0
  for (let g = 1; g <= PAIRS; g++) {
    const species = [POOL[(g * 7) % POOL.length], POOL[(g * 13 + 5) % POOL.length], POOL[(g * 19 + 2) % POOL.length]]
    for (const mine of [0, 1]) {
      const s = battle({ a: team(species, 40, 0, g), b: team(species, 40, 1, g), seed: g * 2 + mine })
      const pol = [commandsForSide, commandsForSide]
      pol[mine] = strategy(name)
      const w = play(s, pol)
      if (w !== 'draw') {
        decisive++
        if (w === mine) wins++
      }
    }
  }
  console.log(`${name.padEnd(8)} ${(100 * wins / decisive).toFixed(1)}%  (${wins}/${decisive})`)
}
