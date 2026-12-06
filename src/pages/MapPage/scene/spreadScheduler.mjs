/** Spread points while yielding between iterations so a large region build does not block input.
 * @param {Array<any>} points
 * @param {{iterations?: number, schedule?: (work: () => void) => void, yieldEvery?: number}} [options]
 */
export function scheduleSpread(points, {
  iterations = 120,
  schedule = (work) => setTimeout(work, 0),
  yieldEvery = 3,
} = {}) {
  const result = points.map((point) => ({ ...point }))
  let iteration = 0
  return new Promise((resolve) => {
    const step = () => {
      const end = Math.min(iterations, iteration + yieldEvery)
      for (; iteration < end; iteration++) {
        let moved = false
        for (let i = 0; i < result.length; i++) for (let j = i + 1; j < result.length; j++) {
          const a = result[i], b = result[j], need = a.r + b.r
          let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz)
          if (d >= need) continue
          if (d < 1e-6) {
            const angle = i * 2.399 + j
            dx = Math.cos(angle); dz = Math.sin(angle); d = 1
          }
          const push = (need - d) / d
          const wa = a.fixed ? 0 : b.fixed ? 1 : 0.5
          const wb = b.fixed ? 0 : a.fixed ? 1 : 0.5
          a.x -= dx * push * wa; a.z -= dz * push * wa
          b.x += dx * push * wb; b.z += dz * push * wb
          moved = true
        }
        for (const point of result) if (!point.fixed && point.clamp) {
          const c = point.clamp(point)
          point.x = c.x; point.z = c.z
        }
        if (!moved) { iteration = iterations; break }
      }
      if (iteration < iterations) schedule(step)
      else resolve(result)
    }
    schedule(step)
  })
}
