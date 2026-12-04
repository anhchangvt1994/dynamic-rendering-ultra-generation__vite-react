/**
 * The skin field of a rig: for every frame, a coarse grid (grid × grid nodes) saying where the skin under
 * each node sat in frame 0, with a confidence. Each node is a weighted plane fit over the flow cells around
 * it, so one noisy cell can not tear a mark and a stretch or turn of the skin is followed smoothly
 * (the shader bilinearly reads it and draws frame 0's marks through it).
 * Layout: tiles of grid² nodes, `cols` across like the flow; RGBA floats = frame-0 u, v, confidence, 0.
 */
import { flowUv } from './track.mjs'

export function skinField(flow, json, grid = 32) {
  const { frames } = json
  const { cols, tile } = json.flow
  const rows = Math.max(1, Math.ceil(frames / cols))
  const data = new Float32Array(cols * grid * rows * grid * 4)
  const s = tile / grid
  const sigma = 1.5 * s, R = Math.ceil(2.5 * sigma)
  let norm = 0
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) norm += Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma))
  for (let K = 0; K < frames; K++) {
    const ox = (K % cols) * tile, oy = Math.floor(K / cols) * tile
    for (let gy = 0; gy < grid; gy++)
      for (let gx = 0; gx < grid; gx++) {
        const cx = (gx + 0.5) * s - 0.5, cy = (gy + 0.5) * s - 0.5
        // weighted least squares of u and v on (1, dx, dy)
        let w = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, u0 = 0, ux = 0, uy = 0, v0 = 0, vx = 0, vy = 0
        for (let y = Math.max(0, Math.ceil(cy - R)); y <= Math.min(tile - 1, Math.floor(cy + R)); y++)
          for (let x = Math.max(0, Math.ceil(cx - R)); x <= Math.min(tile - 1, Math.floor(cx + R)); x++) {
            const o = ((oy + y) * flow.width + ox + x) * 4, c = flow.data[o + 2] / 255
            if (c <= 0) continue
            const dx = x - cx, dy = y - cy, wt = c * Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma))
            const [u, v] = flowUv(flow, o)
            w += wt; sx += wt * dx; sy += wt * dy; sxx += wt * dx * dx; sxy += wt * dx * dy; syy += wt * dy * dy
            u0 += wt * u; ux += wt * dx * u; uy += wt * dy * u; v0 += wt * v; vx += wt * dx * v; vy += wt * dy * v
          }
        const i = (((Math.floor(K / cols) * grid + gy) * cols * grid) + (K % cols) * grid + gx) * 4
        if (w <= 1e-6) continue
        // solve [w sx sy; sx sxx sxy; sy sxy syy] · [a b c] = rhs (Cramer); the mean when the cells are collinear
        const det = w * (sxx * syy - sxy * sxy) - sx * (sx * syy - sxy * sy) + sy * (sx * sxy - sxx * sy)
        const solve = (r0, r1, r2) => {
          if (Math.abs(det) < 1e-9 * w * w * w) return r0 / w
          return (r0 * (sxx * syy - sxy * sxy) - sx * (r1 * syy - sxy * r2) + sy * (r1 * sxy - sxx * r2)) / det
        }
        data[i] = solve(u0, ux, uy)
        data[i + 1] = solve(v0, vx, vy)
        data[i + 2] = Math.min(1, w / norm)
      }
  }
  return { grid, cols, rows, data }
}
