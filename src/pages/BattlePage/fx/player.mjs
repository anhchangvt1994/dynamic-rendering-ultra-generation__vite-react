import { totalDuration } from './choreo.mjs'

const SKIPPED_WHEN_REDUCED = new Set(['travel', 'cast'])

/** With reduced motion the flying pictures go, the words and numbers stay, and the turn plays in half the time. */
export function reducedBeats(beats) {
  return beats.filter((b) => !SKIPPED_WHEN_REDUCED.has(b.kind)).map((b) => ({ ...b, at: b.at * 0.5, dur: b.dur * 0.5, hitStop: 0, shake: 0, flash: 0 }))
}

/**
 * Plays a timeline. `update(dt)` returns the beats that started during that step; a beat with `hitStop` freezes the
 * clock for that long, so everything after it is delayed by exactly that much. `skip()` returns the beats that had
 * not started yet (their effects must still be applied) and finishes the turn.
 */
export function createPlayer(input, { reduced = false, timeScale = 1 } = {}) {
  const scaled = timeScale >= 4 ? input.filter((b) => b.kind !== 'cast') : input
  const beats = (reduced ? reducedBeats(scaled) : scaled).slice().sort((a, b) => a.at - b.at)
  const total = totalDuration(beats)
  let rate = Math.max(0.25, timeScale)
  let clock = 0
  let freeze = 0
  let idx = 0
  return {
    setTimeScale(next) {
      const v = Number(next)
      rate = Math.max(0.25, Number.isFinite(v) && v > 0 ? v : 1)
    },
    update(dt) {
      const started = []
      let left = Math.max(0, dt) * rate
      while (left > 1e-9) {
        if (freeze > 0) {
          const use = Math.min(freeze, left)
          freeze -= use
          left -= use
          continue
        }
        const nextAt = idx < beats.length ? beats[idx].at : Infinity
        const gap = nextAt - clock
        if (gap > 1e-9) {
          const step = Math.min(left, gap)
          clock += step
          left -= step
          continue
        }
        if (idx < beats.length) {
          const b = beats[idx++]
          started.push(b)
          if (b.hitStop) freeze += b.hitStop
          continue
        }
        clock += left
        left = 0
      }
      return started
    },
    active() {
      return beats.slice(0, idx).filter((b) => clock < b.at + b.dur).map((beat) => ({ beat, progress: beat.dur > 0 ? Math.min(1, Math.max(0, (clock - beat.at) / beat.dur)) : 1 }))
    },
    done: () => idx >= beats.length && clock >= total - 1e-9 && freeze <= 1e-9,
    skip() {
      const rest = beats.slice(idx)
      idx = beats.length
      clock = Math.max(clock, total)
      freeze = 0
      return rest
    },
    time: () => clock,
  }
}
