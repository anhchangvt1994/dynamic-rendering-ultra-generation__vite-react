// Kanto's land recipe for every papercraft composition (pure): a faceted triangle heightfield with soft
// 6.5-unit terraces above 9, grass on the treads and cream/kraft cardstock on every steep face.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { REGION_R } from '../../layout.mjs'
import { cliffBand } from './paper.mjs'

const sm = (t) => t * t * (3 - 2 * t)
const c01 = (v) => Math.min(1, Math.max(0, v))
/** Kanto's heightAt terrace: treads every 6.5 above 9 joined by short smooth risers. */
export const terrace = (h) => {
  if (h <= 9) return h
  const f = h / 6.5, fl = Math.floor(f)
  return (fl + sm(c01((f - fl - 0.46) / 0.08))) * 6.5
}

const SUN = [-0.5, 0.78, 0.38].map((v, _, a) => v / Math.hypot(...a))

/** @param {{ cell?: number, tint?: (x: number, y: number, z: number) => string }} [o] */
export function paperTerrain(c, { cell = 3.2, tint = (_x, _y, _z) => /** @type {string} */ ('#a9cd7c') } = {}) {
  const heightAt = (x, z) => terrace(c.heightAt(x, z))
  const N = Math.ceil((REGION_R * 2.1) / cell), org = -N * cell / 2
  const H = new Float32Array((N + 1) * (N + 1))
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) H[i * (N + 1) + j] = Math.max(-3.2, heightAt(org + i * cell, org + j * cell))
  const V = (i, j) => [org + i * cell, H[i * (N + 1) + j], org + j * cell]
  const pos = [], col = [], k = new Color(), shadow = new Color('#b9b79a')
  let seed = 7
  const jit = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.022
  const tri = (a, b, d) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l; ny /= l; nz /= l
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz }
    const x = (a[0] + b[0] + d[0]) / 3, y = (a[1] + b[1] + d[1]) / 3, z = (a[2] + b[2] + d[2]) / 3
    k.set(ny < 0.8 && y > 1.5 ? cliffBand(y) : tint(x, y, z))
    const lit = nx * SUN[0] + ny * SUN[1] + nz * SUN[2]
    k.lerp(shadow, c01((0.5 - lit) * 0.7) * 0.42).offsetHSL(0, 0, (lit > 0.82 ? 0.05 : 0) + jit())
    pos.push(...a, ...b, ...d)
    for (let v = 0; v < 3; v++) col.push(k.r, k.g, k.b)
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const cx = org + (i + 0.5) * cell, cz = org + (j + 0.5) * cell
    if (c.heightAt(cx, cz) < -2.6 && Math.hypot(cx, cz) > c.coastAt(Math.atan2(cz, cx)) * 0.9) continue
    if (Math.hypot(cx, cz) > c.coastAt(Math.atan2(cz, cx)) * 1.07 && !c.islets.some((f) => Math.hypot(cx - f.x, cz - f.z) < f.r * 1.05)) continue
    const a = V(i, j), b = V(i + 1, j), d = V(i, j + 1), e = V(i + 1, j + 1)
    if ((i + j) % 2) { tri(a, d, b); tri(b, d, e) } else { tri(a, d, e); tri(a, e, b) }
  }
  const surface = new BufferGeometry()
  surface.setAttribute('position', new Float32BufferAttribute(pos, 3))
  surface.setAttribute('color', new Float32BufferAttribute(col, 3))
  surface.computeVertexNormals()
  /** Ground under (x, z) as the mesh draws it; never below the sea skin. */
  const groundAt = (x, z) => Math.max(0.2, heightAt(x, z))
  return { surface, groundAt, heightAt }
}
