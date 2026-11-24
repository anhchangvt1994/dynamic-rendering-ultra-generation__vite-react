import test from 'node:test'
import assert from 'node:assert/strict'
import { CAP, createBuffer, fillParticles } from './motifs.mjs'
import { CASTS, IMPACTS, PATHS, visualFor } from './moveVisuals.mjs'

const ctx = { from: { x: 100, y: 200 }, to: { x: 420, y: 160 }, unit: 56 }
const look = (cast, path, impact, id = 'x') => ({ ...visualFor('tackle'), id, cast, path, impact })
const run = (profile, phase, p) => {
  const out = createBuffer()
  const n = fillParticles(out, profile, phase, p, ctx)
  return { out, n }
}
const alive = ({ out, n }) => Array.from({ length: n }, (_, i) => ({ x: out.pos[i * 2], y: out.pos[i * 2 + 1], size: out.size[i], alpha: out.alpha[i], mix: out.mix[i] })).filter((q) => q.alpha > 0.02)

test('every cast, path and impact draws particles mid-phase, all finite and inside the buffer', () => {
  const cases = [...CASTS.map((c) => ['cast', look(c, 'beam', 'burst')]), ...PATHS.filter((p) => p !== 'none').map((p) => ['travel', look('gather', p, 'burst')]), ...IMPACTS.map((i) => ['impact', look('gather', 'beam', i)])]
  for (const [phase, profile] of cases) {
    for (const p of [0.1, 0.35, 0.5, 0.75, 0.95]) {
      const r = run(profile, phase, p)
      assert.ok(r.n <= CAP, `${phase} ${profile.cast}/${profile.path}/${profile.impact} wrote ${r.n}`)
      for (let i = 0; i < r.n; i++) {
        for (const v of [r.out.pos[i * 2], r.out.pos[i * 2 + 1], r.out.size[i], r.out.alpha[i], r.out.mix[i]]) assert.ok(Number.isFinite(v), `${phase} ${profile.path} ${profile.impact} p=${p}`)
        assert.ok(r.out.alpha[i] >= 0 && r.out.alpha[i] <= 1.0001 && r.out.size[i] >= 0)
      }
    }
    assert.ok(alive(run(profile, phase, 0.5)).length >= 4, `${phase} ${profile.cast}/${profile.path}/${profile.impact} shows nothing at the middle`)
  }
})

test('the path has no particles for none', () => {
  assert.equal(run(look('gather', 'none', 'burst'), 'travel', 0.5).n, 0)
})

test('nothing is left on screen when a phase has ended', () => {
  for (const [phase, names] of [['cast', CASTS], ['travel', PATHS], ['impact', IMPACTS]]) {
    for (const name of names) {
      const profile = look(phase === 'cast' ? name : 'gather', phase === 'travel' ? name : 'beam', phase === 'impact' ? name : 'burst')
      assert.equal(alive(run(profile, phase, 1)).length, 0, `${phase}/${name} still draws at the end`)
    }
  }
})

test('a travelling effect leaves the user and reaches the target', () => {
  const near = (q, c, k) => Math.hypot(q.x - c.x, q.y - c.y) < ctx.unit * k
  for (const path of ['beam', 'spiral', 'bolt', 'arc', 'orbs', 'rush', 'wave', 'swarm', 'shards']) {
    const early = alive(run(look('gather', path, 'burst'), 'travel', 0.08))
    const late = alive(run(look('gather', path, 'burst'), 'travel', 0.93))
    assert.ok(early.some((q) => near(q, ctx.from, 2.2)), `${path} does not start at the user`)
    assert.ok(late.some((q) => near(q, ctx.to, 2.2)), `${path} does not arrive at the target`)
  }
})

