/**
 * Sharp by default, adaptive when a device cannot keep up: after every `window` frames whose average
 * exceeds `budgetMs`, the pixel ratio drops one `step` (never below `min`). Stalls longer than
 * `stallMs` (tab switch, a long task) are not frames and are ignored.
 */
export function createAdaptiveDpr({ max, min = 1.25, budgetMs = 26, window = 60, step = 0.25, stallMs = 1000 }) {
  let dpr = max
  let sum = 0
  let count = 0
  return {
    get dpr() {
      return dpr
    },
    /** Feed one frame time; returns the new pixel ratio when it changed, otherwise null. */
    sample(ms) {
      if (ms > stallMs || dpr <= min) return null
      sum += ms
      if (++count < window) return null
      const average = sum / count
      sum = 0
      count = 0
      if (average <= budgetMs) return null
      dpr = Math.max(min, dpr - step)
      return dpr
    },
  }
}
