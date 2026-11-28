import { chooseCommands } from '../ai/search.mjs'
import { estimateWinrate } from '../ai/winrate.mjs'
import { decideAutoCommands } from '../engine/auto.mjs'

/**
 * The Worker's whole brain as a plain function, so it can be tested without a Worker.
 * Requests: { id, type: 'choose', state, side, opts } | { id, type: 'winrate', state, games, seed } | { id, type: 'auto', state, config, opts }.
 * It never throws: a bad request comes back as { type: 'error' }.
 */
export function handle(message) {
  const id = message?.id
  try {
    if (message?.type === 'choose') {
      const opts = message.opts ?? {}
      if (opts.tactical) {
        const res = decideAutoCommands(message.state, opts.config ?? { rolesByPokemon: message.state?.tacticalRoles }, { side: message.side, lastSwitched: opts.lastSwitched, maxJoints: opts.maxJoints ?? 10, maxReplies: opts.maxReplies ?? 3 })
        return { id, type: 'commands', commands: res.commands }
      }
      return { id, type: 'commands', commands: chooseCommands(message.state, message.side, opts) }
    }
    if (message?.type === 'auto') return { id, type: 'auto', result: decideAutoCommands(message.state, message.config, message.opts ?? {}) }
    if (message?.type === 'winrate') return { id, type: 'winrate', ...estimateWinrate(message.state, { games: message.games ?? 150, seed: message.seed ?? 1 }) }
    return { id, type: 'error', message: `unknown request ${message?.type}` }
  } catch (err) {
    return { id, type: 'error', message: String(err?.message ?? err) }
  }
}
