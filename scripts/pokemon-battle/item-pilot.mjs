import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { randomSpec, buildRealTeam } from './random-team.mjs'
import { attachPlayerLearnsets } from './player-fixture.mjs'
import { energyCost } from '../../src/pages/BattlePage/engine/constants.mjs'
import { MOVES } from '../../src/pages/BattlePage/data/battle-data.mjs'
import { HELD_ITEMS } from '../../src/pages/BattlePage/heldItems.mjs'
import { suggest } from '../../src/pages/BattlePage/insights/suggest.mjs'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'
import { playSessionEncounter } from '../../src/pages/BattlePage/advisor/sessionSimulate.mjs'
import { BATTLE_POLICY_VERSION } from '../../src/pages/BattlePage/session/livePolicy.mjs'

export const PROTOCOL = Object.freeze({ version: 1, teams: Array.from({ length: 24 }, (_, i) => 1960001 + i), gyms: ['kanto-brock', 'kanto-misty', 'kanto-lt-surge', 'kanto-erika'], decision: 2, evaluation: 8, maxBattles: 1920, maxMs: 45 * 60 * 1000 })
export const experimentSeed = (team, gym, split, index) => createHash('sha256').update(JSON.stringify(['item-pilot-v1', team, gym, split, index])).digest().readUInt32LE()

export function legalTeam(spec, learnsets) {
  const team = attachPlayerLearnsets(buildRealTeam(spec), learnsets)
  for (const c of team) {
    const ids = [...new Set(c.build.battleLearnset.filter(r => r.method === 'level-up' && r.level <= c.level).map(r => r.move))]
      .filter(id => MOVES[id] && !MOVES[id].unsupported)
      .sort((a, b) => Number(MOVES[a].cls === 'status') - Number(MOVES[b].cls === 'status') || (MOVES[b].power ?? 0) - (MOVES[a].power ?? 0) || a.localeCompare(b))
    if (!ids.length) throw Error(`No legal moves for species ${c.species}`)
    c.moves = ids.slice(0, 4).map(id => ({ id, energyCost: energyCost(MOVES[id].pp) }))
    c.item = null
  }
  return team
}
export function teamFor(id, learnsets) {
  const spec = randomSpec(id)
  return legalTeam({ ids: spec.ids, level: spec.level, jitter: spec.jit }, learnsets)
}
const score = winner => winner === 0 ? 1 : winner === 1 ? 0 : 0.5
const mean = xs => xs.reduce((s, x) => s + x, 0) / xs.length

export function evaluateCase({ teamId, gymId, team }, play = playSessionEncounter) {
  const stock = Object.fromEntries(HELD_ITEMS.filter(x => x.type).map(x => [x.id, 1]))
  const proposal = suggest(team, { stock }).find(x => x.kind === 'item')
  const change = proposal ? { uid: proposal.apply.uid, itemId: proposal.apply.itemId } : null
  const altered = structuredClone(team)
  if (change) {
    const target = altered.find(c => c.uid === change.uid)
    if (!target || target.item || stock[change.itemId] !== 1) throw Error('Illegal item intervention')
    target.item = change.itemId
  }
  const gym = GYMS.find(g => g.id === gymId)
  if (!gym) throw Error(`Missing Gym ${gymId}`)
  let battles = 0, timeouts = 0
  const run = (roster, split, i) => {
    const r = play({ pick: { kind: 'gym', id: gymId, rosterSeed: experimentSeed(teamId, gymId, 'roster', 0) }, playerTeam: structuredClone(roster), playerLevel: Math.round(mean(team.map(c => c.level))), seed: experimentSeed(teamId, gymId, split, i), mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region } })
    if (r.blocked || ![0, 1, 'draw', 'timeout'].includes(r.winner) || r.policyVersion !== BATTLE_POLICY_VERSION) throw Error('Invalid battle result')
    battles++; timeouts += Number(r.winner === 'timeout')
    return score(r.winner)
  }
  const start = performance.now()
  const decision = []
  if (change) for (let i = 0; i < 2; i++) decision.push(run(altered, 'decision', i) - run(team, 'decision', i))
  const decisionMs = performance.now() - start
  const accept = Boolean(change && mean(decision) > 0)
  const base = [], qual = []
  for (let i = 0; i < 8; i++) {
    base.push(run(team, 'evaluation', i))
    qual.push(change ? run(altered, 'evaluation', i) : base.at(-1))
  }
  return { teamId, gymId, change, accept, decisionGain: decision.length ? mean(decision) : 0, unchanged: mean(base), qualitative: mean(qual), filtered: mean(accept ? qual : base), evaluationPairs: base.map((x, i) => [x, qual[i]]), decisionMs, battles, timeouts }
}

export function summarize(rows) {
  const expected = new Set(PROTOCOL.teams.flatMap(t => PROTOCOL.gyms.map(g => `${t}:${g}`)))
  if (rows.length !== expected.size) throw Error('Incomplete pilot')
  for (const r of rows) {
    const key = `${r.teamId}:${r.gymId}`
    if (!expected.delete(key)) throw Error('Duplicate or unexpected pilot case')
    if (![r.unchanged, r.qualitative, r.filtered].every(x => Number.isFinite(x) && x >= 0 && x <= 1)) throw Error('Invalid pilot score')
  }
  const clustered = PROTOCOL.teams.map(id => {
    const group = rows.filter(r => r.teamId === id)
    return [mean(group.map(r => r.filtered - r.unchanged)), mean(group.map(r => r.filtered - r.qualitative))]
  })
  let state = 730192
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296 }
  const samples = [[], []]
  for (let k = 0; k < 10000; k++) {
    const draw = Array.from({ length: 24 }, () => clustered[Math.floor(next() * 24)])
    for (let j = 0; j < 2; j++) samples[j].push(mean(draw.map(x => x[j])))
  }
  const interval = j => { const xs = samples[j].sort((a, b) => a - b); return { mean: mean(clustered.map(x => x[j])), low: xs[124], high: xs[9874] } }
  const gainUnchanged = interval(0), gainQualitative = interval(1)
  const coverage = mean(rows.map(r => Number(r.accept)))
  const latency = rows.map(r => r.decisionMs).sort((a, b) => a - b)
  const p95DecisionMs = latency[Math.ceil(0.95 * latency.length) - 1]
  const gates = { gain: gainUnchanged.mean >= 0.03, unchangedCI: gainUnchanged.low > 0, qualitativeCI: gainQualitative.low > 0, coverage: coverage >= 0.25, latency: p95DecisionMs <= 30000 }
  return { cases: rows.length, clusters: 24, battles: rows.reduce((s, r) => s + r.battles, 0), timeouts: rows.reduce((s, r) => s + r.timeouts, 0), unchanged: mean(rows.map(r => r.unchanged)), qualitative: mean(rows.map(r => r.qualitative)), filtered: mean(rows.map(r => r.filtered)), gainUnchanged, gainQualitative, coverage, p95DecisionMs, gates: { ...gates, pass: Object.values(gates).every(Boolean) } }
}
