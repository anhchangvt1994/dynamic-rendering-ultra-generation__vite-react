// Particle shapes of every cast, path and impact. Pure maths: a frame is `fillParticles(out, look, phase, p, ctx)`,
// which writes up to CAP glowing points (x, y, size, alpha, mix to white) into `out` and says how many it wrote.
// ctx = { from: {x,y}, to: {x,y}, unit } in pixels; p is 0..1 inside the phase.

export const CAP = 96
const TAU = Math.PI * 2
const clamp01 = (v) => Math.min(1, Math.max(0, v))
const lerp = (a, b, t) => a + (b - a) * t

const EASE = {
  out: (p) => 1 - (1 - p) ** 3,
  in: (p) => p * p * p,
  inout: (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2),
  snap: (p) => (p < 0.18 ? p * 0.5 : 0.09 + ((p - 0.18) / 0.82) ** 0.55 * 0.91),
  bounce: (p) => 1 - Math.abs(Math.cos(p * Math.PI * 1.5)) * (1 - p) ** 1.2,
  linear: (p) => p,
}

const rnd = (a, b = 0) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35)
  h ^= h >>> 13
  h = Math.imul(h, 0x27d4eb2f)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/** Easing by name (look.ease), for the volume layer. */
export const ease = (name, p) => (EASE[name] ?? EASE.out)(p)

export function createBuffer(cap = CAP) {
  return { pos: new Float32Array(cap * 2), size: new Float32Array(cap), alpha: new Float32Array(cap), mix: new Float32Array(cap), shape: new Float32Array(cap), rot: new Float32Array(cap) }
}

function put(out, k, x, y, size, alpha, mix = 0.4) {
  if (k >= CAP) return k
  out.pos[k * 2] = x
  out.pos[k * 2 + 1] = y
  out.size[k] = Math.max(0, size)
  out.alpha[k] = clamp01(alpha)
  out.mix[k] = clamp01(mix)
  return k + 1
}

const fade = (p, from = 0.72) => (p < from ? 1 : clamp01((1 - p) / (1 - from)))
const env = (p, a = 0.12, b = 0.8) => clamp01(p / a) * fade(p, b)

