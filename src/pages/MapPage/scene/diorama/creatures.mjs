// Natural-looking paper-craft creatures (pure): bird, fish, sea turtle and balloon geometry plus the motion curves that drive them.
// Body axis is +x (nose first), +y up, +z the animal's right. Geometry carries vertex colours; animate by rotating the pivots.
import { BufferGeometry, Color, Float32BufferAttribute, SphereGeometry } from 'three'

const TAU = Math.PI * 2
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const hash = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v) }
const rgb = (h) => { const c = new Color(h); return [c.r, c.g, c.b] }
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u)

class Mesh3 {
  p = []; c = []; i = []
  v(x, y, z, col) { this.p.push(x, y, z); this.c.push(...col); return this.p.length / 3 - 1 }
  flat(a, b, c, col, cb = col, cc = col) { const n = this.v(...a, col); this.v(...b, cb); this.v(...c, cc); this.i.push(n, n + 1, n + 2) }
  geo() { const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeVertexNormals(); return g }
}

/** Tube along x: `profile(u)` -> { x, ry, rz, cy }; `color(u, angle)` -> [r,g,b]. */
function loft(m, profile, { segs = 12, ring = 8, color = () => [1, 1, 1] } = {}) {
  const base = m.p.length / 3
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, q = profile(u)
    for (let k = 0; k < ring; k++) { const a = k / ring * TAU; m.v(q.x, (q.cy ?? 0) + Math.sin(a) * q.ry, Math.cos(a) * q.rz, color(u, a)) }
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < ring; k++) {
    const a = base + i * ring + k, b = base + i * ring + (k + 1) % ring, c = a + ring, d = b + ring
    m.i.push(a, c, b, b, c, d)
  }
}
const gem = (m, x, y, z, r, col) => {
  const P = [[x + r, y, z], [x - r, y, z], [x, y + r, z], [x, y - r, z], [x, y, z + r], [x, y, z - r]]
  for (const [a, b, c] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [0, 4, 3], [4, 1, 3], [1, 5, 3], [5, 0, 3]]) m.flat(P[a], P[b], P[c], col)
}

// ---------------------------------------------------------------- bird
export const FLAP_HZ = 2.4
/** A gull's wing beat: bursts of flapping between still glides; the hand lags the arm and folds on the upstroke. */
export function birdPose(t, phase = 0) {
  const flap = sstep(-0.25, 0.3, Math.sin(t * 0.37 + phase * 1.3)), w = TAU * FLAP_HZ * t + phase
  const rising = Math.max(0, Math.cos(w))
  const arm = flap * 0.62 * (Math.sin(w) + 0.18 * Math.sin(2 * w)) + (1 - flap) * 0.12
  const hand = flap * (0.55 * Math.sin(w - 1) - 0.3 * rising) + (1 - flap) * 0.05
  return { arm, hand, pitch: flap * 0.06 * Math.cos(w), bob: flap * 0.12 * Math.sin(w - 0.3), flap }
}
export function birdBody() {
  const m = new Mesh3(), white = rgb('#f7f4ec'), grey = rgb('#b9bfc4'), beak = rgb('#f2b632')
  loft(m, (u) => {
    const r = u < 0.2 ? 0.07 + 0.01 * Math.sin(u / 0.2 * Math.PI) : u < 0.3 ? 0.07 - (u - 0.2) * 0.1 : 0.06 + 0.085 * Math.sin((u - 0.3) / 0.7 * Math.PI) ** 0.8
    return { x: 0.5 - u * 0.95, ry: Math.max(0.025, r), rz: Math.max(0.025, r * 0.88), cy: u < 0.3 ? 0.03 : 0 }
  }, { segs: 14, ring: 8, color: (u, a) => (Math.sin(a) > 0.35 ? mix(white, grey, 0.55) : white) })
  m.flat([0.5, 0.045, 0.03], [0.5, 0.045, -0.03], [0.64, 0.025, 0], beak)
  m.flat([0.5, 0.03, 0.03], [0.64, 0.025, 0], [0.5, 0.03, -0.03], mix(beak, white, 0.2))
  for (const s of [-1, 1]) gem(m, 0.43, 0.075, s * 0.045, 0.018, rgb('#1b1b1f'))
  for (const s of [-1, 0, 1]) m.flat([-0.42, 0, s * 0.015], [-0.7, 0.01, s * 0.1], [-0.7, 0.01, s * 0.1 - 0.06 + s * 0.02], white) // fanned tail feathers
  m.flat([-0.42, 0, 0.02], [-0.72, 0.012, 0.12], [-0.72, 0.012, -0.12], white)
  m.flat([-0.42, 0, 0.02], [-0.72, 0.012, -0.12], [-0.42, 0, -0.02], white)
  return m.geo()
}
/** Right wing from its pivot out along +z. `hand` = the outer, feathered half (starts at the elbow). */
export function birdWing(hand) {
  const m = new Mesh3(), white = rgb('#f2f2ee'), grey = rgb('#aeb5ba'), tip = rgb('#1f2024'), N = 4, len = 0.5
  const edge = (t) => hand
    ? { le: 0.08 - t * 0.3, te: -0.26 - t * 0.26 * (1 - t * 0.2), y: 0.015 - t * 0.04 }
    : { le: 0.12 - t * 0.04, te: -0.3 - t * 0.04, y: 0.03 - t * 0.015 }
  const col = (t) => (hand ? mix(mix(grey, white, 0.4), tip, sstep(0.7, 0.98, t)) : mix(white, grey, t * 0.6))
  for (let i = 0; i < N; i++) {
    const a = edge(i / N), b = edge((i + 1) / N), za = i / N * len, zb = (i + 1) / N * len
    m.flat([a.le, a.y, za], [a.te, a.y - 0.01, za], [b.le, b.y, zb], col(i / N), col(i / N), col((i + 1) / N))
    m.flat([b.le, b.y, zb], [a.te, a.y - 0.01, za], [b.te, b.y - 0.01, zb], col((i + 1) / N), col(i / N), col((i + 1) / N))
  }
  if (hand) for (let k = 0; k < 4; k++) { // primaries: fingers fanning past the trailing edge
    const t = 0.45 + k * 0.14, e = edge(t), z = t * len
    m.flat([e.te + 0.02, e.y - 0.01, z - 0.04], [e.te + 0.02, e.y - 0.01, z + 0.04], [e.te - 0.17 + k * 0.012, e.y - 0.03, z + 0.05], tip)
  }
  return m.geo()
}