test('a drain streams from the target back to the user', () => {
  const early = alive(run(look('gather', 'boomerang', 'implode'), 'travel', 0.1))
  const late = alive(run(look('gather', 'boomerang', 'implode'), 'travel', 0.92))
  assert.ok(early.some((q) => Math.hypot(q.x - ctx.to.x, q.y - ctx.to.y) < 56 * 2.2))
  assert.ok(late.some((q) => Math.hypot(q.x - ctx.from.x, q.y - ctx.from.y) < 56 * 2.2))
})

test('casts happen at the user and impacts at the target', () => {
  const c = alive(run(look('orbit', 'beam', 'burst'), 'cast', 0.5))
  assert.ok(c.every((q) => Math.hypot(q.x - ctx.from.x, q.y - ctx.from.y) < 56 * 3.2))
  const i = alive(run(look('gather', 'beam', 'ring'), 'impact', 0.5))
  assert.ok(i.every((q) => Math.hypot(q.x - ctx.to.x, q.y - ctx.to.y) < 56 * 3.2))
})

test('same input same particles, other moves other particles', () => {
  const a = run(visualFor('flamethrower'), 'travel', 0.5)
  const b = run(visualFor('flamethrower'), 'travel', 0.5)
  assert.deepEqual(Array.from(a.out.pos.slice(0, a.n * 2)), Array.from(b.out.pos.slice(0, b.n * 2)))
  const c = run(visualFor('fire-blast'), 'travel', 0.5)
  assert.notDeepEqual(Array.from(a.out.pos.slice(0, a.n * 2)), Array.from(c.out.pos.slice(0, c.n * 2)))
  const d = run(visualFor('thunderbolt'), 'impact', 0.4)
  const e = run(visualFor('hyper-beam'), 'impact', 0.4)
  assert.notDeepEqual(Array.from(d.out.pos.slice(0, d.n * 2)), Array.from(e.out.pos.slice(0, e.n * 2)))
})

test('different signatures draw different motion across the whole catalog', async () => {
  const { buildCatalog } = await import('./moveVisuals.mjs')
  const motion = new Set()
  for (const v of Object.values(buildCatalog())) {
    const parts = []
    for (const phase of ['cast', 'travel', 'impact']) {
      for (const p of [0.3, 0.55, 0.8]) {
        const r = run(v, phase, p)
        parts.push(Array.from(r.out.pos.slice(0, r.n * 2), (n) => n.toFixed(1)).join(','), Array.from(r.out.size.slice(0, r.n), (n) => n.toFixed(1)).join(','))
      }
    }
    motion.add(parts.join('#'))
  }
  const total = Object.keys((await import('./moveVisuals.mjs')).buildCatalog()).length
  assert.equal(motion.size, total, `${total - motion.size} moves move exactly like another one`)
})

test('every particle gets a known sprite and a finite angle; each type draws with its own sprites', async () => {
  const { SHAPE, TYPE_SHAPES } = await import('./motifs.mjs')
  const ids = new Set(Object.values(SHAPE))
  for (const [type, names] of Object.entries(TYPE_SHAPES)) for (const n of names) assert.ok(n in SHAPE, `${type} ${n}`)
  for (const [phase, profile] of [['cast', look('sigil', 'comet', 'lotus')], ['travel', look('sigil', 'helix', 'lotus')], ['travel', look('sigil', 'ribbon', 'starburst')], ['impact', look('sigil', 'comet', 'ripple')]]) {
    const r = run({ ...profile, type: 'water' }, phase, 0.5)
    for (let i = 0; i < r.n; i++) assert.ok(ids.has(r.out.shape[i]) && Number.isFinite(r.out.rot[i]), `${phase} ${i}`)
  }
  const used = (type) => { const r = run({ ...look('gather', 'beam', 'burst'), type }, 'travel', 0.6); return new Set(Array.from({ length: r.n }, (_, i) => r.out.shape[i])) }
  assert.ok([...used('water')].some((s) => !used('rock').has(s)), 'water and rock look the same')
  assert.ok(used('fire').has(SHAPE.flame) || used('fire').has(SHAPE.spark))
})
