import { createQuadPool, hash, hexRgb, jobProgress, toWorld } from './common.mjs'

/**
 * Pure procedural branching lightning bolt from `from` to `to`.
 * Main trunk is continuous (`seg[i].a === seg[i-1].b`); every side branch stays ≤ 30% of main length.
 */
export function boltSegments(from, to, seed = 1, depth = 3) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const mainLen = Math.max(1, Math.hypot(dx, dy))
  const nx = -dy / mainLen
  const ny = dx / mainLen
  let pts = [{ ...from }, { ...to }]
  const subdiv = Math.max(2, Math.min(4, depth + 1))
  let amp = Math.min(mainLen * 0.16, 48)
  for (let d = 0; d < subdiv; d++) {
    const next = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1]
      const jitter = (hash(seed * 31 + d * 97 + i, 5) - 0.5) * 2 * amp
      next.push({ x: (a.x + b.x) * 0.5 + nx * jitter, y: (a.y + b.y) * 0.5 + ny * jitter })
      next.push(b)
    }
    pts = next
    amp *= 0.52
  }
  const out = []
  for (let i = 0; i < pts.length - 1; i++) out.push({ a: pts[i], b: pts[i + 1], branch: 0, width: 1 })
  const branchCount = Math.max(0, Math.min(6, depth))
  const maxBranch = mainLen * 0.28
  for (let k = 0; k < branchCount; k++) {
    const idx = 1 + Math.floor(hash(seed * 53 + k, 11) * Math.max(1, pts.length - 2))
    const origin = pts[Math.min(idx, pts.length - 2)]
    const baseAngle = Math.atan2(dy, dx) + (hash(seed * 53 + k, 12) > 0.5 ? 1 : -1) * (0.45 + hash(seed * 53 + k, 13) * 0.55)
    const segLen = maxBranch * (0.45 + 0.5 * hash(seed * 53 + k, 14))
    const mid = { x: origin.x + Math.cos(baseAngle) * segLen * 0.55, y: origin.y + Math.sin(baseAngle) * segLen * 0.55 }
    const tipAngle = baseAngle + (hash(seed * 53 + k, 15) - 0.5) * 0.7
    const tip = { x: mid.x + Math.cos(tipAngle) * segLen * 0.45, y: mid.y + Math.sin(tipAngle) * segLen * 0.45 }
    out.push({ a: origin, b: mid, branch: k + 1, width: 0.58 })
    out.push({ a: mid, b: tip, branch: k + 1, width: 0.35 })
  }
  return out
}

const FRAG = `
  varying vec2 vLocal;
  varying vec4 vColor;
  void main() {
    float d = abs(vLocal.y) * 2.0;
    float halo = 1.0 - smoothstep(0.18, 1.0, d);
    float core = 1.0 - smoothstep(0.0, 0.36, d);
    vec3 rgb = mix(vColor.rgb, vec3(1.0), core);
    float a = halo * vColor.a;
    if (a <= 0.01) discard;
    gl_FragColor = vec4(rgb * 1.4, a);
  }
`
const FULL_UV = { u0: 0, v0: 0, u1: 1, v1: 1 }

/** Procedural flickering lightning bolt primitive (1 instanced draw call per layer). */
export function createBolt(THREE, stage) {
  const make = (scene) => createQuadPool(THREE, scene, 512, FRAG, { blending: THREE.AdditiveBlending })
  const pools = { under: make(stage.scenes.under), over: make(stage.scenes.over) }

  return {
    draw(jobs, clocks, { layer = 'over', size = stage.size } = {}) {
      const pool = pools[layer]
      if (!pool) return
      let n = 0
      for (const job of jobs) {
        const p = job.params ?? {}
        const t = jobProgress(job, clocks)
        const flick = p.flicker ? Math.floor(t * 14) : 0
        const segs = boltSegments(p.from ?? { x: 0, y: 0 }, p.to ?? { x: 100, y: 0 }, (p.seed ?? 1) + flick * 17, p.branches ?? 3)
        const rgb = hexRgb(p.color, [1, 0.92, 0.35])
        const alpha = (1 - Math.max(0, t - 0.65) / 0.35) * (0.75 + 0.25 * hash(flick, p.seed ?? 1))
        const baseW = p.width ?? 14
        for (const seg of segs) {
          if (n >= 512) break
          const a = toWorld(seg.a, size), b = toWorld(seg.b, size)
          const len = Math.max(2, Math.hypot(b.x - a.x, b.y - a.y))
          pool.write(n++, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, len + 2, baseW * seg.width, Math.atan2(b.y - a.y, b.x - a.x), FULL_UV, [...rgb, alpha])
        }
      }
      pool.commit(n)
    },
    dispose() { pools.under.dispose(); pools.over.dispose() },
  }
}
