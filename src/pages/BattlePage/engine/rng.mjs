// Serialisable PRNG: the state is a plain { s } so it survives JSON. Same mulberry32 as MapPage/rng.mjs.
export const createRng = (seed) => ({ s: seed >>> 0 })

export function nextFloat(rng) {
  rng.s = (rng.s + 0x6d2b79f5) >>> 0
  let t = rng.s
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const nextInt = (rng, n) => Math.floor(nextFloat(rng) * n)
/** True with probability num/den. */
export const chance = (rng, num, den) => nextFloat(rng) * den < num
export function shuffle(rng, arr) {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