// ───────────── casts: gathered at the user ─────────────
const CAST = {
  // a rotating magic circle on the ground: a ring of runes, a star polygon, motes rising out of it
  sigil(out, L, p, c, u) {
    let k = 0
    const a = env(p, 0.18, 0.7)
    const cy = c.y + u * 0.32
    const R = u * (0.55 + 0.5 * EASE.out(Math.min(1, p * 2)))
    const spin = L.spin * p * 1.2
    for (let i = 0; i < 28; i++) {
      const g = (i / 28) * TAU + spin
      k = put(out, k, c.x + Math.cos(g) * R, cy + Math.sin(g) * R * 0.38, u * 0.1 * L.glow, a, 0.6)
    }
    const m = 5 + (L.rays % 3)
    for (let j = 0; j < m; j++) {
      const g0 = (j / m) * TAU - spin
      const g1 = (((j + 2) % m) / m) * TAU - spin
      for (let s = 0; s < 4; s++) {
        const t = s / 4
        const x = lerp(Math.cos(g0), Math.cos(g1), t)
        const y = lerp(Math.sin(g0), Math.sin(g1), t)
        k = put(out, k, c.x + x * R * 0.82, cy + y * R * 0.82 * 0.38, u * 0.085 * L.glow, a * 0.9, 0.8)
      }
    }
    for (let i = 0; i < 8; i++) {
      const g = rnd(L.seed, i) * TAU
      const rise = (p * (0.5 + rnd(L.seed, i + 30)) * 1.8 + rnd(L.seed, i + 60)) % 1
      k = put(out, k, c.x + Math.cos(g) * R * 0.7 * rnd(L.seed, i + 9), cy - rise * u * 1.7, u * 0.13 * L.glow * (1 - rise), a * (1 - rise), 0.9)
    }
    return put(out, k, c.x, cy, u * 0.5 * L.glow * a, 0.35 * a, 1)
  },
  gather(out, L, p, c, u) {
    let k = 0
    const n = Math.min(40, L.n * 2)
    for (let i = 0; i < n; i++) {
      const a = rnd(L.seed, i) * TAU + L.spin * p * 1.4
      const r = u * (1.6 * (1 - EASE.in(p)) + 0.12) * (0.55 + 0.7 * rnd(L.seed, i + 77))
      k = put(out, k, c.x + Math.cos(a) * r, c.y - u * 0.15 + Math.sin(a) * r * 0.75, u * 0.17 * L.glow * (0.5 + rnd(L.seed, i + 9)), Math.sin(p * Math.PI) ** 0.6, p)
    }
    return put(out, k, c.x, c.y - u * 0.15, u * (0.3 + 0.7 * p) * L.glow, 0.45 * Math.sin(p * Math.PI), 0.9)
  },
  orbit(out, L, p, c, u) {
    let k = 0
    const n = L.n + 6
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + L.spin * p * TAU * 0.5
      const r = u * (0.5 + 0.18 * Math.sin(i * 1.7) + 0.35 * p)
      const lift = (i % 3) * u * 0.18
      k = put(out, k, c.x + Math.cos(a) * r, c.y - u * 0.3 - lift + Math.sin(a) * r * 0.45, u * 0.15 * L.glow * (0.6 + 0.5 * Math.cos(a)), env(p, 0.15, 0.7), 0.3 + 0.5 * p)
    }
    return k
  },
  flare(out, L, p, c, u) {
    let k = 0
    const rays = L.rays + 3
    for (let j = 0; j < rays; j++) {
      const a = (j / rays) * TAU + L.seed * 0.001
      for (let s = 0; s < 4; s++) {
        const d = u * (0.25 + 1.5 * EASE.out(p)) * (0.35 + 0.65 * (s / 3))
        k = put(out, k, c.x + Math.cos(a) * d, c.y - u * 0.15 + Math.sin(a) * d * 0.8, u * 0.1 * L.glow * (1 - s * 0.15), (1 - p) ** 1.3 * (0.4 + s * 0.2), 0.5 + s * 0.15)
      }
    }
    return put(out, k, c.x, c.y - u * 0.15, u * 1.1 * L.glow * (1 - p), (1 - p) ** 2, 0.95)
  },
  pillar(out, L, p, c, u) {
    let k = 0
    const n = 36
    const h = 2.6 * EASE.out(Math.min(1, p * 1.5))
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1)
      const sway = Math.sin(i * 1.7 + p * 9 * (1 + L.wobble)) * u * 0.2 * (1 - s * 0.4)
      k = put(out, k, c.x + sway, c.y + u * 0.2 - u * h * s, u * (0.22 - s * 0.1) * L.glow, fade(p, 0.55) * (0.5 + 0.5 * (1 - s)), 0.35 + s * 0.5)
    }
    return k
  },
  crouch(out, L, p, c, u) {
    let k = 0
    const n = 30
    const r = u * (0.25 + 1.25 * EASE.out(p))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + L.spin * 0.2
      k = put(out, k, c.x + Math.cos(a) * r, c.y + u * 0.38 + Math.sin(a) * r * 0.3, u * 0.14 * L.glow, (1 - p) ** 1.2, 0.3)
    }
    for (let i = 0; i < 10; i++) {
      const a = rnd(L.seed, i) * TAU
      const d = r * 0.7 * rnd(L.seed, i + 5)
      k = put(out, k, c.x + Math.cos(a) * d, c.y + u * 0.3 - u * 0.9 * p * (0.4 + rnd(L.seed, i + 20)), u * 0.1, (1 - p) * 0.8, 0.2)
    }
    return k
  },
  static(out, L, p, c, u) {
    let k = 0
    const step = Math.floor(p * 14)
    for (let i = 0; i < L.n + 8; i++) {
      const a = rnd(L.seed + step, i) * TAU
      const d = u * (0.2 + 0.7 * rnd(L.seed + step, i + 40))
      k = put(out, k, c.x + Math.cos(a) * d, c.y - u * 0.2 + Math.sin(a) * d * 0.8, u * 0.12 * L.glow * (0.5 + rnd(L.seed + step, i + 90)), env(p, 0.1, 0.75) * (0.4 + 0.6 * rnd(L.seed + step, i + 7)), 0.7)
    }
    return k
  },
}

// ───────────── paths: from the user to the target ─────────────
function frame(ctx) {
  const dx = ctx.to.x - ctx.from.x
  const dy = ctx.to.y - ctx.from.y
  const len = Math.hypot(dx, dy) || 1
  return { dx, dy, len, ux: dx / len, uy: dy / len, px: -dy / len, py: dx / len }
}
const at = (ctx, f, t, lateral = 0, lift = 0) => ({ x: ctx.from.x + f.dx * t + f.px * lateral, y: ctx.from.y + f.dy * t + f.py * lateral - lift })

