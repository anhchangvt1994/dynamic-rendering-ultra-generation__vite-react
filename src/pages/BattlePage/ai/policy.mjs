import { MOVES } from '../data/battle-data.mjs'
import { computeDamage, typeEffectiveness } from '../engine/damage.mjs'
import { spatialFactors } from '../engine/grid.mjs'
import { accStageMult, applyStage } from '../engine/math.mjs'
import { STEP_COST } from '../engine/constants.mjs'
import { weatherDamageMod } from '../engine/field.mjs'
import { STRUGGLE, getMove } from '../engine/move.mjs'
import { activeOf, findCombatant } from '../engine/state.mjs'
import { legalCommands } from '../engine/turn.mjs'

const DIR_DELTA = { stay: [0, 0], up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
const HITS = [2, 2, 2, 3, 3, 3, 4, 5].reduce((a, b) => a + b, 0) / 8

/** Expected HP a move takes from a target (no randomness, ignores items and abilities), times its hit chance. */
export function expectedDamage(state, user, move, target, f = { dmg: 4096, acc: 4096 }) {
  if (move.cls === 'status') return 0
  const eff = move.struggle ? 1 : typeEffectiveness(move.type, target.types)
  if (eff === 0) return 0
  let d
  let p = 1
  if (move.ohko) {
    d = target.hp
    p = Math.max(0, 30 + user.level - target.level) / 100
  } else if (move.fixed != null) d = move.fixed === 'level' ? user.level : move.fixed
  else {
    const off = move.cls === 'physical' ? 'atk' : 'spa'
    const def = move.cls === 'physical' ? 'def' : 'spd'
    d =
      computeDamage({
        level: user.level,
        power: move.power,
        atk: applyStage(user.stats[off], user.boosts[off]),
        def: applyStage(target.stats[def], target.boosts[def]),
        rand: 7,
        crit: false,
        stab: user.types.includes(move.type) ? 6144 : 4096,
        effectiveness: eff,
        burn: user.status === 'brn' && move.cls === 'physical',
        spread: false,
        weather: weatherDamageMod(state, move.type),
        other: f.dmg !== 4096 ? [f.dmg] : [],
      }) * (move.multihit ? HITS : 1)
  }
  if (move.acc !== true && !move.ohko) p = Math.min(1, ((move.acc / 100) * accStageMult(user.boosts.acc - target.boosts.eva) * f.acc) / 4096)
  return Math.min(target.hp, d) * p
}

const at = (c, dir) => ({ ...c, pos: { lane: c.pos.lane + DIR_DELTA[dir][0], col: c.pos.col + DIR_DELTA[dir][1] } })

/** Worst case the foes can do to `me` standing at `pos` next turn (they stay put; a sidestep dodges straight shots). */
function threat(state, me, dir) {
  const moved = at(me, dir)
  const lateral = dir === 'left' || dir === 'right'
  let worst = 0
  for (const foe of activeOf(state, 1 - me.side)) {
    for (const u of legalCommands(state, foe.uid).uses) {
      const move = getMove(u.move)
      if (!move || move.cls === 'status') continue
      if (lateral && (move.spatial === 'line' || move.spatial === 'long')) continue
      const sp = spatialFactors(move, foe, moved, { aim: me.pos })
      if (sp.outOfReach || sp.dodged) continue
      worst = Math.max(worst, expectedDamage(state, foe, move, moved, sp))
    }
  }
  return worst
}

function statusValue(me, move, target) {
  const e = move.effect
  let v = 0
  if (move.heal && me.hp < me.maxHp * 0.55) v += (me.maxHp * move.heal[0]) / move.heal[1] * 0.8
  if (e.boosts && move.target === 'self' && me.hp > me.maxHp * 0.5) {
    const gain = Object.entries(e.boosts).reduce((s, [k, n]) => s + (['atk', 'spa', 'spe'].includes(k) && me.boosts[k] < 2 ? n : 0), 0)
    v += gain * me.maxHp * 0.12
  }
  if (e.status && target && !target.status) v += target.maxHp * 0.25 * (move.acc === true ? 1 : move.acc / 100)
  if (e.volatile === 'protect') v += me.maxHp * 0.03
  return v
}

/** Every (step, use) this Pokémon could choose, best first, with a one-ply score. */
export function rankCommands(state, uid) {
  const me = findCombatant(state, uid)
  const legal = legalCommands(state, uid)
  const out = []
  for (const dir of legal.moves) {
    const risk = threat(state, me, dir)
    const moved = at(me, dir)
    const left = me.energy - (dir === 'stay' ? 0 : STEP_COST)
    for (const use of legal.uses.length ? legal.uses : [null]) {
      let gain = 0
      if (use) {
        const move = getMove(use.move)
        if (!move.struggle && dir !== 'stay' && left < (me.moves.find((m) => m.id === move.id)?.energyCost ?? 0)) continue
        const target = use.target ? findCombatant(state, use.target) : null
        if (move.cls === 'status') gain = statusValue(me, move, target)
        else if (target) {
          const sp = spatialFactors(move, moved, target, { aim: target.pos })
          if (!sp.outOfReach) {
            const dmg = expectedDamage(state, moved, move, target, sp)
            gain = dmg + (dmg >= target.hp ? target.maxHp * 0.5 : 0)
          }
        }
      }
      out.push({ cmd: { uid, move: dir, ...(use ? { use } : {}) }, score: gain - 0.6 * risk - (dir === 'stay' ? 0 : me.maxHp * 0.05) })
    }
  }
  if (!out.length) out.push({ cmd: { uid, move: 'stay', ...(legal.uses[0] ? { use: legal.uses[0] } : {}) }, score: 0 })
  return out.sort((a, b) => b.score - a.score)
}

/** One-ply choice: the best-scoring (step, move). */
export const heuristicCommand = (state, uid) => rankCommands(state, uid)[0].cmd

/** The reserve that matches up best against whoever is on the other side. */
export function bestReplacement(state, side, taken = []) {
  const foes = activeOf(state, 1 - side)
  const reserves = state.sides[side].team.filter((c) => !c.fainted && !state.sides[side].active.includes(c.uid) && !taken.includes(c.uid))
  let best = null
  let bestScore = -Infinity
  for (const c of reserves) {
    let s = (c.hp / c.maxHp) * 0.5
    for (const f of foes) {
      s += Math.max(...c.types.map((t) => typeEffectiveness(t, f.types)))
      s -= Math.max(...f.types.map((t) => typeEffectiveness(t, c.types)))
    }
    if (s > bestScore) {
      bestScore = s
      best = c
    }
  }
  return best?.uid ?? null
}

/** Answer every pending replacement with the best reserve. */
export function replacementCommands(state) {
  const taken = []
  return state.pending.map((p) => {
    const uid = bestReplacement(state, p.side, taken)
    taken.push(uid)
    return { replace: { side: p.side, uid } }
  })
}

const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1], stay: [0, 0] }
export const finalCell = (c, dir) => `${c.side}:${c.pos.lane + DIRS[dir][0]}:${c.pos.col + DIRS[dir][1]}`

/** The best command for each of a side's Pokémon, never sending two allies into the same cell. */
export function commandsForSide(state, side) {
  const taken = new Set()
  return activeOf(state, side).map((c) => {
    const ranked = rankCommands(state, c.uid)
    const pick = ranked.find((r) => !taken.has(finalCell(c, r.cmd.move))) ?? ranked.find((r) => r.cmd.move === 'stay') ?? ranked[0]
    taken.add(finalCell(c, pick.cmd.move))
    return pick.cmd
  })
}
export const allCommands = (state) => [...commandsForSide(state, 0), ...commandsForSide(state, 1)]
export { MOVES, STRUGGLE }
