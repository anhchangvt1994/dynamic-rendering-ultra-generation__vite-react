/** Building blocks of the win-probability v2 candidates (docs/superpowers/specs/2026-12-16-win-probability-v2-design.md). Pure functions. */

export const sigmoid = (x) => 1 / (1 + Math.exp(-x))
export const logit = (p) => Math.log(Math.min(1 - 1e-4, Math.max(1e-4, p)) / (1 - Math.min(1 - 1e-4, Math.max(1e-4, p))))

/** One row per (pair, seed): the same likelihood as fitting win RATES, and the form `fitLogistic` takes. */
export function expandSeeds(pairs) {
  return pairs.flatMap((p) => p.wins.map((win, seedIndex) => ({ team: p.teamSeed, gymId: p.gymId, features: p.features, win, seedIndex, held: p.held })))
}

/** Row indices per fold; all rows of a team are in the same fold. */
export function groupedFolds(rows, k) {
  const teams = [...new Set(rows.map((r) => r.team))].sort((a, b) => a - b)
  const foldOf = new Map(teams.map((t, i) => [t, i % k]))
  const folds = Array.from({ length: k }, () => [])
  rows.forEach((r, i) => folds[foldOf.get(r.team)].push(i))
  return folds
}

/** Isotonic (pool-adjacent-violators) calibration map: a non-decreasing step function from score to rate. */
export function fitIsotonic(scores, y) {
  // rows with exactly the same score are one observation of that score: pool them first so row order cannot matter
  const pooled = new Map()
  scores.forEach((s, i) => {
    const cell = pooled.get(s) ?? { sum: 0, n: 0 }
    cell.sum += y[i]
    cell.n += 1
    pooled.set(s, cell)
  })
  const order = [...pooled].sort((a, b) => a[0] - b[0])
  const blocks = []
  for (const [score, cell] of order) {
    blocks.push({ lo: score, sum: cell.sum, n: cell.n })
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1]
      const a = blocks[blocks.length - 2]
      if (a.sum / a.n <= b.sum / b.n) break
      a.sum += b.sum
      a.n += b.n
      blocks.pop()
    }
  }
  const values = blocks.map((b) => b.sum / b.n)
  return (x) => {
    let found = 0
    for (let i = 0; i < blocks.length; i++) if (blocks[i].lo <= x) found = i
    return values[found]
  }
}

/** Platt scaling: p' = sigmoid(intercept + slope * logit(p)), fitted by Newton's method with a tiny ridge. */
export function fitPlatt(pred, y) {
  let a = 0
  let b = 1
  const z = pred.map(logit)
  // log-likelihood, written with log1p so an extreme score cannot overflow
  const loglik = (ia, ib) => z.reduce((s, zi, i) => {
    const t = ia + ib * zi
    return s + (y[i] ? -Math.log1p(Math.exp(-t)) : -Math.log1p(Math.exp(t)))
  }, 0)
  let current = loglik(a, b)
  for (let it = 0; it < 100; it++) {
    let ga = 0, gb = 0, haa = 1e-6, hab = 0, hbb = 1e-6
    z.forEach((zi, i) => {
      const p = sigmoid(a + b * zi)
      const w = Math.max(p * (1 - p), 1e-9)
      ga += y[i] - p
      gb += (y[i] - p) * zi
      haa += w
      hab += w * zi
      hbb += w * zi * zi
    })
    const det = haa * hbb - hab * hab || 1e-12
    const da = (hbb * ga - hab * gb) / det
    const db = (haa * gb - hab * ga) / det
    // a full Newton step can overshoot when scores are extreme: halve it until the likelihood really improves
    let scale = 1
    let next = loglik(a + da, b + db)
    while (!(next > current) && scale > 1e-6) {
      scale /= 2
      next = loglik(a + scale * da, b + scale * db)
    }
    if (!(next > current)) break
    a += scale * da
    b += scale * db
    const gain = next - current
    current = next
    if (gain < 1e-10) break
  }
  const f = (p) => sigmoid(a + b * logit(p))
  f.intercept = a
  f.slope = b
  return f
}

/**
 * A logit offset per opponent, added to a base prediction. `rows`: { gymId, pred, wins, n } (wins out of n battles at that prediction).
 * `ridge` pulls every offset toward 0: opponents with little data stay where the base model put them.
 */
export function fitGymEffects(rows, { ridge = 5 } = {}) {
  const byGym = new Map()
  for (const r of rows) byGym.set(r.gymId, [...(byGym.get(r.gymId) ?? []), r])
  const out = {}
  for (const [gym, list] of byGym) {
    const softplus = (t) => (t > 0 ? t + Math.log1p(Math.exp(-t)) : Math.log1p(Math.exp(t)))
    // penalised log-likelihood of an offset; Newton steps are halved until it really improves (a full step can oscillate on extreme predictions)
    const objective = (d) => list.reduce((s, r) => s + r.wins * (logit(r.pred) + d) - r.n * softplus(logit(r.pred) + d), -0.5 * ridge * d * d)
    let delta = 0
    let current = objective(delta)
    for (let it = 0; it < 200; it++) {
      let g = -ridge * delta
      let h = ridge
      for (const r of list) {
        const p = sigmoid(logit(r.pred) + delta)
        g += r.wins - r.n * p
        h += r.n * Math.max(p * (1 - p), 1e-9)
      }
      const step = g / h
      let scale = 1
      let next = objective(delta + step)
      while (!(next > current) && scale > 1e-9) {
        scale /= 2
        next = objective(delta + scale * step)
      }
      if (!(next > current)) break
      delta += scale * step
      const gain = next - current
      current = next
      if (gain < 1e-12) break
    }
    out[gym] = delta
  }
  return out
}