const PATH = {
  // a bright head dragging a tapered, wavering tail and shedding sparks
  comet(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    const tail = 0.28 + L.tail * 0.5
    let k = 0
    for (let i = 0; i < 60; i++) {
      const s = i / 59
      const q = at(ctx, f, Math.max(0, h - s * tail), Math.sin(s * 6 + p * 14 + L.seed) * u * 0.14 * s * L.wobble)
      k = put(out, k, q.x, q.y, (u * 0.3 * L.thick * L.glow * (1 - s) ** 0.8 + u * 0.04), (1 - s) ** 1.2 * fade(p, 0.88), 1 - s)
    }
    for (let i = 0; i < 12; i++) {
      const s = rnd(L.seed, i)
      const q = at(ctx, f, Math.max(0, h - s * tail * 1.1), (rnd(L.seed, i + 40) - 0.5) * u * 0.9 * s)
      k = put(out, k, q.x, q.y - s * u * 0.2 * p, u * 0.09 * L.glow, (1 - s) * fade(p, 0.88) * 0.9, 0.9)
    }
    const head = at(ctx, f, h)
    return put(out, k, head.x, head.y, u * 0.66 * L.thick * L.glow, fade(p, 0.88) * 0.7, 1)
  },
  // two strands twisting round each other, thick at the front
  helix(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    const t0 = Math.max(0, h - 0.35)
    let k = 0
    for (let w = 0; w < 2; w++) {
      for (let i = 0; i < 34; i++) {
        const s = i / 33
        const ang = s * L.turns * TAU * 0.8 + p * 10 + w * Math.PI
        const q = at(ctx, f, lerp(t0, h, s), Math.sin(ang) * u * 0.42 * L.thick)
        k = put(out, k, q.x, q.y, u * 0.2 * L.glow * (0.6 + 0.4 * Math.cos(ang)) * (0.4 + s), s ** 0.5 * fade(p, 0.88), 0.3 + s * 0.6)
      }
    }
    const head = at(ctx, f, h)
    return put(out, k, head.x, head.y, u * 0.5 * L.glow, fade(p, 0.88) * 0.6, 1)
  },
  // a broad sine ribbon with a thinner echo: streaks of colour like a brush stroke
  ribbon(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    const t0 = Math.max(0, h - 0.3 - L.tail * 0.3)
    let k = 0
    for (let i = 0; i < 50; i++) {
      const s = i / 49
      const q = at(ctx, f, lerp(t0, h, s), Math.sin(s * TAU * L.turns * 0.6 - p * 16) * u * 0.5 * L.wobble * (0.4 + s * 0.6))
      k = put(out, k, q.x, q.y, u * 0.22 * L.thick * L.glow * (0.5 + s * 0.6), s ** 0.6 * fade(p, 0.88), s * 0.7)
    }
    for (let i = 0; i < 30; i++) {
      const s = i / 29
      const q = at(ctx, f, lerp(t0, h, s), Math.sin(s * TAU * L.turns * 0.6 - p * 16 + Math.PI) * u * 0.34 * L.wobble * (0.4 + s * 0.6))
      k = put(out, k, q.x, q.y, u * 0.13 * L.glow * (0.5 + s), s * 0.8 * fade(p, 0.88), 0.9)
    }
    return k
  },
  beam(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    const t0 = Math.max(0, h - 0.18 - L.tail * 0.45)
    let k = 0
    const n = 56
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1)
      const t = lerp(t0, h, s)
      const lat = Math.sin(s * TAU * L.turns * 0.5 + p * 22) * L.wobble * u * 0.1 * L.thick
      const q = at(ctx, f, t, lat)
      k = put(out, k, q.x, q.y, u * 0.24 * L.thick * L.glow * (0.45 + 0.65 * Math.sin(s * Math.PI * 0.9 + 0.2)), s ** 0.5 * fade(p, 0.88), s)
    }
    const head = at(ctx, f, h)
    return put(out, k, head.x, head.y, u * 0.62 * L.thick * L.glow, fade(p, 0.88) * 0.65, 0.95)
  },
  spiral(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    const t0 = Math.max(0, h - 0.25 - L.tail * 0.5)
    let k = 0
    const n = 64
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1)
      const t = lerp(t0, h, s)
      const ang = s * L.turns * TAU + p * L.spin * TAU * 1.6 + (i % 2) * Math.PI
      const r = u * 0.34 * L.thick * (0.35 + 0.85 * s)
      const q = at(ctx, f, t + (Math.cos(ang) * r * 0.35) / f.len, Math.sin(ang) * r)
      k = put(out, k, q.x, q.y, u * 0.18 * L.glow * (0.7 + 0.3 * Math.cos(ang)) * (0.5 + s), s ** 0.6 * fade(p, 0.88), s * 0.8)
    }
    return k
  },
  bolt(out, L, p, ctx, u) {
    const f = frame(ctx)
    const flick = Math.floor(p * 16)
    const nodes = 6 + Math.floor(L.rays / 2)
    const reveal = clamp01(p / 0.3)
    const vis = Math.sin(clamp01(p) * Math.PI) ** 0.5
    const pts = []
    for (let m = 0; m <= nodes; m++) {
      const s = m / nodes
      pts.push(at(ctx, f, s, m === 0 || m === nodes ? 0 : (rnd(L.seed + flick, m) - 0.5) * u * 1.15 * L.thick * (0.5 + L.wobble)))
    }
    let k = 0
    const n = 64
    for (let i = 0; i < n; i++) {
      const s = (i / (n - 1)) * reveal
      const idx = Math.min(nodes - 1, Math.floor(s * nodes))
      const w = s * nodes - idx
      const a = pts[idx]
      const b = pts[idx + 1]
      const j = (rnd(L.seed + flick, i + 300) - 0.5) * u * 0.07
      k = put(out, k, lerp(a.x, b.x, w) + f.px * j, lerp(a.y, b.y, w) + f.py * j, u * 0.15 * L.glow * (0.6 + 0.5 * rnd(L.seed + flick, i)), vis * (0.55 + 0.45 * rnd(L.seed + flick, i + 5)), 0.85)
    }
    for (let b = 0; b < 3 && reveal > 0.4; b++) {
      const m = 1 + Math.floor(rnd(L.seed + flick, 600 + b) * (nodes - 1))
      const o = pts[m]
      const dir = (rnd(L.seed + flick, 700 + b) - 0.5) * 2
      for (let s = 1; s <= 4; s++) k = put(out, k, o.x + f.px * dir * u * 0.25 * s + f.ux * u * 0.12 * s, o.y + f.py * dir * u * 0.25 * s + f.uy * u * 0.12 * s, u * 0.09, vis * 0.6, 0.75)
    }
    return k
  },
  arc(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    let k = 0
    const n = 16
    for (let i = 0; i < n; i++) {
      const t = Math.max(0, h - i * (0.02 + L.tail * 0.03))
      const q = at(ctx, f, t, 0, Math.sin(t * Math.PI) * u * L.arc * 1.6)
      k = put(out, k, q.x + Math.sin(i * 2 + p * 12) * u * 0.03 * L.wobble, q.y, u * 0.34 * L.glow * (1 - (i / n) * 0.75), (1 - i / n) ** 1.2 * fade(p, 0.9), (1 - i / n) * 0.9)
    }
    return k
  },
  orbs(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    const count = 3 + Math.floor(L.n / 6)
    let k = 0
    for (let j = 0; j < count; j++) {
      const t = h - j * (0.1 + L.tail * 0.1)
      if (t < 0 || t > 1.02) continue
      const c = at(ctx, f, Math.min(1, t), Math.sin(p * 12 + j * 2.1) * u * 0.17 * L.wobble)
      const r = u * 0.34 * L.thick * L.glow * (1 - j * 0.1)
      k = put(out, k, c.x, c.y, r * 1.5, 0.45 * fade(p, 0.9), 0.5)
      k = put(out, k, c.x, c.y, r, fade(p, 0.9), 0.95)
      for (let s = 0; s < 3; s++) {
        const a = p * L.spin * TAU * 2 + (s / 3) * TAU + j
        k = put(out, k, c.x + Math.cos(a) * r * 1.1, c.y + Math.sin(a) * r * 1.1, r * 0.4, 0.8 * fade(p, 0.9), 0.4)
      }
    }
    return k
  },
  wave(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    let k = 0
    const m = 15
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < m; i++) {
        const x = (i / (m - 1) - 0.5) * 2
        const lat = x * u * 0.95 * L.thick
        const t = h - Math.abs(x) ** 2 * 0.07 - row * 0.05
        if (t < 0) continue
        const q = at(ctx, f, Math.min(1, t), lat + Math.sin(p * 14 + i) * u * 0.05 * L.wobble)
        k = put(out, k, q.x, q.y, u * (0.2 - row * 0.04) * L.glow, fade(p, 0.88) * (1 - row * 0.28) * (0.55 + 0.45 * (1 - Math.abs(x))), 0.3 + row * 0.2)
      }
    }
    return k
  },
  shards(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    const count = L.rays + 3
    let k = 0
    for (let j = 0; j < count; j++) {
      const spread = (j / (count - 1) - 0.5) * 2
      for (let s = 0; s < 3; s++) {
        const t = Math.max(0, h - s * 0.035)
        const lat = spread * u * 1.5 * L.arc * (1 - t) * (1 - t * 0.2)
        const q = at(ctx, f, t, lat, Math.sin(t * Math.PI) * u * 0.25 * spread)
        k = put(out, k, q.x, q.y, u * (0.19 - s * 0.045) * L.glow, fade(p, 0.9) * (1 - s * 0.3), 0.3 + s * 0.2)
      }
    }
    return k
  },
  rush(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.85))
    const t0 = Math.max(0, h - 0.2 - L.tail * 0.45)
    let k = 0
    for (let line = -1; line <= 1; line++) {
      for (let i = 0; i < 12; i++) {
        const s = i / 11
        const q = at(ctx, f, lerp(t0, h, s), line * u * 0.3 * L.thick + Math.sin(i + line) * u * 0.03)
        k = put(out, k, q.x, q.y, u * (line === 0 ? 0.22 : 0.12) * L.glow * (0.4 + s), s * fade(p, 0.9) * (line === 0 ? 1 : 0.65), s)
      }
    }
    const head = at(ctx, f, h)
    return put(out, k, head.x, head.y, u * 0.75 * L.glow, 0.5 * fade(p, 0.9), 0.95)
  },
  rain(out, L, p, ctx, u) {
    let k = 0
    const n = Math.min(44, L.n + 12)
    for (let i = 0; i < n; i++) {
      const x = ctx.to.x + (rnd(L.seed, i) - 0.5) * u * 2.4
      const delay = rnd(L.seed, i + 50) * 0.5
      const q = clamp01((p - delay) / 0.5)
      if (q <= 0) continue
      const y0 = ctx.to.y - u * (3.6 + rnd(L.seed, i + 90) * 2)
      const y = lerp(y0, ctx.to.y + u * (rnd(L.seed, i + 5) - 0.5) * 0.5, q ** 1.6)
      const a = fade(p, 0.82)
      k = put(out, k, x, y, u * 0.2 * L.glow, a * 0.95, 0.4)
      k = put(out, k, x, y - u * 0.3 * (1 - q * 0.5), u * 0.12 * L.glow, a * 0.55, 0.2)
    }
    return k
  },
  boomerang(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    let k = 0
    const n = 44
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1)
      const t = 1 - lerp(Math.max(0, h - 0.4 - L.tail * 0.3), h, s)
      const bulge = Math.sin(t * Math.PI) * u * L.arc * 0.9 * (rnd(L.seed, i) - 0.3)
      const q = at(ctx, f, t, bulge + Math.sin(i + p * 10) * u * 0.05)
      k = put(out, k, q.x, q.y, u * 0.16 * L.glow * (0.4 + 0.7 * s), s ** 0.7 * fade(p, 0.9), 0.3 + s * 0.4)
    }
    return k
  },
  swarm(out, L, p, ctx, u) {
    const f = frame(ctx)
    const h = EASE[L.ease](clamp01(p / 0.92))
    let k = 0
    const n = Math.min(72, L.n * 3)
    for (let i = 0; i < n; i++) {
      const r = rnd(L.seed, i)
      const t = h * 1.1 - r * 0.38
      if (t < 0 || t > 1.02) continue
      const q = at(ctx, f, Math.min(1, t), Math.sin(t * TAU * (1 + rnd(L.seed, i + 3) * 3) + r * TAU) * u * (0.15 + 0.7 * r) * L.wobble, Math.sin(t * Math.PI) * u * 0.25 * rnd(L.seed, i + 8))
      k = put(out, k, q.x, q.y, u * 0.11 * (0.6 + rnd(L.seed, i + 9)) * L.glow, fade(p, 0.9) * (0.5 + 0.5 * r), 0.2 + r * 0.5)
    }
    return k
  },
  none: () => 0,
}

