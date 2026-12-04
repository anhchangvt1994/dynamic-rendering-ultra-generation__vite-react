// Random-but-deterministic weather for the Kanto diorama: sun / rain / snow phases with smooth cross-fades.
export const PHASE = 75
const FADE = 8
const KINDS = ['sun', 'rain', 'snow']
const DARK = { sun: 0, rain: 0.45, snow: 0.3 }
const hash = (n, seed) => { let h = Math.imul((n + 1) ^ (seed * 2654435761), 2246822519); h = Math.imul(h ^ (h >>> 15), 3266489917); return ((h ^ (h >>> 13)) >>> 0) / 4294967296 }
const kindOf = (n, seed) => (n === 0 ? 'sun' : KINDS[Math.floor(hash(n, seed) * 3)])
const smooth = (u) => u * u * (3 - 2 * u)

export function weatherAt(t, seed = 1, reduced = false) {
  if (reduced) return { sun: 1, rain: 0, snow: 0, dark: 0 }
  const n = Math.floor(t / PHASE), into = t - n * PHASE
  const w = { sun: 0, rain: 0, snow: 0 }
  const cur = kindOf(n, seed)
  if (n > 0 && into < FADE) {
    const u = smooth(into / FADE)
    w[cur] += u
    w[kindOf(n - 1, seed)] += 1 - u
  } else w[cur] = 1
  return { ...w, dark: w.sun * DARK.sun + w.rain * DARK.rain + w.snow * DARK.snow }
}
