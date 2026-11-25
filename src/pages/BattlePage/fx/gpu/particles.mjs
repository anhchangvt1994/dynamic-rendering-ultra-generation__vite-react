import { MAX_PARTICLES, QUALITY_SCALE, clamp01, createQuadPool, hash, hexRgb, jobProgress, lerp, toWorld } from './common.mjs'

const FRAG = `
  uniform sampler2D uAtlas;
  uniform float uHasAtlas;
  varying vec2 vLocal;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec4 vExtra;
  void main() {
    vec4 tex = uHasAtlas > 0.5 ? texture2D(uAtlas, vUv) : vec4(1.0);
    float radial = 1.0 - smoothstep(0.18, 0.5, length(vLocal));
    float mask = uHasAtlas > 0.5 ? tex.a : radial;
    if (mask <= 0.01) discard;
    float hot = clamp(vExtra.x, 0.0, 1.0);
    vec3 base = mix(vColor.rgb, mix(vColor.rgb, vec3(1.0), 0.72), hot);
    vec3 rgb = uHasAtlas > 0.5 ? mix(base, tex.rgb * base * 1.45, 0.65) : base;
    float alpha = mask * vColor.a;
    // premultiply-like glow boost when vExtra.y (additive hint) is set
    gl_FragColor = vec4(rgb * (1.0 + vExtra.y * 0.65), alpha * (1.0 - vExtra.y * 0.35));
  }
`

const FULL_UV = { u0: 0, v0: 0, u1: 1, v1: 1 }

/**
 * Instanced GPU particle primitive: atlas-textured, velocity-stretched, gravity/drag physics, capped at 4000 live.
 * One draw call per layer (under / over).
 */
export function createParticles(THREE, stage) {
  const cap = Math.floor(MAX_PARTICLES / 2)
  const make = (scene) => createQuadPool(THREE, scene, cap, FRAG, {
    uniforms: { uAtlas: { value: stage.atlas?.texture ?? null }, uHasAtlas: { value: stage.atlas?.texture ? 1 : 0 } },
    blending: THREE.NormalBlending,
  })
  const pools = { under: make(stage.scenes.under), over: make(stage.scenes.over) }

  return {
    draw(jobs, clocks, { quality = 'high', layer = 'over', size = stage.size } = {}) {
      const pool = pools[layer]
      if (!pool) return
      const scale = QUALITY_SCALE[quality] ?? 1
      const hasAtlas = Boolean(stage.atlas?.texture)
      if (pool.mesh.material.uniforms?.uAtlas) {
        pool.mesh.material.uniforms.uAtlas.value = stage.atlas?.texture ?? null
        pool.mesh.material.uniforms.uHasAtlas.value = hasAtlas ? 1 : 0
      }
      let n = 0
      for (const job of jobs) {
        const p = job.params ?? {}
        const progress = jobProgress(job, clocks)
        const dur = Math.max(0.05, (job.t1 ?? 1) - (job.t0 ?? 0))
        const count = Math.max(1, Math.round((p.count ?? 24) * scale))
        const from = toWorld(p.from ?? p.at, size)
        const to = toWorld(p.to ?? p.from ?? p.at, size)
        const colA = hexRgb(p.color, [1, 0.6, 0.2])
        const colB = hexRgb(p.accent, [1, 0.95, 0.7])
        const [s0, s1] = p.size ?? [10, 22]
        const [l0, l1] = p.life ?? [0.25, 0.65]
        const spread = p.spread ?? 24
        const speed = p.speed ?? 80
        const gravity = p.gravity ?? 0
        const drag = p.drag ?? 0.92
        const stretch = p.stretch ?? 1
        const add = p.additive ? 1 : 0
        const seed = p.seed ?? 1
        let uvRect = FULL_UV
        if (hasAtlas && p.frame) try { uvRect = stage.atlas.uv(p.frame, 0) } catch { uvRect = FULL_UV }
        const dirAngle = Math.atan2(to.y - from.y, to.x - from.x)
        const travelDist = Math.hypot(to.x - from.x, to.y - from.y)

        for (let i = 0; i < count && n < cap; i++) {
          const r1 = hash(seed * 97 + i, 1)
          const r2 = hash(seed * 97 + i, 2)
          const r3 = hash(seed * 97 + i, 3)
          const r4 = hash(seed * 97 + i, 4)
          const life = lerp(l0, l1, r1)
          const birth = r2 * Math.max(0.01, dur - life * 0.5)
          const age = progress * dur - birth
          if (age < 0 || age > life) continue
          const u = clamp01(age / life)
          const angle = travelDist > 4 ? dirAngle + (r3 - 0.5) * 1.1 : r3 * Math.PI * 2
          const v = speed * (0.45 + 0.85 * r4) * (drag ** (age * 10))
          const emitT = travelDist > 4 ? clamp01(birth / dur) : 0
          const ox = lerp(from.x, to.x, emitT) + (r1 - 0.5) * spread
          const oy = lerp(from.y, to.y, emitT) + (r4 - 0.5) * spread
          const vx = Math.cos(angle) * v
          const vy = Math.sin(angle) * v - gravity * age
          const x = ox + vx * age
          const y = oy + Math.sin(angle) * v * age - 0.5 * gravity * age * age
          const sz = lerp(s0, s1, r2) * (0.4 + 0.8 * Math.sin(u * Math.PI))
          const alpha = Math.sin(u * Math.PI) * (1 - u * 0.35)
          const mixCol = [lerp(colB[0], colA[0], u), lerp(colB[1], colA[1], u), lerp(colB[2], colA[2], u), alpha]
          const rot = stretch > 1.05 ? Math.atan2(vy, vx) : r3 * Math.PI * 2 + age * (r1 - 0.5) * 6
          pool.write(n++, x, y, sz * Math.max(1, stretch), sz, rot, uvRect, mixCol, [1 - u, add, 0, 0])
        }
      }
      pool.commit(n)
    },
    particleCount() { return pools.under.count() + pools.over.count() },
    dispose() { pools.under.dispose(); pools.over.dispose() },
  }
}
