import test from 'node:test'
import assert from 'node:assert/strict'
import { runComparison, assertDisjointTeams, decide, validateSets, runComparisonV3, nestedStageOof, baseFitter, stagePlatt, stageGym, chooseK } from './advisor-v2-compare.mjs'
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

// decision rule: lowest test Brier among gate-passers; a client-simulation candidate must beat the best offline one beyond bootstrap noise
const rowsOf = (preds, ys, perTeam = 20) => preds.map((pred, i) => ({ team: Math.floor(i / perTeam), pred, y: ys[i] }))
const cand = (name, rows, extra = {}) => {
  const r = { name, brier: rows.reduce((s, x) => s + (x.pred - x.y) ** 2, 0) / rows.length, passesGate: true, ...extra }
  Object.defineProperty(r, 'rows', { value: rows, enumerable: false })
  return r
}

test('decide: no gate-passer means no winner and no probability is released', () => {
  const rows = rowsOf(Array(100).fill(0.5), Array.from({ length: 100 }, (_, i) => i % 2))
  const out = decide({ results: [cand('B', rows, { passesGate: false })] }, { reps: 50 })
  assert.equal(out.winner, null)
  assert.match(out.reason, /gate/)
})

test('decide: among gate-passers the lowest Brier wins; a client candidate that is only noise-better does not replace the offline one', () => {
  const rand = seededRandom(3)
  const ys = Array.from({ length: 400 }, () => (rand() < 0.4 ? 1 : 0))
  const offline = rowsOf(ys.map((y) => 0.4 + (rand() - 0.5) * 0.1), ys)
  // each team moves a different way (some better, some worse) with a slightly positive average: nominally lower Brier, not separable
  const teamShift = Array.from({ length: 20 }, (_, t) => (t % 2 ? -0.3 : 0.4))
  const noisy = rowsOf(offline.map((r, i) => r.pred + 0.3 * teamShift[r.team] * (r.y - r.pred)), ys)
  assert.ok(cand('n', noisy).brier < cand('o', offline).brier, 'the fixture must be nominally better, otherwise the test proves nothing')
  const out = decide({ results: [cand('E', offline), cand('G(n=4,E)', noisy, { clientSims: 4 })] }, { reps: 200 })
  assert.equal(out.winner, 'E')
})

test('decide: a client candidate that clearly beats the offline one in most teams wins', () => {
  const rand = seededRandom(4)
  const ys = Array.from({ length: 400 }, () => (rand() < 0.5 ? 1 : 0))
  const offline = rowsOf(ys.map(() => 0.5), ys)
  const informed = rowsOf(ys.map((y) => (y ? 0.8 : 0.2)), ys)
  const out = decide({ results: [cand('E', offline), cand('F(n=4)', informed, { clientSims: 4 })] }, { reps: 200 })
  assert.equal(out.winner, 'F(n=4)')
  assert.ok(out.pairedDiff[0] > 0)
})

test('validateSets accepts a clean TRAIN/TEST pair and rejects duplicate opponents, uneven gym sets, non-binary outcomes and wrong seed counts', () => {
  const rand = seededRandom(11)
  const train = world({ teams: 4, gyms: 6, seeds: 3, firstTeam: 1, rand })
  const good = world({ teams: 4, gyms: 3, seeds: 8, firstTeam: 100, rand })
  assert.doesNotThrow(() => validateSets(train, good, { trainSeeds: 3, testSeeds: 8 }))
  const dup = good.map((p) => ({ ...p }))
  dup[1] = { ...dup[1], gymId: dup[0].gymId } // the same opponent twice for one team
  assert.throws(() => validateSets(train, dup, { trainSeeds: 3, testSeeds: 8 }), /duplicate/)
  const uneven = good.filter((p, i) => i !== 2)
  assert.throws(() => validateSets(train, uneven, { trainSeeds: 3, testSeeds: 8 }), /same opponents/)
  const bad = good.map((p, i) => (i === 0 ? { ...p, wins: [...p.wins.slice(1), 0.5] } : p))
  assert.throws(() => validateSets(train, bad, { trainSeeds: 3, testSeeds: 8 }), /binary/)
  assert.throws(() => validateSets(train, good, { trainSeeds: 3, testSeeds: 12 }), /seeds/)
  const unseen = good.map((p) => ({ ...p, gymId: 'gym-new' + p.gymId }))
  assert.throws(() => validateSets(train, unseen, { trainSeeds: 3, testSeeds: 8 }), /not in TRAIN/)
})

