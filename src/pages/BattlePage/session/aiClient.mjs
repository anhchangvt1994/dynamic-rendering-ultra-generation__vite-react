import { chooseCommands, mixUp } from '../ai/search.mjs'
import { commandsForSide } from '../ai/policy.mjs'
import { estimateWinrate } from '../ai/winrate.mjs'
import { decideAutoCommands } from '../engine/auto.mjs'

/**
 * Talks to the AI Worker with a deadline. `worker` is anything with postMessage and an onmessage slot (or null:
 * everything then runs here). A slow, failing or missing worker never leaves the UI waiting: after `deadlineMs`
 * the choice is made right here by the cheap one-ply policy.
 * `autoWorker` (optional, a second Worker) takes the Auto search so it runs beside the opponent's search and the
 * win-rate estimate instead of queueing behind them; without it everything shares `worker`.
 */
export function createAiClient({ worker = null, autoWorker = null, deadlineMs = 1200 } = {}) {
  let next = 1
  let disposed = false
  const waiting = new Map() // id -> { done, from }
  const workers = [...new Set([worker, autoWorker].filter(Boolean))]
  const failAll = (from) => {
    for (const [id, w] of waiting) {
      if (from && w.from !== from) continue
      waiting.delete(id)
      w.done({ type: 'error' })
    }
  }
  for (const w of workers) {
    w.onmessage = (e) => {
      const r = e.data
      const entry = waiting.get(r?.id)
      if (!entry) return
      waiting.delete(r.id)
      entry.done(r)
    }
    w.onerror = () => failAll(w)
  }
  const ask = (request, via = worker) =>
    new Promise((resolve) => {
      const id = next++
      const timer = setTimeout(() => {
        waiting.delete(id)
        resolve({ type: 'timeout' })
      }, deadlineMs)
      waiting.set(id, {
        from: via,
        done: (r) => {
          clearTimeout(timer)
          resolve(r)
        },
      })
      try {
        via.postMessage({ ...request, id })
      } catch {
        waiting.delete(id)
        clearTimeout(timer)
        resolve({ type: 'error' })
      }
    })

  return {
    /** Commands for `side`: the Worker's searched answer, else the one-ply policy. */
    async choose(state, side, opts = {}) {
      if (worker) {
        const r = await ask({ type: 'choose', state, side, opts })
        if (r.type === 'commands') return { commands: r.commands, source: 'worker' }
      } else {
        try {
          if (opts.tactical) {
            return { commands: decideAutoCommands(state, opts.config ?? { rolesByPokemon: state?.tacticalRoles }, { side, lastSwitched: opts.lastSwitched, maxJoints: opts.maxJoints ?? 10, maxReplies: opts.maxReplies ?? 3 }).commands, source: 'local' }
          }
          return { commands: chooseCommands(state, side, opts), source: 'local' }
        } catch {
          /* fall through */
        }
      }
      if (opts.tactical) {
        try {
          return { commands: decideAutoCommands(state, opts.config ?? { rolesByPokemon: state?.tacticalRoles }, { side, maxJoints: 4, maxReplies: 1 }).commands, source: 'fallback' }
        } catch {
          /* fall through */
        }
      }
      return { commands: mixUp(state, side, commandsForSide(state, side), opts.seed ?? 1, opts.dodgeRate ?? 1, opts.maxDodgeStreak), source: 'fallback' }
    },
    /** Deep tactical Auto commands for side 0: runs off-thread in Worker, else locally; falls back cleanly. */
    async chooseAuto(state, config, opts = {}) {
      if (disposed) return null
      if (worker) {
        const r = await ask({ type: 'auto', state, config, opts }, autoWorker ?? worker)
        if (disposed) return null
        if (r.type === 'auto' && r.result?.commands) return { ...r.result, source: 'worker' }
      } else {
        try {
          return { ...decideAutoCommands(state, config, opts), source: 'local' }
        } catch {
          /* fall through */
        }
      }
      try {
        return { ...decideAutoCommands(state, config, { ...opts, maxJoints: 4, maxReplies: 1 }), source: 'fallback' }
      } catch {
        return null
      }
    },
    /** Win-rate estimate, or null when it could not be had in time (the bar then stays where it was). */
    async winrate(state, { games = 150, seed = 1 } = {}) {
      if (worker) {
        const r = await ask({ type: 'winrate', state, games, seed })
        return r.type === 'winrate' ? { p0: r.p0, p1: r.p1, draws: r.draws } : null
      }
      try {
        return estimateWinrate(state, { games, seed })
      } catch {
        return null
      }
    },
    dispose() {
      disposed = true
      failAll()
      for (const w of workers) w.terminate?.()
    },
  }
}
