import { buildEncounter } from '../encounter.mjs'
import { aiLevel } from '../ai/levels.mjs'
import { chooseCommands } from '../ai/search.mjs'
import { commandsForSide, replacementCommands } from '../ai/policy.mjs'
import { decideAutoCommands, decideAutoReplacement } from '../engine/auto.mjs'
import { AUTO_WEIGHTS } from '../engine/autoWeights.mjs'
import { defaultAutoConfig } from '../auto/schema.mjs'
import { selectOpeningFormation } from '../auto/formation.mjs'
import { createBattle } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'
import { START_COL } from '../engine/constants.mjs'

/** The per-battle statistics the offline tools report, filled from the engine's events. `mine` is the player's uid set. */
export function createStatTracker(mine) {
  const stat = { moves: {}, miss: {}, switches: 0, faintsMine: [], faintsFoe: [], dmgDealt: 0, dmgTaken: 0, immune: 0, protectUses: 0, turns: 0 }
  const note = (events) => {
    for (const e of events) {
      if (e.t === 'move' && mine.has(e.uid)) {
        stat.moves[e.move] = (stat.moves[e.move] ?? 0) + 1
        if (/protect|detect|shield|bunker|obstruct|silk|bulwark|endure/.test(e.move)) stat.protectUses++
      }
      if (e.t === 'damage') {
        if (mine.has(e.uid)) stat.dmgTaken += e.amount ?? 0
        else stat.dmgDealt += e.amount ?? 0
      }
      if (e.t === 'miss' && mine.has(e.uid)) stat.miss[e.reason] = (stat.miss[e.reason] ?? 0) + 1
      if (e.t === 'immune' && !mine.has(e.uid)) stat.immune++
      if (e.t === 'faint') (mine.has(e.uid) ? stat.faintsMine : stat.faintsFoe).push([e.uid, stat.turns])
    }
  }
  return { stat, note }
}

/**
 * LEGACY POLICY — not what the game plays. The opponent here uses the depth search (`chooseCommands`) and the battle is
 * built without roles, opponent formation, emergency moves or the arena weather. Kept so existing tools and their data stay
 * reproducible; use `playSessionEncounter` (sessionSimulate.mjs) to model the real game.
 *
 * One whole battle of a team against a map opponent, played exactly as the game builds it (buildEncounter + aiLevel):
 * Auto (or another policy) for the player, the opponent's search for the foe, thinking, replacement and the 150-turn cap.
 * Shared by the offline tools (gym-gauntlet, advisor dataset) and the in-app background calibration, so they cannot drift.
 *
 * `deterministic` (default) bounds the opponent's search by its evaluation count only, never by wall-clock time, so the
 * same input always gives the same battle regardless of machine load. `playerTeam` is cloned, never mutated.
 * Returns { blocked } when the encounter cannot start, otherwise { winner: 0 | 1 | 'draw' | 'timeout', edge, turns, mode, foes, stat }.
 */
export function playEncounter({
  pick,
  playerTeam,
  playerLevel,
  seed,
  mapContext,
  weights = AUTO_WEIGHTS,
  limits = { maxJoints: 10, maxReplies: 3 },
  deterministic = true,
  policy = 'auto',
  searchX = 1,
  cfg = defaultAutoConfig(),
}) {
  const enc = buildEncounter({ pick, playerTeam: structuredClone(playerTeam), playerLevel, seed, mapContext })
  if (enc.blocked) return { blocked: enc.blocked }
  const form = selectOpeningFormation(enc.sides[0].team, enc.sides[1].team, enc.mode, cfg, { startCol: START_COL })
  const s = createBattle({
    seed, mode: enc.mode, sides: enc.sides, terrain: enc.arena, startCol: START_COL,
    opening: form?.activeUids?.length ? [{ active: form.activeUids, positions: form.positions }, null] : null,
  })
  const lvl = aiLevel(enc.ai)
  const budget = deterministic ? { budgetMs: 1e9 } : {}
  const lastSwitched = {}
  const { stat, note } = createStatTracker(new Set(s.sides[0].team.map((c) => c.uid)))
  for (let turn = 0; turn < 150 && !s.over; turn++) {
    stat.turns = turn
    if (s.phase === 'replace') {
      const p0 = s.pending.filter((p) => p.side === 0)
      const p1 = s.pending.filter((p) => p.side === 1)
      const cmds = []
      if (p0.length && policy === 'auto') decideAutoReplacement(s, p0, cfg, { weights }).forEach((pk) => cmds.push({ replace: { side: 0, uid: pk.uid, pos: pk.pos } }))
      else if (p0.length) cmds.push(...replacementCommands({ ...s, pending: p0 }))
      if (p1.length) cmds.push(...replacementCommands({ ...s, pending: p1 }))
      note(stepMut(s, cmds))
      continue
    }
    const decide = () => {
      const c0 = policy === 'auto' ? decideAutoCommands(s, cfg, { lastSwitched, weights, ...limits }).commands
        : policy === 'search' ? chooseCommands(s, 0, { ...lvl, ...budget, evals: lvl.evals * searchX, seed: 5 * 977 + turn })
          : commandsForSide(s, 0)
      return { c0, c1: chooseCommands(s, 1, { ...lvl, ...budget, seed: seed * 977 + turn }) }
    }
    const opening = !s.started
    let { c0, c1 } = decide()
    const switched = () => c0.filter((c) => c.switch).map((c) => ({ slot: s.sides[0].active.indexOf(c.uid), at: s.turn + 1 }))
    let marks = switched()
    let events
    try {
      events = stepMut(s, [...c0, ...c1])
    } catch (e) {
      // The opening effects (weather, abilities) land inside the first step, after these commands were chosen, and may make a
      // planned path illegal. The step has now started the battle without playing the turn: plan again on the opened state.
      if (!opening || e?.code !== 'bad_command') throw e
      ;({ c0, c1 } = decide())
      marks = switched()
      events = stepMut(s, [...c0, ...c1])
    }
    for (const c of c0) if (c.switch) stat.switches++
    for (const m of marks) if (m.slot >= 0) lastSwitched[m.slot] = m.at
    note(events)
  }
  const share = (i) => s.sides[i].team.reduce((t, m) => t + m.hp / m.maxHp, 0) / s.sides[i].team.length
  return {
    mode: enc.mode,
    foes: enc.sides[1].team.map((c) => ({ species: c.species, level: c.level })),
    winner: s.over?.winner ?? 'timeout',
    edge: +(share(0) - share(1)).toFixed(3),
    turns: stat.turns,
    stat,
  }
}
