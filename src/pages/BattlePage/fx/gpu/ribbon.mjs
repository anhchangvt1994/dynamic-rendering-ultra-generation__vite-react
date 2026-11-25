import { clamp01, hexRgb, jobProgress, lerp, toWorld } from './common.mjs'

/**
 * Pure ribbon spine points in CSS pixel space: `{ x, y, w, u }[]`.
 * Width tapers cleanly to 0 at the tail (`u = 0`) and swells toward the leading head (`u = 1`).
 */
export function ribbonPoints(path, t, width, from = { x: 0, y: 0 }, to = { x: 200, y: 0 }, steps = 16) {
  const head = clamp01(t)
  const tail = Math.max(0, head - 0.55)
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.max(1, Math.hypot(dx, dy))
  const nx = -dy / len
  const ny = dx / len
  const pts = []
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const s = lerp(tail, head, u)
    let x = lerp(from.x, to.x, s)
    let y = lerp(from.y, to.y, s)
    if (path === 'arc') {
      const lift = Math.sin(s * Math.PI) * Math.min(len * 0.32, 110)
      x += nx * lift
      y += ny * lift
    } else if (path === 'wave') {
      const wv = Math.sin(s * Math.PI * 4 - t * 10) * Math.min(len * 0.14, 34) * Math.sin(s * Math.PI)
      x += nx * wv
      y += ny * wv
    } else if (path === 'spiral') {
      const r = Math.min(len * 0.16, 40) * (1 - s * 0.4)
      const a = s * Math.PI * 5 + t * 6
      x += nx * Math.cos(a) * r + (dx / len) * Math.sin(a) * r * 0.25
      y += ny * Math.cos(a) * r + (dy / len) * Math.sin(a) * r * 0.25
    }
    // Tail tapers to 0; head flares smoothly
    const taper = u === 0 ? 0 : Math.pow(u, 0.85) * (1 - Math.max(0, u - 0.88) * 3.5)
    pts.push({ x, y, w: Math.max(0, width * taper), u })
  }
  return pts
}

const VERT = `
  attribute vec4 aColor;
  varying vec2 vUv;
  varying vec4 vColor;
  void main() {
    vUv = uv;
    vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const FRAG = `
  uniform float uTime;
  varying vec2 vUv;
  varying vec4 vColor;
  void main() {
    float edge = 1.0 - smoothstep(0.18, 0.5, abs(vUv.y - 0.5));
    float core = 1.0 - smoothstep(0.0, 0.22, abs(vUv.y - 0.5));
    float stripe = 0.82 + 0.18 * sin(vUv.x * 22.0 - uTime * 14.0);
    vec3 rgb = mix(vColor.rgb * stripe, vec3(1.0), core * 0.68);
    float a = edge * vColor.a * smoothstep(0.0, 0.15, vUv.x);
    if (a <= 0.01) discard;
    gl_FragColor = vec4(rgb, a);
  }
`

const MAX_VERTS = 4096

/** Single-draw-call ribbon trail mesh per layer. */
export function createRibbon(THREE, stage) {
  const make = (scene) => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(MAX_VERTS * 3)
    const uvs = new Float32Array(MAX_VERTS * 2)
    const col = new Float32Array(MAX_VERTS * 4)
    const idx = []
    const aPos = new THREE.BufferAttribute(pos, 3)
    const aUv = new THREE.BufferAttribute(uvs, 2)
    const aCol = new THREE.BufferAttribute(col, 4)
    geo.setAttribute('position', aPos)
    geo.setAttribute('uv', aUv)
    geo.setAttribute('aColor', aCol)
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.visible = false
    scene.add(mesh)
    return { geo, mat, mesh, pos, uvs, col, idx, aPos, aUv, aCol, scene }
  }
  const layers = { under: make(stage.scenes.under), over: make(stage.scenes.over) }

  return {
    draw(jobs, clocks, { layer = 'over', size = stage.size } = {}) {
      const m = layers[layer]
      if (!m) return
      let v = 0
      const indices = []
      for (const job of jobs) {
        const p = job.params ?? {}
        const t = jobProgress(job, clocks)
        const pts = ribbonPoints(p.path ?? 'line', t, p.width ?? 22, p.from, p.to, 18)
        const rgb = hexRgb(p.color, [1, 0.7, 0.3])
        const alpha = (1 - Math.max(0, t - 0.8) / 0.2) * (p.alpha ?? 0.95)
        const base = v
        for (let i = 0; i < pts.length && v + 2 <= MAX_VERTS; i++) {
          const cur = toWorld(pts[i], size)
          const prev = toWorld(pts[Math.max(0, i - 1)], size)
          const next = toWorld(pts[Math.min(pts.length - 1, i + 1)], size)
          const tx = next.x - prev.x, ty = next.y - prev.y
          const tl = Math.max(1e-4, Math.hypot(tx, ty))
          const nx = -ty / tl, ny = tx / tl
          const hw = pts[i].w * 0.5
          for (const side of [-1, 1]) {
            m.pos[v * 3] = cur.x + nx * hw * side
            m.pos[v * 3 + 1] = cur.y + ny * hw * side
            m.pos[v * 3 + 2] = 0
            m.uvs[v * 2] = pts[i].u + (p.scroll ?? 1) * t
            m.uvs[v * 2 + 1] = side < 0 ? 0 : 1
            m.col[v * 4] = rgb[0]; m.col[v * 4 + 1] = rgb[1]; m.col[v * 4 + 2] = rgb[2]; m.col[v * 4 + 3] = alpha * pts[i].u
            v++
          }
          if (i > 0) {
            const a = base + (i - 1) * 2, b = a + 1, c = a + 2, d = a + 3
            indices.push(a, b, c, b, d, c)
          }
        }
      }
      m.mat.uniforms.uTime.value = clocks?.beat ?? 0
      m.geo.setIndex(indices)
      m.geo.setDrawRange(0, indices.length)
      m.aPos.needsUpdate = m.aUv.needsUpdate = m.aCol.needsUpdate = true
      m.mesh.visible = indices.length > 0
    },
    dispose() { for (const m of Object.values(layers)) { m.scene.remove(m.mesh); m.geo.dispose(); m.mat.dispose() } },
  }
}
