import { createQuadPool, hexRgb, jobProgress, toWorld } from './common.mjs'

const FRAG = `
  uniform sampler2D uAtlas;
  uniform float uHasAtlas;
  varying vec2 vLocal;
  varying vec2 vUv;
  varying vec4 vColor;
  void main() {
    float r = length(vLocal) * 2.0;
    float halo = exp(-r * r * 2.6);
    float core = exp(-r * r * 7.5);
    vec4 tex = uHasAtlas > 0.5 ? texture2D(uAtlas, vUv) : vec4(1.0, 1.0, 1.0, halo);
    float mask = clamp(tex.a * 0.75 + halo * 0.65, 0.0, 1.0) * smoothstep(1.0, 0.72, r);
    if (mask <= 0.01) discard;
    vec3 rgb = mix(tex.rgb * vColor.rgb * 1.45, vec3(1.0, 0.98, 0.9), core * 0.85);
    gl_FragColor = vec4(rgb * 1.25, mask * vColor.a);
  }
`
const FULL_UV = { u0: 0, v0: 0, u1: 1, v1: 1 }

/** Flipbook sprite animation (fire-loop, smoke-puff, explode, water-burst) from the procedural atlas. */
export function createFlipbook(THREE, stage) {
  const make = (scene) => createQuadPool(THREE, scene, 128, FRAG, {
    uniforms: { uAtlas: { value: stage.atlas?.texture ?? null }, uHasAtlas: { value: stage.atlas?.texture ? 1 : 0 } },
    blending: THREE.NormalBlending,
  })
  const pools = { under: make(stage.scenes.under), over: make(stage.scenes.over) }

  return {
    draw(jobs, clocks, { layer = 'over', size = stage.size } = {}) {
      const pool = pools[layer]
      if (!pool) return
      const hasAtlas = Boolean(stage.atlas?.texture)
      if (pool.mesh.material.uniforms?.uAtlas) {
        pool.mesh.material.uniforms.uAtlas.value = stage.atlas?.texture ?? null
        pool.mesh.material.uniforms.uHasAtlas.value = hasAtlas ? 1 : 0
      }
      let n = 0
      for (const job of jobs) {
        const p = job.params ?? {}
        const t = jobProgress(job, clocks)
        const dur = Math.max(0.05, (job.t1 ?? 1) - (job.t0 ?? 0))
        const at = toWorld(p.at ?? p.to ?? p.from, size)
        const frameIdx = Math.floor(t * dur * (p.fps ?? 24))
        let uvRect = FULL_UV
        if (hasAtlas && p.frame) try { uvRect = stage.atlas.uv(p.frame, frameIdx) } catch { uvRect = FULL_UV }
        const rgb = hexRgb(p.color, [1, 1, 1])
        const sz = (p.size ?? 88) * (0.85 + 0.3 * Math.sin(t * Math.PI))
        const alpha = Math.sin(Math.min(1, t / 0.15) * Math.PI * 0.5) * (1 - Math.max(0, t - 0.72) / 0.28)
        pool.write(n++, at.x, at.y, sz, sz, p.rot ?? 0, uvRect, [...rgb, alpha])
      }
      pool.commit(n)
    },
    dispose() { pools.under.dispose(); pools.over.dispose() },
  }
}