// ───────────── impacts: at the target ─────────────
const IMPACT = {
  // layered petals opening from the target
  lotus(out, L, p, c, u) {
    let k = 0
    for (let l = 0; l < 3; l++) {
      const rr = u * (0.4 + 0.5 * l) * EASE.out(p)
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * TAU + (l * TAU) / 16 + L.spin * 0.1 * p
        for (let s = 0; s < 2; s++) {
          const d = rr * (0.6 + 0.4 * s)
          k = put(out, k, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.8, u * (0.28 - l * 0.05) * L.glow * (0.7 + 0.3 * s), (1 - p) ** 0.8 * (0.6 + 0.2 * l), 0.4 + 0.2 * l)
        }
      }
    }
    return put(out, k, c.x, c.y, u * 0.9 * (1 - p) ** 1.5, (1 - p) * 0.7, 1)
  },
  // long spikes shot out of the target
  starburst(out, L, p, c, u) {
    let k = 0
    const rays = L.rays + 4
    for (let j = 0; j < rays; j++) {
      const a = (j / rays) * TAU + L.seed * 0.0007
      const len = u * (0.9 + 0.9 * rnd(L.seed, j)) * EASE.out(p)
      for (let s = 0; s < 5; s++) {
        const d = len * (0.2 + 0.8 * (s / 4))
        k = put(out, k, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.85, u * 0.17 * L.glow * (1 - s * 0.16), (1 - p) ** 1.2 * (0.5 + s * 0.12), 0.5 + s * 0.12)
      }
    }
    return put(out, k, c.x, c.y, u * 1.2 * (1 - p) ** 2, (1 - p) ** 2, 1)
  },
  // three rings, one after another, flattened into the floor
  ripple(out, L, p, c, u) {
    let k = 0
    for (let r = 0; r < 3; r++) {
      const q = clamp01((p - r * 0.18) / 0.64)
      if (q <= 0) continue
      const R = u * (0.2 + 1.5 * EASE.out(q))
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU + r * 0.4
        k = put(out, k, c.x + Math.cos(a) * R, c.y + u * 0.2 + Math.sin(a) * R * 0.5, u * 0.15 * L.glow * (1 - r * 0.15), (1 - q) ** 1.1 * 0.9, 0.35 + 0.2 * r)
      }
    }
    return put(out, k, c.x, c.y, u * 0.7 * (1 - p) ** 2, (1 - p) ** 2 * 0.6, 1)
  },
  burst(out, L, p, c, u) {
    let k = 0
    const n = Math.min(60, L.n + 22)
    for (let i = 0; i < n; i++) {
      const a = rnd(L.seed, i) * TAU
      const d = u * (0.5 + 1.5 * rnd(L.seed, i + 1)) * EASE.out(p)
      k = put(out, k, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.85, u * 0.2 * L.glow * (1 - p) * (0.5 + rnd(L.seed, i + 2)), (1 - p) ** 1.1, 1 - p)
    }
    return put(out, k, c.x, c.y, u * 1.5 * L.glow * (1 - p), (1 - p) ** 2 * 0.9, 1)
  },
  ring(out, L, p, c, u) {
    let k = 0
    for (let layer = 0; layer < 2; layer++) {
      const q = clamp01((p - layer * 0.15) / (1 - layer * 0.15))
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * TAU + L.spin * q
        const r = u * (0.15 + (1.35 - layer * 0.35) * EASE.out(q))
        k = put(out, k, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.55, u * 0.13 * L.glow * (1 - q * 0.7), (1 - q) ** 1.1 * (layer ? 0.7 : 1), 0.5 + layer * 0.3)
      }
    }
    return put(out, k, c.x, c.y, u * 0.9 * (1 - p), (1 - p) ** 2 * 0.6, 1)
  },
  xslash(out, L, p, c, u) {
    let k = 0
    const reveal = clamp01(p * 3)
    for (let d = 0; d < 2; d++) {
      const ang = (d ? 1 : -1) * 0.78 + L.spin * 0.02
      for (let i = 0; i < 24; i++) {
        const s = i / 23
        if (s > reveal) continue
        const off = (s - 0.5) * 2 * u * 1.1
        const a = clamp01(1 - (p - 0.25) * 1.6)
        k = put(out, k, c.x + Math.cos(ang) * off, c.y + Math.sin(ang) * off, u * (0.1 + 0.12 * Math.sin(s * Math.PI)) * L.glow, a, 0.9)
      }
    }
    return put(out, k, c.x, c.y, u * 0.9 * (1 - p), (1 - p) ** 2 * 0.7, 1)
  },
  claw(out, L, p, c, u) {
    let k = 0
    for (let n = 0; n < 3; n++) {
      const start = n * 0.14
      const reveal = clamp01((p - start) * 3.2)
      const ang = 1.0 + L.spin * 0.02
      for (let i = 0; i < 16; i++) {
        const s = i / 15
        if (s > reveal) continue
        const off = (s - 0.5) * 2 * u * 1.0
        const side = (n - 1) * u * 0.42
        k = put(out, k, c.x + Math.cos(ang) * off - Math.sin(ang) * side, c.y + Math.sin(ang) * off + Math.cos(ang) * side, u * (0.07 + 0.1 * Math.sin(s * Math.PI)) * L.glow, clamp01(1 - (p - start - 0.2) * 2), 0.85)
      }
    }
    return k
  },
  fist(out, L, p, c, u) {
    let k = 0
    const rays = L.rays + 2
    for (let j = 0; j < rays; j++) {
      const a = (j / rays) * TAU + 0.3
      for (let s = 0; s < 3; s++) {
        const d = u * (0.2 + 0.9 * EASE.out(p)) * (0.4 + s * 0.3)
        k = put(out, k, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.9, u * 0.12 * L.glow * (1 - s * 0.2), (1 - p) ** 1.2, 0.9)
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU
      const r = u * 1.2 * EASE.out(p)
      k = put(out, k, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.7, u * 0.09, (1 - p) * 0.8, 0.6)
    }
    return put(out, k, c.x, c.y, u * 1.7 * L.glow * (1 - p) ** 1.5, (1 - p) ** 1.5, 1)
  },
  jaws(out, L, p, c, u) {
    let k = 0
    const close = EASE.in(clamp01(p * 2.2))
    const gap = u * 0.95 * (1 - close)
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < 9; i++) {
        const x = (i / 8 - 0.5) * u * 1.5
        const tooth = u * 0.16 * (1 - Math.abs(i / 8 - 0.5) * 1.2) * (i % 2 ? 1 : 0.6)
        for (let s = 0; s < 3; s++) k = put(out, k, c.x + x, c.y + side * (gap + 0.04 * u + s * tooth * 0.35 * -side * -1), u * 0.13 * L.glow, fade(p, 0.6), 0.9)
      }
    }
    if (p > 0.4) for (let i = 0; i < 10; i++) {
      const a = rnd(L.seed, i) * TAU
      const d = u * (0.3 + 0.8 * rnd(L.seed, i + 4)) * EASE.out((p - 0.4) / 0.6)
      k = put(out, k, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.7, u * 0.1, (1 - p) * 1.4, 0.8)
    }
    return k
  },
  quake(out, L, p, c, u) {
    let k = 0
    for (let layer = 0; layer < 2; layer++) {
      const q = clamp01((p - layer * 0.12) / (1 - layer * 0.12))
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU
        const r = u * (0.2 + (1.4 - layer * 0.4) * EASE.out(q))
        k = put(out, k, c.x + Math.cos(a) * r, c.y + u * 0.35 + Math.sin(a) * r * 0.28, u * 0.15 * L.glow, (1 - q) ** 1.2, 0.2)
      }
    }
    for (let i = 0; i < 14; i++) {
      const x = (rnd(L.seed, i) - 0.5) * u * 1.6
      const hgt = Math.sin(p * Math.PI) * u * (0.5 + 1.1 * rnd(L.seed, i + 1))
      k = put(out, k, c.x + x, c.y + u * 0.3 - hgt, u * 0.13, (1 - p) ** 0.8, 0.15)
    }
    return k
  },
  pillar(out, L, p, c, u) {
    let k = 0
    const n = 40
    const w = u * 0.34 * L.thick * (1 - p * 0.45)
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1)
      const x = (rnd(L.seed, i) - 0.5) * w * 2
      k = put(out, k, c.x + x, c.y + u * 0.3 - u * 3.8 * s, u * 0.2 * L.glow * (0.4 + (1 - Math.abs(x) / w) * 0.6), env(p, 0.1, 0.6) * (0.5 + 0.5 * (1 - s * 0.4)), 0.5 + (1 - Math.abs(x) / w) * 0.5)
    }
    return put(out, k, c.x, c.y, u * 1.2 * L.glow * Math.sin(p * Math.PI), 0.6 * Math.sin(p * Math.PI), 1)
  },
  bloom(out, L, p, c, u) {
    let k = 0
    const n = Math.min(50, L.n + 12)
    for (let i = 0; i < n; i++) {
      const a = rnd(L.seed, i) * TAU
      const d = u * (0.3 + 1.1 * rnd(L.seed, i + 1)) * EASE.out(p)
      k = put(out, k, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.7 + p * p * u * 0.55, u * 0.17 * L.glow * (0.5 + rnd(L.seed, i + 2)), (1 - p ** 1.5) * 0.95, 0.35 + 0.4 * rnd(L.seed, i + 3))
    }
    return k
  },
  implode(out, L, p, c, u) {
    let k = 0
    for (let i = 0; i < 30; i++) {
      const a = rnd(L.seed, i) * TAU
      const r0 = u * 1.7 * (0.5 + 0.5 * rnd(L.seed, i + 1))
      const r = r0 * (1 - EASE.in(Math.min(1, p / 0.8)))
      k = put(out, k, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.8, u * 0.16 * L.glow, p < 0.8 ? 0.9 : (1 - p) * 4, p)
    }
    return put(out, k, c.x, c.y, u * 1.8 * L.glow * clamp01((p - 0.7) / 0.3) * (1 - clamp01((p - 0.9) * 10) * 0.9), clamp01((p - 0.7) * 3) * (1 - p), 1)
  },
  // a hex-lattice dome closing over the user and holding: a barrier (Reflect, Light Screen, Protect…)
  dome(out, L, p, c, u) {
    let k = 0
    const grow = EASE.out(Math.min(1, p / 0.35))
    const a = env(p, 0.08, 0.78)
    const r = u * 0.95 * grow
    const cy = c.y + u * 0.25
    for (let i = 0; i < 34; i++) {
      const t = i / 33
      const ang = Math.PI + t * Math.PI
      const shimmer = 0.6 + 0.4 * Math.sin(p * 14 + i * 0.9)
      k = put(out, k, c.x + Math.cos(ang) * r, cy + Math.sin(ang) * r * 1.05, u * 0.12 * L.glow, a * shimmer, 0.75)
    }
    for (let j = 1; j <= 2; j++) {
      const rr = r * (j / 3)
      for (let i = 0; i < 12; i++) {
        const ang = Math.PI + (i / 11) * Math.PI
        k = put(out, k, c.x + Math.cos(ang) * r, cy + Math.sin(ang) * rr * 1.05 - (r - rr) * 0.15, u * 0.07, a * 0.55, 0.9)
      }
    }
    for (let i = 0; i < 7; i++) k = put(out, k, c.x + (i - 3) * r * 0.3, cy, u * 0.09, a * 0.5, 0.6)
    return k
  },
  // chevrons and sparks streaming upward through the user: a stat going up
  rise(out, L, p, c, u) {
    let k = 0
    for (let col = -1; col <= 1; col++) {
      for (let row = 0; row < 3; row++) {
        const q = (p * 1.6 + row / 3 + (col + 1) * 0.17) % 1
        const y = c.y + u * 0.55 - q * u * 1.9
        const x = c.x + col * u * 0.48
        const a = Math.sin(q * Math.PI) * fade(p, 0.8)
        for (let s = -2; s <= 2; s++) k = put(out, k, x + s * u * 0.07, y + Math.abs(s) * u * 0.07, u * 0.085, a, 0.6)
      }
    }
    for (let i = 0; i < 12; i++) {
      const q = (p + rnd(L.seed, i)) % 1
      k = put(out, k, c.x + (rnd(L.seed, i + 3) - 0.5) * u * 1.4, c.y + u * 0.5 - q * u * 1.7, u * 0.07, Math.sin(q * Math.PI) * 0.8 * fade(p, 0.8), 0.9)
    }
    return k
  },
  // the same chevrons sinking: a stat going down
  sink(out, L, p, c, u) {
    let k = 0
    for (let col = -1; col <= 1; col++) {
      for (let row = 0; row < 3; row++) {
        const q = (p * 1.4 + row / 3 + (col + 1) * 0.17) % 1
        const y = c.y - u * 1.1 + q * u * 1.7
        const x = c.x + col * u * 0.48
        const a = Math.sin(q * Math.PI) * fade(p, 0.8)
        for (let s = -2; s <= 2; s++) k = put(out, k, x + s * u * 0.07, y - Math.abs(s) * u * 0.07, u * 0.085, a, 0.3)
      }
    }
    return k
  },
  // green crosses and motes drifting up out of the user: HP coming back
  mend(out, L, p, c, u) {
    let k = 0
    for (let i = 0; i < 6; i++) {
      const q = (p * 1.2 + i / 6) % 1
      const x = c.x + (rnd(L.seed, i) - 0.5) * u * 1.3
      const y = c.y + u * 0.4 - q * u * 1.6
      const a = Math.sin(q * Math.PI) * fade(p, 0.82)
      const s = u * 0.075
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) k = put(out, k, x + dx * s * 1.2, y + dy * s * 1.2, s * 1.15, a, 0.85)
    }
    for (let i = 0; i < 24; i++) {
      const ang = rnd(L.seed, i + 9) * TAU
      const r = u * (0.35 + 0.6 * rnd(L.seed, i + 4)) * (1 - p * 0.4)
      k = put(out, k, c.x + Math.cos(ang) * r, c.y + u * 0.2 + Math.sin(ang) * r * 0.35 - p * u * 0.8, u * 0.06, env(p, 0.15, 0.7) * 0.8, 0.7)
    }
    return k
  },
  glitter(out, L, p, c, u) {
    let k = 0
    for (let i = 0; i < 26; i++) {
      const a = rnd(L.seed, i) * TAU
      const d = u * 1.15 * Math.sqrt(rnd(L.seed, i + 1))
      const tw = Math.max(0, Math.sin(p * TAU * (1 + 2 * rnd(L.seed, i + 2)) + rnd(L.seed, i + 3) * TAU))
      k = put(out, k, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d * 0.8 - p * u * 0.45, u * 0.15 * L.glow * (0.5 + rnd(L.seed, i + 4)) * (0.5 + 0.5 * tw), tw * (1 - p ** 2), 0.85)
    }
    return k
  },
  shatter(out, L, p, c, u) {
    let k = 0
    const n = Math.min(50, L.n + 10)
    for (let i = 0; i < n; i++) {
      const a = rnd(L.seed, i) * TAU
      const sp = u * (0.5 + 1.3 * rnd(L.seed, i + 1))
      k = put(out, k, c.x + Math.cos(a) * sp * EASE.out(p), c.y + Math.sin(a) * sp * EASE.out(p) * 0.8 + p * p * u * 0.9, u * 0.17 * L.glow * (0.5 + rnd(L.seed, i + 2)), (1 - p) ** 0.9, 0.5)
    }
    return put(out, k, c.x, c.y, u * 1.3 * (1 - p) ** 2, (1 - p) ** 2 * 0.8, 1)
  },
}

