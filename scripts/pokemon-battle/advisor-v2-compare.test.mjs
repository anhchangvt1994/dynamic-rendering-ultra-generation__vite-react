import test from 'node:test'
import assert from 'node:assert/strict'
import { runComparison, assertDisjointTeams } from './advisor-v2-compare.mjs'
import { seededRandom } from './advisor-stats.mjs'
import { sigmoid } from './advisor-v2-models.mjs'

// Synthetic world with a KNOWN true win probability: logit p = 1.1 * f0 + 0.6 * f2 - 0.3 + a per-opponent shift.
function world({ teams, gyms, seeds, firstTeam, rand }) {
  const shift = Array.from({ length: gyms }, (_, g) => 0.7 * Math.sin(g * 1.7))
  const out = []
  for (let t = 0; t < teams; t++) for (let g = 0; g < gyms; g++) {
    const features = Array.from({ length: 8 }, () => (rand() + rand() + rand() - 1.5) * 1.4)
    const p = sigmoid(1.1 * features[0] + 0.6 * features[2] - 0.3 + shift[g])
    const wins = Array.from({ length: seeds }, () => (rand() < p ? 1 : 0))
    out.push({ teamSeed: firstTeam + t, team: firstTeam + t, gymId: `gym-${g}`, features, wins, p })
  }
  return out
}

test('on a world with a known win probability the comparison runs end to end and ranks the candidates sensibly', () => {
  const rand = seededRandom(5)
  const train = world({ teams: 40, gyms: 20, seeds: 3, firstTeam: 1000, rand })
  const testPairs = world({ teams: 24, gyms: 26, seeds: 12, firstTeam: 5000, rand })
  const report = runComparison({ train, test: testPairs, mcSeeds: [0, 1, 2, 3, 4, 5, 6, 7], outcomeSeeds: [8, 9, 10, 11], mcSizes: [4, 8], bootReps: 20 })
  const byName = Object.fromEntries(report.results.map((r) => [r.name, r]))
  for (const id of ['A', 'B', 'C', 'D-iso(B)', 'D-platt(B)', 'D-iso(C)', 'D-platt(C)', 'E', 'F(n=4)', 'F(n=8)', 'G(n=4,' + report.bestOffline + ')']) assert.ok(byName[id], `missing ${id}`)
  assert.equal(byName.A.outcomes, 24 * 26 * 4)
  // many seeds per pair carry more information than one: B must not be worse than A on Brier
  assert.ok(byName.B.brier <= byName.A.brier + 0.002, `B ${byName.B.brier} vs A ${byName.A.brier}`)
  // a handful of raw simulations are a noisy estimate: shrinking toward the prior beats the raw rate
  assert.ok(byName[`G(n=4,${report.bestOffline})`].brier < byName['F(n=4)'].brier, 'posterior mean should beat the raw 4-battle rate')
  // the opponent effect (the world has one) helps C
  assert.ok(byName.E.brier <= byName.C.brier + 0.001, `E ${byName.E.brier} vs C ${byName.C.brier}`)
  // nothing can beat knowing the true probability: Brier of the best candidate stays above the irreducible noise
  const irreducible = testPairs.reduce((s, p) => s + p.p * (1 - p.p), 0) / testPairs.length
  assert.ok(Math.min(...report.results.map((r) => r.brier)) > irreducible - 0.01, 'a candidate scored below the irreducible noise: leakage')
  // the validation split is by team
  assert.ok(report.chosen.k.k >= 0 && report.chosen.C.l2 > 0)
})

test('refuses to score when train and test share a team, accepts disjoint sets', () => {
  const rand = seededRandom(9)
  const train = world({ teams: 6, gyms: 4, seeds: 3, firstTeam: 1, rand })
  const overlapping = world({ teams: 6, gyms: 4, seeds: 12, firstTeam: 3, rand })
  const disjoint = world({ teams: 6, gyms: 4, seeds: 12, firstTeam: 100, rand })
  assert.throws(() => assertDisjointTeams(train, overlapping), /overlap/)
  assert.doesNotThrow(() => assertDisjointTeams(train, disjoint))
})