// ---------------------------------------------------------------- fish
/** Spindle profile: blunt nose, belly peak at ~35%, slim peduncle. */
export const fishRadius = (u) => (u < 0.35 ? 0.5 * Math.sin((u / 0.35) * Math.PI / 2) ** 0.7 : 0.5 * (1 - 0.9 * ((u - 0.35) / 0.65) ** 1.5)) + 0.03 * (1 - u)
export function fishBody(main, accent) {
  const m = new Mesh3(), a = rgb(main), b = rgb(accent), belly = mix(a, rgb('#ffffff'), 0.55), L = 3
  loft(m, (u) => ({ x: (0.5 - u) * L, ry: fishRadius(u) * 1.12, rz: fishRadius(u) * 0.55 }), {
    segs: 16, ring: 10, color: (u, ang) => { const top = Math.sin(ang); let c = top > 0.15 ? a : top < -0.3 ? belly : mix(a, belly, 0.4); if (u > 0.55 && u < 0.62) c = mix(c, b, 0.7); return c },
  })
  gem(m, 1.05, 0.16, 0.3, 0.07, rgb('#101216')); gem(m, 1.05, 0.16, -0.3, 0.07, rgb('#101216'))
  return m.geo()
}
export const fishTail = (accent) => { const m = new Mesh3(), c = rgb(accent); for (const s of [1, -1]) m.flat([0, 0, 0], [-0.85, s * 0.65, 0.01], [-0.55, 0, 0.01], c, mix(c, rgb('#fff'), 0.3), c); return m.geo() }
export const fishFin = (accent, size = 1) => { const m = new Mesh3(), c = rgb(accent); m.flat([0, 0, 0], [-0.5 * size, 0.55 * size, 0], [-0.9 * size, 0, 0], c, mix(c, rgb('#fff'), 0.3), c); return m.geo() }
/** Tail beats a travelling wave; the body sways a quarter-cycle behind it; fins paddle slowly. */
export function fishSwim(t, speed = 0.5, phase = 0) {
  const w = TAU * (0.9 + 1.8 * speed) * t + phase
  return { tail: 0.45 * Math.sin(w), sway: -0.13 * Math.sin(w - 0.9), pect: 0.3 * Math.sin(w * 0.5 + 1) }
}

