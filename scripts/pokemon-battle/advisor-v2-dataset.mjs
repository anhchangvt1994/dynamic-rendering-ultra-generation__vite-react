#!/usr/bin/env node
/**
 * Data for the win-probability v2 comparison (docs/superpowers/specs/2026-12-16-win-probability-v2-design.md).
 * One line per (random team, encounter): its readable features and the win flag of EACH seed, so a candidate can be fitted on
 * win rates and scored on outcomes it never saw.
 *
 *   node scripts/pokemon-battle/advisor-v2-dataset.mjs --teams 920000..920063 --subset all --seeds 3 --out-dir DIR [--workers 12] (hard maximum 14; do not run simultaneous pools)
 * Resumable: a team whose file already exists is skipped; each file is written once, whole, when the team is finished.
 */
import { workerCount, nativeThreadEnv } from './simulation-resources.mjs'
// Set before spawning any worker. This engine is pure JS; native limits prevent nested pools if a library is added.
Object.assign(process.env, nativeThreadEnv(process.env))

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'
import { buildEncounter } from '../../src/pages/BattlePage/encounter.mjs'
import { matchupFeatures } from '../../src/pages/BattlePage/advisor/features.mjs'
import { playEncounter } from '../../src/pages/BattlePage/advisor/simulate.mjs'
import { buildRealTeam, randomSpec } from './random-team.mjs'

export const battleSeed = (k) => k * 7919 + 11

/**
 * A well spread 32-bit seed per (team, opponent, index). battleSeed(k) is an arithmetic list, and consecutive small seeds give
 * correlated early random draws: the win rate of seed index 1, 2, 3 was 42%, 35%, 32% on the same pairs. Production seeds are
 * not such a list, so schema-3 data uses these instead.
 */
export function mixedSeed(teamSeed, gymId, k) {
  let h = 0x811c9dc5
  for (const ch of `${teamSeed}|${gymId}|${k}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193)
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

export function selectGyms(subset) {
  if (!['even', 'odd', 'all'].includes(subset)) throw new Error(`unknown subset: ${subset}`)
  return GYMS.filter((_, i) => subset === 'all' || (subset === 'even') === (i % 2 === 0))
}

/** Odd team seeds carry held items (as in advisor-dataset.mjs); even ones do not. */
export const isHeldTeam = (teamSeed) => teamSeed % 2 === 1

export function pairRow({ teamSeed, gym, seeds, mixed = false }) {
  const spec = randomSpec(teamSeed)
  const held = isHeldTeam(teamSeed)
  const playerTeam = buildRealTeam({ ids: spec.ids, level: spec.level, jitter: spec.jit, heldSeed: held ? teamSeed : null })
  const input = (seed) => ({
    pick: { kind: 'gym', id: gym.id },
    playerTeam: structuredClone(playerTeam),
    playerLevel: spec.level,
    seed,
    mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
  })
  const seedOf = (k) => (mixed ? mixedSeed(teamSeed, gym.id, k) : battleSeed(k))
  const featuresOf = (seed) => {
    const enc = buildEncounter(input(seed))
    return enc.blocked ? null : matchupFeatures(enc.sides[0].team, enc.sides[1].team, {})
  }
  const features = featuresOf(seedOf(1))
  if (!features) return null
  const wins = []
  const turns = []
  const featuresBySeed = []
  for (let k = 1; k <= seeds; k++) {
    const sim = playEncounter(input(seedOf(k)))
    if (sim.blocked) return null
    wins.push(sim.winner === 0 ? 1 : 0)
    turns.push(sim.turns)
    if (mixed) featuresBySeed.push(k === 1 ? features : featuresOf(seedOf(k)))
  }
  const row = { teamSeed, held, level: spec.level, size: spec.ids.length, gymId: gym.id, kind: gym.kind, features, wins, turns }
  return mixed ? { ...row, schema: 3, featuresBySeed } : row
}

function parseTeams(text) {
  const [a, b] = String(text).split('..').map(Number)
  if (!Number.isInteger(a) || !Number.isInteger(b ?? a) || (b ?? a) < a) throw new Error('--teams needs A..B')
  return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d }
  const outDir = resolve(arg('out-dir'))
  const subset = arg('subset', 'all')
  const seeds = Number(arg('seeds', 3))
  const mixed = process.argv.includes('--mixed-seeds')
  if (!arg('out-dir')) throw new Error('--out-dir is required')
  mkdirSync(outDir, { recursive: true })
  const one = arg('one-team')
  if (one) {
    const teamSeed = Number(one)
    const rows = []
    for (const gym of selectGyms(subset)) {
      const row = pairRow({ teamSeed, gym, seeds, mixed })
      if (row) rows.push(row)
    }
    const file = join(outDir, `team-${teamSeed}.jsonl`)
    writeFileSync(`${file}.tmp`, rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
    renameSync(`${file}.tmp`, file)
    console.log(`team ${teamSeed}: ${rows.length} pairs`)
  } else {
    const todo = parseTeams(arg('teams')).filter((t) => !existsSync(join(outDir, `team-${t}.jsonl`)))
    const workers = workerCount(arg('workers'))
    console.log(`${todo.length} teams to do with ${workers} workers`)
    let active = 0, failed = 0
    await new Promise((done) => {
      const next = () => {
        if (!todo.length && !active) return done()
        while (active < workers && todo.length) {
          const team = todo.shift()
          active++
          const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--one-team', String(team), '--subset', subset, '--seeds', String(seeds), '--out-dir', outDir, ...(mixed ? ['--mixed-seeds'] : [])], { stdio: ['ignore', 'inherit', 'inherit'] })
          child.on('exit', (code) => { active--; if (code) { failed++; console.error(`team ${team} failed (${code})`) } next() })
        }
      }
      next()
    })
    console.log(failed ? `${failed} team(s) failed; run again to resume` : 'all teams done')
    process.exitCode = failed ? 1 : 0
  }
}
