import { QUALITY_SCALE, createQuadPool, hash, hexRgb, jobProgress, toWorld } from './common.mjs'

const KIND_COLOR = { ice: '#88e7ff', rock: '#9f8764', metal: '#cbd5e1', glass: '#e2f4ff' }
const KIND_SPEC = { ice: 0.9, rock: 0.25, metal: 1.0, glass: 0.95 }

const FRAG = `
  varying vec2 vLocal;
  varying vec4 vColor;
  varying vec4 vExtra;
  void main() {
    // faceted diamond/crystal silhouette with crisp specular edge
    vec2 q = vLocal * 2.0;
    float d = abs(q.x) * 1.35 + abs(q.y) * 0.95 - 0.85;
    if (d > 0.0) discard;
    float facet = step(0.0, q.x * 0.8 - q.y * 0.5);
    float rim = smoothstep(-0.18, 0.0, d);
    vec3 rgb = vColor.rgb * (0.72 + 0.35 * facet) + vec3(1.0) * rim * vExtra.x;
    gl_FragColor = vec4(rgb, vColor.a);
  }
`
const FULL_UV = { u0: 0, v0: 0, u1: 1, v1: 1 }

/** Instanced tumbling shards (ice crystals, boulders, steel sparks, shattered glass), 1 draw call per layer. */
export function createShards(THREE, stage) {
  const make = (scene) => createQuadPool(THREE, scene, 512, FRAG, { blending: THREE.NormalBlending })
  const pools = { under: make(stage.scenes.under), over: make(stage.scenes.over) }

  return {
    draw(jobs, clocks, { quality = 'high', layer = 'over', size = stage.size } = {}) {
      const pool = pools[layer]
      if (!pool) return
      const qScale = QUALITY_SCALE[quality] ?? 1
      let n = 0
      for (const job of jobs) {
        const p = job.params ?? {}
        const t = jobProgress(job, clocks)
        const dur = Math.max(0.1, (job.t1 ?? 1) - (job.t0 ?? 0))
        const age = t * dur
        const at = toWorld(p.at ?? p.to ?? p.from, size)
        const kind = p.kind ?? 'ice'
        const rgb = hexRgb(p.color ?? KIND_COLOR[kind], [0.7, 0.9, 1])
        const spec = KIND_SPEC[kind] ?? 0.6
        const count = Math.max(2, Math.round((p.count ?? 14) * qScale))
        const burst = p.burst ?? 110
        const gravity = p.gravity ?? 220
        const seed = p.seed ?? 1
        const alpha = 1 - Math.max(0, t - 0.65) / 0.35
        for (let i = 0; i < count && n < 512; i++) {
          const r1 = hash(seed * 41 + i, 1)
          const r2 = hash(seed * 41 + i, 2)
          const r3 = hash(seed * 41 + i, 3)
          const ang = r1 * Math.PI * 2
          const spd = burst * (0.4 + 0.8 * r2)
          const x = at.x + Math.cos(ang) * spd * age
          const y = at.y + Math.sin(ang) * spd * age - 0.5 * gravity * age * age
          const sz = (10 + r3 * 16) * (1 - t * 0.25)
          const rot = r1 * 6.28 + age * (r2 - 0.5) * 14
          pool.write(n++, x, y, sz * (0.65 + r3 * 0.5), sz, rot, FULL_UV, [...rgb, alpha], [spec, 0, 0, 0])
        }
      }
      pool.commit(n)
    },
    dispose() { pools.under.dispose(); pools.over.dispose() },
  }
}
