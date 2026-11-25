import { createQuadPool, hexRgb, toWorld } from './common.mjs'

const FRAG = `
  uniform sampler2D uAtlas;
  uniform float uHasAtlas;
  varying vec2 vLocal;
  varying vec2 vUv;
  varying vec4 vColor;
  void main() {
    vec4 tex = uHasAtlas > 0.5 ? texture2D(uAtlas, vUv) : vec4(1.0, 1.0, 1.0, 1.0 - smoothstep(0.2, 0.5, length(vLocal)));
    if (tex.a <= 0.01) discard;
    vec3 rgb = mix(tex.rgb, tex.rgb * vColor.rgb, 0.5);
    gl_FragColor = vec4(rgb, tex.a * vColor.a);
  }
`
const FULL_UV = { u0: 0, v0: 0, u1: 1, v1: 1 }

/** Persistent ground decals (scorch, frost, crack, puddle, web, grass, rune-floor) drawn on the under layer. */
export function createDecal(THREE, stage) {
  const pool = createQuadPool(THREE, stage.scenes.under, 32, FRAG, {
    uniforms: { uAtlas: { value: stage.atlas?.texture ?? null }, uHasAtlas: { value: stage.atlas?.texture ? 1 : 0 } },
    blending: THREE.NormalBlending,
  })

  return {
    draw(jobs, _clocks, { quality = 'high', layer = 'under', size = stage.size } = {}) {
      if (layer !== 'under' || quality === 'low') { pool.commit(0); return }
      const hasAtlas = Boolean(stage.atlas?.texture)
      if (pool.mesh.material.uniforms?.uAtlas) {
        pool.mesh.material.uniforms.uAtlas.value = stage.atlas?.texture ?? null
        pool.mesh.material.uniforms.uHasAtlas.value = hasAtlas ? 1 : 0
      }
      let n = 0
      for (const job of jobs) {
        if (n >= 32) break
        const p = job.params ?? {}
        const cell = p.cell ?? { x: 0, y: 0, w: 68, h: 68 }
        const at = toWorld(cell, size)
        const rgb = hexRgb(p.color, [1, 1, 1])
        const alpha = Math.max(0, 1 - (p.age ?? 0)) * 0.82
        if (alpha <= 0.01) continue
        let uvRect = FULL_UV
        if (hasAtlas && p.frame) try { uvRect = stage.atlas.uv(p.frame, 0) } catch { uvRect = FULL_UV }
        pool.write(n++, at.x, at.y, cell.w ?? 68, cell.h ?? 68, p.rot ?? 0, uvRect, [...rgb, alpha])
      }
      pool.commit(n)
    },
    dispose() { pool.dispose() },
  }
}