// ───────────── sprite shapes ─────────────
// ids match the fragment shader in ui/AttackFx.tsx
export const SHAPE = { disc: 0, spark: 1, shard: 2, ring: 3, crescent: 4, drop: 5, leaf: 6, flame: 7, flake: 8, streak: 9, heart: 10, cross: 11, petal: 12 }
/** The three sprites each type draws with; a move takes two of them by its seed, so moves of one type still differ. */
export const TYPE_SHAPES = {
  fire: ['flame', 'spark', 'disc'], water: ['drop', 'ring', 'disc'], ice: ['flake', 'shard', 'spark'], electric: ['spark', 'streak', 'disc'],
  grass: ['leaf', 'petal', 'disc'], poison: ['drop', 'ring', 'disc'], ground: ['shard', 'disc', 'shard'], rock: ['shard', 'disc', 'cross'],
  flying: ['streak', 'leaf', 'spark'], psychic: ['ring', 'spark', 'crescent'], bug: ['disc', 'drop', 'spark'], ghost: ['crescent', 'flame', 'ring'],
  dragon: ['flame', 'shard', 'spark'], dark: ['crescent', 'shard', 'ring'], steel: ['shard', 'cross', 'spark'], fairy: ['heart', 'spark', 'petal'],
  fighting: ['spark', 'shard', 'cross'], normal: ['disc', 'spark', 'ring'],
}
/** How much of a type's light adds up instead of covering (0 = paint, 1 = pure glow). */
export const GLOW_ADD = { fire: 0.85, electric: 0.9, psychic: 0.7, fairy: 0.7, ghost: 0.6, dragon: 0.75, ice: 0.4, water: 0.35, steel: 0.3, dark: 0.35 }

