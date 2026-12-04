/**
 * The room's colour-region weights, one atlas cell per frame: how much of each of the (up to 3) clusters
 * every pixel belongs to. Measured once here and smoothed, so the shader reads a steady field instead of
 * re-deriving it from each pixel's own noisy colour (speckles on shading, claws and wing edges).
 * Mirrors the shader's own weighting (chroma distance, wide fallback) before the smoothing.
 */
import { oklab, locked } from './clusters'
import type { Cluster, Lock } from './clusters'

const SPREAD = 0.0016
const WIDE = 0.02
const SIGMA = 2.2
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Box-reduces straight RGBA to tw×th (area average, alpha-weighted). */
export function reduceRgba(rgba: Uint8Array, w: number, h: number, tw: number, th: number) {
  if (w === tw && h === th) return rgba
  const out = new Uint8Array(tw * th * 4)
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) {
      const x0 = Math.floor((x * w) / tw), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / tw))
      const y0 = Math.floor((y * h) / th), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / th))
      let r = 0, g = 0, b = 0, a = 0, n = 0
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const o = (yy * w + xx) * 4, al = rgba[o + 3]
          r += rgba[o] * al; g += rgba[o + 1] * al; b += rgba[o + 2] * al; a += al; n++
        }
      const o = (y * tw + x) * 4
      if (a > 0) out.set([Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round(a / n)], o)
    }
  return out
}

/** @returns tw×th×3 bytes: region weights (sum 255 where they exist), borrowed from neighbours at ink and just outside the body. */
export function regionAtlasCell(
  rgba: Uint8Array, w: number, h: number, tw: number, th: number, clusters: Cluster[], lock: Lock
) {
  const px = reduceRgba(rgba, w, h, tw, th)
  const n = Math.min(3, clusters.length), N = tw * th
  const num = new Float32Array(N * 3), den = new Float32Array(N), own = new Float32Array(N * 3), body = new Uint8Array(N)
  for (let i = 0; i < N; i++) {
    const o = i * 4
    if (px[o + 3] < 128) continue
    body[i] = 1
    const lab = oklab(px[o], px[o + 1], px[o + 2])
    const wt = [0, 0, 0]
    let top = 0
    for (let k = 0; k < n; k++) {
      const c = clusters[k].lab
      wt[k] = Math.exp(-((lab[1] - c[1]) ** 2 + (lab[2] - c[2]) ** 2) / SPREAD)
      top = Math.max(top, wt[k])
    }
    const near = sstep(0.01, 0.15, top)
    let sum = 0
    for (let k = 0; k < n; k++) {
      const c = clusters[k].lab
      const wide = Math.exp(-((lab[0] - c[0]) ** 2 + (lab[1] - c[1]) ** 2 + (lab[2] - c[2]) ** 2) / WIDE) * 0.15
      wt[k] = wide + (wt[k] - wide) * near
      sum += wt[k]
    }
    for (let k = 0; k < n; k++) own[i * 3 + k] = sum > 1e-9 ? wt[k] / sum : k === 0 ? 1 : 0
    // ink is no region's evidence: it borrows from the skin around it
    if (locked(lab, lock) && lab[0] < lock.ink) continue
    den[i] = 1
    for (let k = 0; k < 3; k++) num[i * 3 + k] = own[i * 3 + k]
  }
  const R = Math.ceil(SIGMA * 2.5), g = Array.from({ length: 2 * R + 1 }, (_, d) => Math.exp(-((d - R) ** 2) / (2 * SIGMA * SIGMA)))
  const pass = (src: Float32Array, dst: Float32Array, ch: number, horizontal: boolean) => {
    for (let y = 0; y < th; y++)
      for (let x = 0; x < tw; x++)
        for (let c = 0; c < ch; c++) {
          let s = 0
          for (let d = -R; d <= R; d++) {
            const xx = horizontal ? x + d : x, yy = horizontal ? y : y + d
            if (xx >= 0 && xx < tw && yy >= 0 && yy < th) s += src[(yy * tw + xx) * ch + c] * g[d + R]
          }
          dst[(y * tw + x) * ch + c] = s
        }
  }
  const tmpN = new Float32Array(N * 3), blurN = new Float32Array(N * 3), tmpD = new Float32Array(N), blurD = new Float32Array(N)
  pass(num, tmpN, 3, true); pass(tmpN, blurN, 3, false)
  pass(den, tmpD, 1, true); pass(tmpD, blurD, 1, false)
  const out = new Uint8Array(N * 3)
  for (let i = 0; i < N; i++) {
    let v: ArrayLike<number> | null = null
    const d = blurD[i]
    if (d > 0.02) v = [blurN[i * 3] / d, blurN[i * 3 + 1] / d, blurN[i * 3 + 2] / d]
    else if (body[i]) v = [own[i * 3], own[i * 3 + 1], own[i * 3 + 2]]
    if (!v) continue
    const s = v[0] + v[1] + v[2] || 1
    for (let k = 0; k < 3; k++) out[i * 3 + k] = Math.round((v[k] / s) * 255)
  }
  return out
}
