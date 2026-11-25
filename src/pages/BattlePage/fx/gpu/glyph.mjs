import { createQuadPool, hexRgb, jobProgress, toWorld } from './common.mjs'

const FRAG = `
  uniform sampler2D uAtlas;
  uniform float uHasAtlas;
  varying vec2 vLocal;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec4 vExtra;
  void main() {
    float r = length(vLocal) * 2.0;
    float ring = 1.0 - smoothstep(0.03, 0.09, abs(r - 0.86));
    float inner = (1.0 - smoothstep(0.02, 0.06, abs(r - 0.56))) * vExtra.x;
    vec4 tex = uHasAtlas > 0.5 ? texture2D(uAtlas, vUv) : vec4(0.0);
    float mask = max(max(ring, inner), tex.a * 0.9);
    if (mask <= 0.01) discard;
    vec3 rgb = mix(vColor.rgb, vec3(1.0), ring * 0.55 + tex.a * 0.35);
    gl_FragColor = vec4(rgb * 1.25, mask * vColor.a);
  }
`
const FULL_UV = { u0: 0, v0: 0, u1: 1, v1: 1 }

/** Rotating magic circles, rune rings, and stamped stat emblems (1 draw call per layer). */
export function createGlyph(THREE, stage) {
  const make = (scene) => createQuadPool(THREE, scene, 256, FRAG, {
    uniforms: { uAtlas: { value: stage.atlas?.texture ?? null }, uHasAtlas: { value: stage.atlas?.texture ? 1 : 0 } },
    blending: THREE.AdditiveBlending,
  })
  const pools = { under: make(stage.scenes.under), over: make(stage.scenes.over) }

  return {
    draw(jobs, clocks, { layer = 'under', size = stage.size } = {}) {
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
        const now = job.clock === 'wall' ? (clocks?.wall ?? 0) : (clocks?.beat ?? 0)
        const at = toWorld(p.at ?? p.from ?? p.to, size)
        const rgb = hexRgb(p.color, [1, 0.85, 0.4])
        const rings = Math.max(1, Math.min(3, p.rings ?? 1))
        const baseR = (p.radius ?? 44) * 2
        const spin = p.spin ?? 1.5
        const fade = job.clock === 'wall' ? (p.alpha ?? 0.85) : Math.sin(Math.min(1, t / 0.2) * Math.PI * 0.5) * (1 - Math.max(0, t - 0.72) / 0.28)
        let uvRect = FULL_UV
        if (hasAtlas && p.frame) try { uvRect = stage.atlas.uv(p.frame, 0) } catch { uvRect = FULL_UV }
        for (let k = 0; k < rings && n < 128; k++) {
          const scale = 1 - k * 0.26
          const dir = k % 2 === 0 ? 1 : -1
          const squashed = p.flat ? 0.55 : 1
          pool.write(n++, at.x, at.y, baseR * scale, baseR * scale * squashed, now * spin * dir, uvRect, [...rgb, fade * (1 - k * 0.18)], [rings > 1 ? 0.85 : 0, 0, 0, 0])
        }
      }
      pool.commit(n)
    },
    dispose() { pools.under.dispose(); pools.over.dispose() },
  }
}