// schema 3: every seed has its own encounter, so its own features, and the win flag belongs to those features
function world3({ teams, gyms, seeds, firstTeam, rand }) {
  const shift = Array.from({ length: gyms }, (_, g) => 0.7 * Math.sin(g * 1.7))
  const out = []
  for (let t = 0; t < teams; t++) for (let g = 0; g < gyms; g++) {
    const base = Array.from({ length: 8 }, () => (rand() + rand() + rand() - 1.5) * 1.2)
    const featuresBySeed = Array.from({ length: seeds }, () => base.map((b) => b + (rand() - 0.5) * 2.4))
    const wins = featuresBySeed.map((f) => (rand() < sigmoid(1.1 * f[0] + 0.6 * f[2] - 0.3 + shift[g]) ? 1 : 0))
    out.push({ teamSeed: firstTeam + t, team: firstTeam + t, gymId: `gym-${g}`, features: featuresBySeed[0], featuresBySeed, wins, schema: 3 })
  }
  return out
}

test('schema 3 comparison: per-encounter models beat the old one-encounter model when encounters vary, and the pipeline reports every candidate', () => {
  const rand = seededRandom(21)
  const train = world3({ teams: 40, gyms: 20, seeds: 3, firstTeam: 1000, rand })
  const testPairs = world3({ teams: 24, gyms: 26, seeds: 8, firstTeam: 5000, rand })
  const report = runComparisonV3({ train, test: testPairs, featureSeeds: [0, 1, 2, 3], mcSeeds: [0, 1, 2, 3], outcomeSeeds: [4, 5, 6, 7], mcSizes: [4], bootReps: 20 })
  const byName = Object.fromEntries(report.results.map((r) => [r.name, r]))
  for (const id of ['A', 'B', 'C', 'E', 'F(n=4)']) assert.ok(byName[id], `missing ${id}`)
  assert.equal(byName.A.outcomes, 24 * 26 * 4)
  assert.ok(byName.B.brier < byName.A.brier, `B ${byName.B.brier} should beat A ${byName.A.brier}: averaging four encounters and matched training rows carry more information`)
  assert.equal(report.trainRows, 40 * 20 * 3)
})

test('nested stage scores: a team\'s own labels never influence its own out-of-fold prediction (recalibration and opponent effects)', () => {
  const rows = world({ teams: 15, gyms: 6, seeds: 3, firstTeam: 100, rand: seededRandom(11) })
  const fitBase = baseFitter({ basis: 'linear', l2: 1, seeds: 99 })
  const flipped = rows.map((r) => (r.team === 100 ? { ...r, wins: r.wins.map((w) => 1 - w) } : r))
  for (const [name, fitStage] of [['platt', stagePlatt], ['gym', stageGym(5)]]) {
    const a = nestedStageOof(rows, { fitBase, fitStage })
    const b = nestedStageOof(flipped, { fitBase, fitStage })
    rows.forEach((r, i) => { if (r.team === 100) assert.equal(a[i], b[i], `${name}: row ${i} of team 100 moved when only its own labels changed`) })
    assert.ok(rows.some((r, i) => r.team !== 100 && a[i] !== b[i]), `${name}: other teams should be allowed to feel the change (the check is not vacuous)`)
  }
})

test('chooseK asks for a prior built only from the encounters whose outcomes are shown, never the held-out one', () => {
  const calls = new Set()
  chooseK([{ wins: [1, 0, 1] }, { wins: [0, 0, 1] }], (i, mc) => { calls.add(mc.join()); return 0.5 }, [0, 4])
  assert.deepEqual([...calls].sort(), ['0,1', '0,2', '1,2'])
})
