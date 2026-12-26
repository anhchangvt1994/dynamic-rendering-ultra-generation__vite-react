import { GYMS } from '../../MapPage/data/gyms.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { playSessionEncounter } from './sessionSimulate.mjs'

/**
 * Pre-battle "Auto wins within 150 turns" simulation for a Gym. The original 32-draw estimator was evaluated in
 * docs/superpowers/specs/2026-12-21-win-probability-final-protocol.md; broader real teams and search are exploratory:
 * the mean of 32 whole-battle simulations with the default Auto config, fresh opponent roster and battle seed per draw,
 * draws and timeouts counted as non-wins. The evaluated teams were synthetic: 4-6 members at level 27-46, no held items,
 * IV 31, full attack and speed EVs, level-up moves. Evidence labels disclose departures; they no longer block valid teams.
 */
export const WIN_CHANCE = Object.freeze({ draws: 32, maxTurns: 150, deadlineMs: 30000 })
const EVALUATED = { minSize: 4, maxSize: 6, minLevel: 27, maxLevel: 46 }
const OUTCOMES = [0, 1, 'draw', 'timeout']

// FNV-1a: a stable per (team, gym, draw, domain) seed without node:crypto, so the same question gets the same answer.
function seedOf(parts) {
  let h = 0x811c9dc5
  for (const ch of JSON.stringify(parts)) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

/** Research population label only; never a battle admission rule. */
export function winChanceEvidence(team) {
  if (!Array.isArray(team) || !team.length) return 'empty'
  if (team.some((c) => c?.item)) return 'held-item'
  if (team.length < EVALUATED.minSize || team.length > EVALUATED.maxSize) return 'team-size'
  if (team.some((c) => !(c.level >= EVALUATED.minLevel && c.level <= EVALUATED.maxLevel))) return 'level'
  return null
}

export function winChanceEligibility(team) {
  if (!Array.isArray(team) || !team.length) return 'empty'
  if (team.length > 6) return 'team-size'
  if (team.some((c) => !Number.isInteger(c?.level) || c.level < 1 || c.level > 100)) return 'level'
  return null
}

/** The Auto config of a real battle with this team's saved roles; null when none is saved (the engine then suggests them). */
function configFor(team, roles) {
  const rolesByPokemon = Object.fromEntries(team.filter((c) => roles?.[c.uid]?.primary).map((c) => [c.uid, roles[c.uid]]))
  return Object.keys(rolesByPokemon).length ? { ...defaultAutoConfig(), enabled: true, rolesByPokemon } : null
}

/** `roles`: the account's saved `rolesByPokemon`. They change how the team opens and plays, never which draws are used. */
export function winChanceJobs({ gymId, team, draws = WIN_CHANCE.draws, domain = 'win-chance-v1', comparison = false, roles = null }) {
  const gym = GYMS.find((g) => g.id === gymId)
  if (!gym) throw Error(`Unknown gym ${gymId}`)
  const playerLevel = Math.round(team.reduce((s, c) => s + c.level, 0) / team.length)
  const cfg = configFor(team, roles)
  const identity = comparison ? 'shared-candidate-draws' : team.map((c) => [c.uid, c.species, c.level])
  return Array.from({ length: draws }, (_, i) => ({
    pick: { kind: 'gym', id: gym.id, rosterSeed: seedOf([domain, gym.id, identity, i, 'roster']) },
    seed: seedOf([domain, gym.id, identity, i, 'battle']),
    playerTeam: structuredClone(team),
    playerLevel,
    mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
    maxTurns: WIN_CHANCE.maxTurns,
    ...(cfg ? { cfg } : {}),
  }))
}

/** What the Worker runs: one winner per job. */
export function runWinChanceJobs(jobs) {
  return jobs.map((job) => {
    const out = playSessionEncounter(job)
    if (out.blocked) throw Error(out.blocked)
    return out.winner
  })
}

export function summarizeWinChance(outcomes) {
  if (!Array.isArray(outcomes) || !outcomes.length || outcomes.some((x) => !OUTCOMES.includes(x))) throw Error('Invalid simulation outcome')
  const wins = outcomes.filter((x) => x === 0).length
  const probability = wins / outcomes.length
  const n = outcomes.length
  // 95% Wilson interval of the win rate over the n draws: the sampling noise of this estimate, not its calibration error.
  const z = 1.96
  const centre = (probability + (z * z) / (2 * n)) / (1 + (z * z) / n)
  const spread = (z * Math.sqrt((probability * (1 - probability)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n)
  const percent = Math.round(probability * 100)
  const low = Math.min(percent, Math.max(0, Math.round((centre - spread) * 100)))
  const high = Math.max(percent, Math.min(100, Math.round((centre + spread) * 100)))
  return { samples: n, wins, timeouts: outcomes.filter((x) => x === 'timeout').length, probability, percent, low, high }
}

/** Workers for this device: leave one core for the page, never fewer than 2 (the measured topology) or more than 4. */
export const workerCount = (cores) => Math.min(4, Math.max(2, (Number.isFinite(cores) ? cores : 2) - 1))

const failure = (code, message) => Object.assign(Error(message), { code })

/**
 * Splits the draws over `workers` Workers; resolves with the summary, or rejects with code
 * 'deadline' | 'worker' | 'aborted'. Every Worker is terminated either way; there is no partial estimate.
 */
export function estimateWinChance({ jobs, createWorker, workers = workerCount(), deadlineMs = WIN_CHANCE.deadlineMs, signal = null, raw = false }) {
  return new Promise((resolve, reject) => {
    const count = Math.max(1, Math.min(workers, jobs.length))
    const size = Math.ceil(jobs.length / count)
    const chunks = Array.from({ length: count }, (_, k) => jobs.slice(k * size, (k + 1) * size)).filter((c) => c.length)
    const pool = []
    const results = new Array(chunks.length)
    let left = chunks.length
    let done = false
    const finish = (err, value) => {
      if (done) return
      done = true
      clearTimeout(timer)
      signal?.removeEventListener?.('abort', onAbort)
      for (const w of pool) { try { w.terminate() } catch { /* already gone */ } }
      if (err) reject(err)
      else resolve(value)
    }
    const onAbort = () => finish(failure('aborted', 'Estimate cancelled'))
    const timer = setTimeout(() => finish(failure('deadline', 'Estimate exceeded its time budget')), deadlineMs)
    if (signal?.aborted) return onAbort()
    signal?.addEventListener?.('abort', onAbort)
    chunks.forEach((chunk, k) => {
      if (done) return
      let w
      try { w = createWorker() } catch (e) { return finish(failure('worker', e?.message ?? 'Worker unavailable')) }
      pool.push(w)
      w.onerror = (e) => finish(failure('worker', e?.message ?? 'Worker failed'))
      w.onmessage = (e) => {
        const outcomes = e?.data?.outcomes
        if (e?.data?.error || !Array.isArray(outcomes) || outcomes.length !== chunk.length) return finish(failure('worker', e?.data?.error ?? 'Worker answer is incomplete'))
        results[k] = outcomes
        if (--left === 0) {
          try {
            const outcomes = results.flat()
            const summary = summarizeWinChance(outcomes)
            finish(null, raw ? outcomes : summary)
          } catch (err) { finish(failure('worker', err.message)) }
        }
      }
      w.postMessage({ jobs: chunk })
    })
  })
}
