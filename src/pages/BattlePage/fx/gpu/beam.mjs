import { createQuadPool, hexRgb, jobProgress, toWorld } from './common.mjs'

const FRAG = `
  uniform float uTime;
  varying vec2 vLocal;
  varying vec4 vColor;
  varying vec4 vExtra;
  void main() {
    float x = vLocal.x + 0.5;
    float y = abs(vLocal.y) * 2.0;
    float wave = sin(x * 26.0 - uTime * 28.0) * 0.08 * vExtra.w + sin(x * 54.0 + uTime * 19.0) * 0.05 * vExtra.w;
    float d = clamp(y + wave, 0.0, 1.5);
    float shell = 1.0 - smoothstep(0.28, 0.96, d);
    float core = 1.0 - smoothstep(0.0, 0.34, d);
    float ends = smoothstep(0.0, 0.08, x) * smoothstep(1.0, 0.92, x);
    vec3 rgb = mix(vColor.rgb, vec3(vExtra.rgb), core);
    float a = shell * ends * vColor.a;
    if (a <= 0.01) discard;
    gl_FragColor = vec4(rgb * (1.0 + core * 0.9), a);
  }
`
const FULL_UV = { u0: 0, v0: 0, u1: 1, v1: 1 }

/** Continuous energy beam (Hyper Beam, Ice Beam, Flamethrower core) in one instanced draw call per layer. */
export function createBeam(THREE, stage) {
  const make = (scene) => createQuadPool(THREE, scene, 32, FRAG, { uniforms: { uTime: { value: 0 } }, blending: THREE.AdditiveBlending })
  const pools = { under: make(stage.scenes.under), over: make(stage.scenes.over) }

  return {
    draw(jobs, clocks, { layer = 'over', size = stage.size } = {}) {
      const pool = pools[layer]
      if (!pool) return
      if (pool.mesh.material.uniforms?.uTime) pool.mesh.material.uniforms.uTime.value = clocks?.beat ?? 0
      let n = 0
      for (const job of jobs) {
        const p = job.params ?? {}
        const t = jobProgress(job, clocks)
        const from = toWorld(p.from, size)
        const to = toWorld(p.to, size)
        const grow = Math.min(1, t / 0.18)
        const fade = t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1
        const ex = from.x + (to.x - from.x) * grow
        const ey = from.y + (to.y - from.y) * grow
        const len = Math.max(4, Math.hypot(ex - from.x, ey - from.y))
        const ang = Math.atan2(ey - from.y, ex - from.x)
        const pulse = 0.88 + 0.16 * Math.sin(t * 40)
        const shell = hexRgb(p.shell ?? p.color, [0.5, 0.9, 1])
        const core = hexRgb(p.core, [1, 1, 1])
        pool.write(n++, (from.x + ex) * 0.5, (from.y + ey) * 0.5, len, (p.width ?? 28) * pulse * fade, ang, FULL_UV, [...shell, fade], [...core, p.noise ?? 1])
      }
      pool.commit(n)
    },
    dispose() { pools.under.dispose(); pools.over.dispose() },
  }
}
