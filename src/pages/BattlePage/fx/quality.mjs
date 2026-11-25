export const QUALITY_KEY = 'pokedex:fx-quality'
const LEVELS = ['high', 'medium', 'low']
const DOWN_MS = 20, DOWN_AFTER = 2000, UP_MS = 12, UP_AFTER = 10000

const safeStorage = () => { try { return globalThis.localStorage ?? null } catch { return null } }

/** Frame-time governor: drops a level after 2 s averaging > 20 ms, climbs after 10 s under 12 ms; a forced level overrides it. */
export function createGovernor({ now = () => performance.now(), onChange = () => {}, storage = safeStorage() } = {}) {
  const read = () => { try { const v = storage?.getItem(QUALITY_KEY); return LEVELS.includes(v) ? v : null } catch { return null } }
  let forced = read()
  let idx = LEVELS.indexOf(forced ?? 'high')
  let win = [] // [{t, ms}]
  let since = now()
  const set = (i) => { if (i !== idx) { idx = i; win = []; since = now(); onChange(LEVELS[idx]) } }
  return {
    level: () => LEVELS[idx],
    force(level) {
      forced = LEVELS.includes(level) ? level : null
      try { forced ? storage?.setItem(QUALITY_KEY, forced) : storage?.setItem(QUALITY_KEY, 'auto') } catch { /* storage unavailable: stay in memory */ }
      if (forced) set(LEVELS.indexOf(forced))
      else { win = []; since = now() }
    },
    sample(frameMs) {
      if (forced) return
      const t = now()
      win.push({ t, ms: frameMs })
      while (win.length && t - win[0].t > UP_AFTER) win.shift()
      const avg = (span) => { const w = win.filter((x) => t - x.t <= span); return w.length ? w.reduce((n, x) => n + x.ms, 0) / w.length : 0 }
      const covered = (span) => win.length > 0 && t - win[0].t >= span - 150 && t - since >= span - 150
      if (idx < 2 && covered(DOWN_AFTER) && avg(DOWN_AFTER) > DOWN_MS) return set(idx + 1)
      if (idx > 0 && covered(UP_AFTER) && avg(UP_AFTER) < UP_MS) set(idx - 1)
    },
  }
}
