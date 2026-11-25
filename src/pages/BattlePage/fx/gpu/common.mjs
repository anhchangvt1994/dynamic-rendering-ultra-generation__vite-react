/** Shared pure helpers and pooled instanced-quad geometry for GPU primitives. */
export const QUALITY_SCALE = { high: 1, medium: 0.6, low: 0.3 }
export const MAX_PARTICLES = 4000

/** Deterministic pseudo-random number in [0, 1). */
export function hash(a, b = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 1, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296
}

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const lerp = (a, b, t) => a + (b - a) * t

/** CSS top-left pixel coordinates → centered orthographic world coordinates (Y up). */
export function toWorld(pt, size) {
  const w = size.cssW ?? size.width ?? 640
  const h = size.cssH ?? size.height ?? 360
  return { x: (pt?.x ?? w / 2) - w / 2, y: h / 2 - (pt?.y ?? h / 2) }
}

/** '#rrggbb' → [r, g, b] in 0..1. */
export function hexRgb(hex, fallback = [1, 1, 1]) {
  if (typeof hex !== 'string') return fallback
  const s = hex.replace('#', '')
  if (s.length !== 6) return fallback
  return [parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255]
}

/** Normalized 0..1 progress of a job on its own clock. */
export function jobProgress(job, clocks) {
  const now = job.clock === 'wall' ? (clocks?.wall ?? 0) : (clocks?.beat ?? 0)
  const span = Math.max(1e-4, (job.t1 ?? 1) - (job.t0 ?? 0))
  return clamp01((now - (job.t0 ?? 0)) / span)
}

const QUAD_VERT = `
  attribute vec2 aPos;
  attribute vec2 aScale;
  attribute float aRot;
  attribute vec4 aUv;
  attribute vec4 aColor;
  attribute vec4 aExtra;
  varying vec2 vLocal;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec4 vExtra;
  void main() {
    vLocal = position.xy;
    vec2 scaled = position.xy * aScale;
    float c = cos(aRot), s = sin(aRot);
    vec2 rot = vec2(scaled.x * c - scaled.y * s, scaled.x * s + scaled.y * c);
    vec2 t = position.xy + 0.5;
    vUv = vec2(mix(aUv.x, aUv.z, t.x), mix(aUv.w, aUv.y, t.y));
    vColor = aColor;
    vExtra = aExtra;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(aPos + rot, 0.0, 1.0);
  }
`

/**
 * Pooled single-draw-call instanced quad renderer attached to one Three.js scene.
 * `write(i, x, y, sx, sy, rot, uvRect, rgba, extra4)` fills instance `i`; `commit(count)` updates GPU buffers.
 */
export function createQuadPool(THREE, scene, maxCount, fragmentShader, { uniforms = {}, blending = THREE.NormalBlending } = {}) {
  const geo = new THREE.InstancedBufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  const pos = new Float32Array(maxCount * 2)
  const scale = new Float32Array(maxCount * 2)
  const rot = new Float32Array(maxCount)
  const uvArr = new Float32Array(maxCount * 4)
  const color = new Float32Array(maxCount * 4)
  const extra = new Float32Array(maxCount * 4)
  const attrs = {
    aPos: new THREE.InstancedBufferAttribute(pos, 2),
    aScale: new THREE.InstancedBufferAttribute(scale, 2),
    aRot: new THREE.InstancedBufferAttribute(rot, 1),
    aUv: new THREE.InstancedBufferAttribute(uvArr, 4),
    aColor: new THREE.InstancedBufferAttribute(color, 4),
    aExtra: new THREE.InstancedBufferAttribute(extra, 4),
  }
  for (const [k, a] of Object.entries(attrs)) geo.setAttribute(k, a)
  const mat = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  let live = 0
  return {
    mesh,
    maxCount,
    write(i, x, y, sx, sy, r, u, col, ex = [0, 0, 0, 0]) {
      if (i < 0 || i >= maxCount) return
      pos[i * 2] = x; pos[i * 2 + 1] = y
      scale[i * 2] = sx; scale[i * 2 + 1] = sy
      rot[i] = r
      uvArr[i * 4] = u.u0; uvArr[i * 4 + 1] = u.v0; uvArr[i * 4 + 2] = u.u1; uvArr[i * 4 + 3] = u.v1
      color[i * 4] = col[0]; color[i * 4 + 1] = col[1]; color[i * 4 + 2] = col[2]; color[i * 4 + 3] = col[3]
      extra[i * 4] = ex[0]; extra[i * 4 + 1] = ex[1]; extra[i * 4 + 2] = ex[2]; extra[i * 4 + 3] = ex[3]
    },
    commit(count) {
      live = Math.min(count, maxCount)
      geo.instanceCount = live
      mesh.visible = live > 0
      if (live > 0) for (const a of Object.values(attrs)) a.needsUpdate = true
    },
    count() { return live },
    dispose() {
      scene.remove(mesh)
      geo.dispose()
      mat.dispose()
    },
  }
}