/** Gives every written particle its sprite and its angle: along the path on a trail, outward from the centre elsewhere. */
function styleParticles(out, n, look, phase, ctx) {
  const names = TYPE_SHAPES[look.type] ?? TYPE_SHAPES.normal
  const prim = SHAPE[names[look.seed % 3]]
  const sec = SHAPE[names[(look.seed >> 3) % 3]]
  const c = phase === 'impact' ? ctx.to : ctx.from
  for (let i = 0; i < n; i++) {
    const x = out.pos[i * 2]
    const y = out.pos[i * 2 + 1]
    if (phase === 'travel') {
      const j = i + 1 < n ? i + 1 : i - 1
      const dx = (out.pos[j * 2] - x) * (j > i ? 1 : -1)
      const dy = (out.pos[j * 2 + 1] - y) * (j > i ? 1 : -1)
      out.rot[i] = Math.hypot(dx, dy) > 0.4 && Math.hypot(dx, dy) < ctx.unit * 0.9 ? Math.atan2(dy, dx) : rnd(look.seed, i + 300) * TAU
    } else out.rot[i] = Math.atan2(y - c.y, x - c.x)
    out.shape[i] = i % 5 === 0 ? sec : i % 11 === 4 ? SHAPE.spark : prim
  }
}

/** Writes the particles of one phase; returns how many. */
export function fillParticles(out, look, phase, p, ctx) {
  const u = ctx.unit
  const n = phase === 'cast' ? (CAST[look.cast] ?? CAST.gather)(out, look, p, ctx.from, u) : phase === 'travel' ? (PATH[look.path] ?? PATH.none)(out, look, p, ctx, u) : (IMPACT[look.impact] ?? IMPACT.burst)(out, look, p, ctx.to, u)
  styleParticles(out, n, look, phase, ctx)
  return n
}