// ---------------------------------------------------------------- sea turtle
export function turtleShell() {
  const g = new SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2).toNonIndexed(), p = g.attributes.position, col = []
  const shell = ['#6e6a38', '#7d7a40', '#615c30', '#8a8446'].map(rgb), rim = rgb('#4f4a2a'), skin = rgb('#c9b27c')
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.3, p.getY(i) * 0.55, p.getZ(i) * 1.05)
  for (let f = 0; f < p.count; f += 3) {
    const x = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3, y = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3, z = (p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3
    const h = y / 0.55, ring = h > 0.8 ? 0 : h > 0.45 ? 1 : h > 0.12 ? 2 : 3, n = [1, 5, 11, 22][ring], id = Math.floor(((Math.atan2(z, x) / TAU + 1) % 1) * n)
    const c = ring === 3 ? rim : ring === 2 && id % 2 ? mix(shell[(id + ring) % 4], skin, 0.15) : shell[Math.floor(hash(ring * 40 + id) * 4)]
    for (let v = 0; v < 3; v++) col.push(...c)
  }
  p.needsUpdate = true; g.setAttribute('color', new Float32BufferAttribute(col, 3)); g.computeVertexNormals()
  return g
}
export function turtleFlipper(len, width) {
  const m = new Mesh3(), skin = rgb('#7a9a58'), edge = rgb('#c2d49a')
  loft(m, (u) => ({ x: u * len, ry: 0.045 * (1 - u * 0.6), rz: width * Math.sin(Math.PI * (0.12 + 0.88 * u)) ** 0.8 * (1 - u * 0.35) + 0.02 }), { segs: 8, ring: 8, color: (u) => mix(skin, edge, u * 0.7) })
  return m.geo()
}
export function turtleHead() {
  const m = new Mesh3(), skin = rgb('#86a560'), chin = rgb('#d9d0a0')
  loft(m, (u) => ({ x: u * 0.75, ry: 0.19 * Math.sin(Math.PI * (0.1 + 0.8 * u)) ** 0.7 + 0.02, rz: 0.17 * Math.sin(Math.PI * (0.1 + 0.8 * u)) ** 0.7 + 0.02 }), { segs: 8, ring: 8, color: (u, a) => (Math.sin(a) < -0.4 ? chin : skin) })
  gem(m, 0.55, 0.1, 0.14, 0.04, rgb('#0d0e10')); gem(m, 0.55, 0.1, -0.14, 0.04, rgb('#0d0e10'))
  return m.geo()
}
/** Sea turtles row both front flippers together in slow bursts and glide between them. */
export function turtleStroke(t, phase = 0) {
  const w = TAU * 0.42 * t + phase, env = sstep(-0.35, 0.25, Math.sin(w * 0.23 + phase))
  return { front: env * 0.55 * Math.sin(w), twist: env * 0.35 * Math.cos(w), rear: env * 0.22 * Math.sin(w - 1) + 0.05, head: 0.07 * Math.sin(w * 0.5), pitch: -0.07 * env * Math.cos(w), bob: 0.12 * env * Math.sin(w - 0.4) }
}

// ---------------------------------------------------------------- balloon
/** Teardrop envelope (apex up, throat down) in 12 alternating gores. */
export function paperBalloon(a, b) {
  const m = new Mesh3(), ca = rgb(a), cb = rgb(b), G = 12, R = 16, rows = 12
  // Elliptical cross-section: full upper shoulders and a round crown, with
  // the bottom cut just above the lower pole to leave a small basket throat.
  // Keep the same rows/gores on phones; silhouette must not depend on viewport.
  const prof = (v) => ({ r: R * Math.sqrt(Math.max(0, 1 - (1 - 1.98 * v) ** 2)), y: 26 - 42 * v })
  for (let k = 0; k < G; k++) {
    const c = k % 2 ? ca : cb
    for (let i = 0; i < rows; i++) {
      const A = prof(i / rows), B = prof((i + 1) / rows), t0 = k / G * TAU, t1 = (k + 1) / G * TAU
      const P = (q, t) => [Math.cos(t) * q.r, q.y, Math.sin(t) * q.r]
      m.flat(P(A, t0), P(B, t0), P(A, t1), c); m.flat(P(A, t1), P(B, t0), P(B, t1), mix(c, rgb('#ffffff'), 0.08))
    }
  }
  return m.geo()
}
