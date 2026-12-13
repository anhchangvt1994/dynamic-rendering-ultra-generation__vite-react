#!/usr/bin/env node
/**
 * Plays the Auto Battle player team against every gym / elite4 / champion / kahuna encounter exactly as the game builds
 * them (buildEncounter + aiLevel), and writes per-battle diagnostics so weak spots of Auto can be read from data.
 * Usage: node gym-gauntlet.mjs [--level 60] [--species 143,65,68] [--shard k/n] [--out file.json] [--kind gym,elite4] [--seed 11] [--subset even|odd]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'
import { generateNpcTeam } from '../../src/pages/BattlePage/engine/npcTeams.mjs'
import { defaultAutoConfig } from '../../src/pages/BattlePage/auto/schema.mjs'
import { SPECIES } from '../../src/pages/BattlePage/data/battle-data.mjs'
import { buildRealTeam, randomSpec } from './random-team.mjs'
import { combatantFromBuild } from '../../src/pages/BattlePage/engine/teamAdapter.mjs'
import { playEncounter } from '../../src/pages/BattlePage/advisor/simulate.mjs'
import { AUTO_WEIGHTS } from '../../src/pages/BattlePage/engine/autoWeights.mjs'

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def }
// --team-seed N: a reproducible random roster (see random-team.mjs), so Auto can be trained and judged on many different teams
// --held (with --team-seed): every member carries a held item (random-team.mjs heldFor)
const HELD = process.argv.includes('--held')
const TEAM_SEED = arg('team-seed') === undefined ? null : Number(arg('team-seed'))
const RANDOM = TEAM_SEED === null ? null : randomSpec(TEAM_SEED)
const LEVEL = RANDOM ? RANDOM.level : Number(arg('level', 60))
const SPECIES_IDS = RANDOM ? RANDOM.ids : arg('species', arg('profile', 'base') === 'real' ? '143,65,68,94,6,130' : '143,65,68').split(',').map(Number)
const PROFILE = RANDOM ? 'real' : arg('profile', 'base')
const [SHARD, SHARDS] = arg('shard', '0/1').split('/').map(Number)
const KINDS = new Set(arg('kind', 'gym,kahuna,elite4,champion').split(','))
const POLICY = arg('policy', 'auto')
const WEIGHTS = arg('weights') ? { ...AUTO_WEIGHTS, ...JSON.parse(readFileSync(arg('weights'), 'utf8')) } : AUTO_WEIGHTS
const SUBSET = arg('subset', 'all')
// battle + opponent seed (the game gets a fresh one per ticket); production runs Auto with maxJoints 10 / maxReplies 3
const SEED = Number(arg('seed', 11))
const AUTO_LIMITS = { maxJoints: Number(arg('max-joints', 10)), maxReplies: Number(arg('max-replies', 3)) }
// --det: the opponent search stops only by its evaluation count, never by wall-clock budget, so a result does not depend on machine load
const DETERMINISTIC = process.argv.includes('--det')
// --search-x N: with --policy search, the player's search gets N times the opponent's evaluation budget (headroom probe)
const SEARCH_X = Number(arg('search-x', 1))
const OUT = arg('out', `/tmp/gauntlet-${SHARD}.json`)

// 'real' = what a trained player carries: IV 31, EV 252 on the main attack + speed (6 stats × 252/4 rule), level just above the gym floor
const realTeam = () => buildRealTeam({ ids: SPECIES_IDS, level: LEVEL, jitter: RANDOM?.jit ?? null, heldSeed: RANDOM && HELD ? TEAM_SEED : null })
const TEAM_FILE = arg('team')
const fileTeam = () => JSON.parse(readFileSync(TEAM_FILE, 'utf8')).map((m, i) => combatantFromBuild(m.build, m.species, { uid: `p${i + 1}`, side: 0 }))
const playerTeam = TEAM_FILE ? fileTeam() : PROFILE === 'real' ? realTeam() : generateNpcTeam({ seed: 7, species: SPECIES_IDS, playerLevel: LEVEL, count: SPECIES_IDS.length, side: 0, prefix: 'p', item: false })
const cfg = defaultAutoConfig()
const targets = GYMS.filter((g, i) => KINDS.has(g.kind) && (SUBSET === 'all' || (SUBSET === 'even') === (i % 2 === 0)) && Math.floor(i / 2) % SHARDS === SHARD)

/** One gym encounter: the shared simulator plays it; this adds the gym's identity to the record. */
function playOne(gym) {
  const r = playEncounter({
    pick: { kind: 'gym', id: gym.id },
    playerTeam,
    playerLevel: LEVEL,
    seed: SEED,
    mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
    weights: WEIGHTS,
    limits: AUTO_LIMITS,
    deterministic: DETERMINISTIC,
    policy: POLICY,
    searchX: SEARCH_X,
    cfg,
  })
  if (r.blocked) return { id: gym.id, kind: gym.kind, blocked: r.blocked }
  return { id: gym.id, kind: gym.kind, leader: gym.leader, type: gym.type, mode: r.mode, foes: r.foes, winner: r.winner, edge: r.edge, ...r.stat }
}

const results = []
for (const gym of targets) {
  const t0 = Date.now()
  try { results.push(playOne(gym)) } catch (e) { results.push({ id: gym.id, kind: gym.kind, error: String(e?.message ?? e) }) }
  const r = results[results.length - 1]
  if (!process.argv.includes('--quiet')) console.log(`[${SHARD}] ${gym.id} ${r.winner ?? r.error ?? r.blocked} turns=${r.turns} ${(Date.now() - t0) / 1000}s`)
}
writeFileSync(OUT, JSON.stringify({ level: LEVEL, species: SPECIES_IDS, profile: PROFILE, teamSeed: TEAM_SEED, held: HELD, results }, null, 1))
