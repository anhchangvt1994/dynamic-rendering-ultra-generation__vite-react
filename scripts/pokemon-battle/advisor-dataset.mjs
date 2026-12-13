#!/usr/bin/env node
/**
 * Battles for the Team Advisor's formula: for one random roster (--team-seed N, see random-team.mjs) and the game's own
 * gym / Elite Four / champion encounters, one line per battle: the readable features of the matchup and whether Auto won
 * (deterministic simulation, shared with the game). Odd team seeds carry held items, even ones do not.
 *
 * Usage: node scripts/pokemon-battle/advisor-dataset.mjs --team-seed 200 [--subset even|odd|all] [--seed 11] --out rows-200.jsonl
 * Run many team seeds in parallel (one process each) and concatenate the files for advisor-fit.mjs.
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'
import { buildEncounter } from '../../src/pages/BattlePage/encounter.mjs'
import { matchupFeatures } from '../../src/pages/BattlePage/advisor/features.mjs'
import { playEncounter } from '../../src/pages/BattlePage/advisor/simulate.mjs'
import { buildRealTeam, randomSpec } from './random-team.mjs'

export const isHeldTeam = (teamSeed) => teamSeed % 2 === 1

/** One row per encounter of `subset` (leaders at even or odd positions of GYMS, or all); `limit` keeps only the first few (tests). */
export function rowsForTeam({ teamSeed, subset = 'even', seed = 11, limit = Infinity }) {
  const spec = randomSpec(teamSeed)
  const held = isHeldTeam(teamSeed)
  const playerTeam = buildRealTeam({ ids: spec.ids, level: spec.level, jitter: spec.jit, heldSeed: held ? teamSeed : null })
  const rows = []
  const gyms = GYMS.filter((g, i) => subset === 'all' || (subset === 'even') === (i % 2 === 0)).slice(0, limit)
  for (const gym of gyms) {
    const input = {
      pick: { kind: 'gym', id: gym.id },
      playerTeam,
      playerLevel: spec.level,
      seed,
      mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
    }
    const enc = buildEncounter({ ...input, playerTeam: structuredClone(playerTeam) })
    if (enc.blocked) continue
    const features = matchupFeatures(enc.sides[0].team, enc.sides[1].team, {})
    const sim = playEncounter(input)
    if (sim.blocked) continue
    rows.push({ teamSeed, held, gymId: gym.id, kind: gym.kind, features, win: sim.winner === 0 ? 1 : 0, turns: sim.turns })
  }
  return rows
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
  const teamSeed = Number(arg('team-seed'))
  if (!Number.isInteger(teamSeed)) throw new Error('--team-seed N is required')
  const rows = rowsForTeam({ teamSeed, subset: arg('subset', 'even'), seed: Number(arg('seed', 11)) })
  writeFileSync(arg('out', `rows-${teamSeed}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
  console.log(`team ${teamSeed}: ${rows.length} rows, ${rows.filter((r) => r.win).length} wins`)
}
