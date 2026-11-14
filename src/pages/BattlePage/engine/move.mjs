import { MOVES } from '../data/battle-data.mjs'
import { critStage, hitChance, rollCrit, rollHit } from './accuracy.mjs'
import { energyCost, SPREAD } from './constants.mjs'
import { computeDamage, typeEffectiveness } from './damage.mjs'
import { applyBoosts, chip, confuse, cureStatus, damageTo, healTo, inflictStatus } from './effects.mjs'
import { applyFieldEffect, blocksPriority, defenseMod, screenMod, terrainPowerMod, terrainTargetMod, weatherDamageMod } from './field.mjs'
import { lineTarget, spatialFactors } from './grid.mjs'
import { runHook, modifyStat } from './hooks.mjs'
import { applyStage, chain, mod4096 } from './math.mjs'
import { chance, nextInt } from './rng.mjs'
import { activeOf, findCombatant } from './state.mjs'

export const STRUGGLE = {
  id: 'struggle', name: 'Struggle', type: '???', cls: 'physical', power: 50, acc: true, pp: 1, priority: 0, target: 'normal',
  flags: ['contact', 'protect'], secondary: [], crit: 1, willCrit: false, multihit: null, recoil: null, drain: null, heal: null,
  fixed: null, ohko: false, effect: {}, spatial: 'homing', struggle: true,
}
export const getMove = (id) => (id === 'struggle' ? STRUGGLE : MOVES[id])

const FIRST_TURN_ONLY = new Set(['fake-out', 'first-impression'])
const SELF_TARGETS = new Set(['self', 'allySide', 'allyTeam', 'adjacentAllyOrSelf', 'adjacentAlly', 'allies', 'all', 'foeSide'])
const SPREAD_TARGETS = new Set(['allAdjacentFoes', 'allAdjacent'])
const STATUS_RESPECTS_IMMUNITY = new Set(['thunder-wave'])
const MULTI = [2, 2, 2, 3, 3, 3, 4, 5]

const CHOICE = ['choiceband', 'choicespecs', 'choicescarf']

/** Priority after Prankster, Quick Claw and friends (Quick Claw adds 0.1: first within its bracket). */
export const movePriority = (state, user, move) => runHook(state, 'modifyPriority', { user, move, priority: move.priority }, [[user, 'self']]).priority

const badCommand = (why) => Object.assign(new Error(`bad_command: ${why}`), { code: 'bad_command' })

/** The statuses that can stop a Pokémon from acting, in Showdown's order: sleep, freeze, flinch, confusion, paralysis. */
function canAct(state, user, move, events) {
  const uid = user.uid
  if (user.status === 'slp') {
    user.statusTurns--
    if (user.statusTurns > 0) {
      events.push({ t: 'cant', uid, reason: 'sleep' })
      return false
    }
    cureStatus(user, events)
  }
  if (user.status === 'frz') {
    if (move.flags.includes('defrost') || chance(state.rng, 1, 5)) cureStatus(user, events)
    else {
      events.push({ t: 'cant', uid, reason: 'frozen' })
      return false
    }
  }
  if (user.volatile.flinch) {
    delete user.volatile.flinch
    events.push({ t: 'cant', uid, reason: 'flinch' })
    return false
  }
  if (user.volatile.confusion) {
    user.volatile.confusion--
    if (user.volatile.confusion <= 0) {
      delete user.volatile.confusion
      events.push({ t: 'cure', uid, status: 'confusion' })
    } else if (chance(state.rng, 33, 100)) {
      const amount = computeDamage({
        level: user.level, power: 40, atk: applyStage(user.stats.atk, user.boosts.atk), def: applyStage(user.stats.def, user.boosts.def),
        rand: nextInt(state.rng, 16), crit: false, stab: 4096, effectiveness: 1, burn: false, spread: false, weather: 4096, other: [],
      })
      events.push({ t: 'confusedHit', uid, amount })
      damageTo(state, user, amount, events, { cause: 'confusion' })
      return false
    }
  }
  if (user.status === 'par' && chance(state.rng, 1, 4)) {
    events.push({ t: 'cant', uid, reason: 'paralysis' })
    return false
  }
  return true
}

const miss = (events, user, target, reason) => events.push({ t: 'miss', uid: user.uid, target: target?.uid ?? null, reason })

/** Who the move lands on, with the cell each was aimed at. */
function pickTargets(state, user, move, targetUid) {
  const aimOf = (c) => state.aims?.[c.uid] ?? c.pos
  if (SELF_TARGETS.has(move.target)) return { list: [{ c: user, aim: user.pos }], self: true }
  const foes = activeOf(state, 1 - user.side)
  if (SPREAD_TARGETS.has(move.target)) {
    const list = foes.map((c) => ({ c, aim: aimOf(findCombatant(state, targetUid) ?? c) }))
    if (move.target === 'allAdjacent') list.push(...activeOf(state, user.side).filter((a) => a.uid !== user.uid).map((c) => ({ c, aim: c.pos })))
    return { list, spread: list.length >= 2 }
  }
  const aimed = findCombatant(state, targetUid)
  const wanted = aimed && !aimed.fainted && aimed.side !== user.side ? aimed : foes[0]
  if (!wanted) return { list: [] }
  if (move.spatial === 'line' || move.spatial === 'long') {
    const aimLane = aimOf(wanted).lane
    const hit = lineTarget(state, user, aimLane)
    return { list: hit ? [{ c: hit, aim: { lane: aimLane, col: hit.pos.col } }] : [], lane: aimLane, wanted }
  }
  return { list: [{ c: wanted, aim: aimOf(wanted) }] }
}

const hitsFor = (state, move) => {
  if (!move.multihit) return 1
  const [lo, hi] = move.multihit
  if (lo === hi) return lo
  return lo === 2 && hi === 5 ? MULTI[nextInt(state.rng, 8)] : lo + nextInt(state.rng, hi - lo + 1)
}

/** The damage one hit of `move` would do, for a given crit flag and random roll (0..15). Shared by play and by the previews. */
export function calcDamage(state, user, move, t, sp, { crit, rand, spread = false }) {
  const eff = move.struggle ? 1 : typeEffectiveness(move.type, t.types)
  const off = move.cls === 'physical' ? 'atk' : 'spa'
  const def = move.cls === 'physical' ? 'def' : 'spd'
  const stages = runHook(state, 'modifyBoosts', { user, target: t, move, ob: user.boosts[off], db: t.boosts[def] }, [[t, 'target'], [user, 'user']])
  let ob = stages.ob
  let db = stages.db
  if (crit) {
    if (ob < 0) ob = 0
    if (db > 0) db = 0
  }
  const atk = modifyStat(state, user, off, applyStage(user.stats[off], ob), { attacking: true, move, opponent: t })
  let dfn = modifyStat(state, t, def, applyStage(t.stats[def], db), { attacking: false, move, opponent: user })
  const dmod = defenseMod(state, t, move.cls)
  if (dmod !== 4096) dfn = mod4096(dfn, dmod)
  const bp = []
  const terrain = terrainPowerMod(state, user, move.type)
  if (terrain !== 4096) bp.push(terrain)
  runHook(state, 'modifyBasePower', { user, target: t, move, mods: bp }, [[user, 'user'], [t, 'target']])
  const power = bp.length ? mod4096(move.power, chain(bp)) : move.power
  const stab = user.types.includes(move.type) ? runHook(state, 'modifyStab', { user, move, stab: 6144 }, [[user, 'self']]).stab : 4096
  const other = [sp.dmg, terrainTargetMod(state, t, move), screenMod(state, t.side, move.cls, crit)].filter((n) => n !== 4096)
  runHook(state, 'modifyDamage', { user, target: t, move, crit, effectiveness: eff, mods: other }, [[user, 'user'], [t, 'target']])
  return computeDamage({
    level: user.level,
    power,
    atk,
    def: dfn,
    rand,
    crit,
    stab,
    effectiveness: eff,
    burn: user.status === 'brn' && move.cls === 'physical' && move.id !== 'facade' && user.ability !== 'guts',
    spread,
    weather: weatherDamageMod(state, move.type),
    other,
  })
}

function damagingHit(state, user, move, t, sp, spread, events) {
  const eff = move.struggle ? 1 : typeEffectiveness(move.type, t.types)
  let dealt = 0
  const hits = hitsFor(state, move)
  for (let i = 0; i < hits && !t.fainted; i++) {
    let d = 0
    if (move.ohko) d = damageTo(state, t, t.hp, events, { by: user.uid, effectiveness: eff, ohko: true })
    else if (move.fixed != null) d = damageTo(state, t, move.fixed === 'level' ? user.level : move.fixed, events, { by: user.uid, effectiveness: eff })
    else {
      const crit = move.willCrit || rollCrit(state.rng, critStage(move, user, state))
      const amount = calcDamage(state, user, move, t, sp, { crit, rand: nextInt(state.rng, 16), spread })
      d = damageTo(state, t, amount, events, { by: user.uid, crit, effectiveness: eff })
    }
    dealt += d
    runHook(state, 'onDamagingHit', { user, target: t, move, damage: d, effectiveness: eff, events }, [[t, 'target'], [user, 'user']])
  }
  return dealt
}

function secondaries(state, user, move, t, events) {
  if (user.ability === 'sheerforce') return
  for (const s of move.secondary) {
    if (t.fainted) break
    if (!chance(state.rng, Math.min(100, user.ability === 'serenegrace' ? s.chance * 2 : s.chance), 100)) continue
    if (s.status) inflictStatus(state, t, s.status, events, user)
    if (s.volatile === 'flinch' && t.ability !== 'innerfocus') t.volatile.flinch = 1
    if (s.volatile === 'confusion') confuse(state, t, events)
    if (s.boosts) applyBoosts(state, t, s.boosts, events)
    if (s.self) applyBoosts(state, user, s.self, events)
  }
}

function statusMove(state, user, move, t, events) {
  const e = move.effect
  const subject = move.target === 'self' ? user : t
  if (e.status && !inflictStatus(state, subject, e.status, events, user)) events.push({ t: 'fail', uid: subject.uid, reason: 'status' })
  if (e.boosts) applyBoosts(state, subject, e.boosts, events)
  if (e.volatile === 'confusion') confuse(state, subject, events)
  else if (e.volatile === 'leechseed') {
    if (subject.types.includes('grass') || subject.volatile.leechSeed) events.push({ t: 'fail', uid: subject.uid, reason: 'leechseed' })
    else {
      subject.volatile.leechSeed = user.uid
      events.push({ t: 'volatile', uid: subject.uid, name: 'leechseed' })
    }
  } else if (e.volatile === 'focusenergy') {
    user.volatile.focusEnergy = 1
    events.push({ t: 'volatile', uid: user.uid, name: 'focusenergy' })
  } else if (e.volatile && e.volatile !== 'protect') events.push({ t: 'unsupported', id: move.id })
  if (move.heal) healTo(state, user, Math.round((user.maxHp * move.heal[0]) / move.heal[1]), events)
  if (e.weather || e.terrain || e.pseudoWeather || e.sideCondition) {
    if (!applyFieldEffect(state, user, move, events)) events.push({ t: 'fail', uid: user.uid, reason: 'field' })
  }
}

function protect(state, user, events) {
  const n = Math.min(user.volatile.stall ?? 0, 6)
  if (n > 0 && !chance(state.rng, 1, 3 ** n)) {
    user.volatile.stall = 0
    events.push({ t: 'fail', uid: user.uid, reason: 'protect' })
    return
  }
  user.volatile.protect = 1
  user.volatile.stall = n + 1
  events.push({ t: 'protect', uid: user.uid })
}

/** One Pokémon uses one move. Everything that happens is pushed to `events`; the state is changed in place. */
export function useMove(state, user, moveId, targetUid, events) {
  if (user.fainted) return
  let move = getMove(moveId)
  if (!move) throw badCommand(`unknown move ${moveId}`)
  if (move.unsupported) {
    events.push({ t: 'unsupported', id: move.id })
    return
  }
  if (user.volatile.recharge) {
    delete user.volatile.recharge
    events.push({ t: 'cant', uid: user.uid, reason: 'recharge' })
    return
  }
  if (!canAct(state, user, move, events)) return
  const firstTurn = !user.volatile.acted
  user.volatile.acted = 1
  if (FIRST_TURN_ONLY.has(move.id) && !firstTurn) {
    events.push({ t: 'fail', uid: user.uid, reason: 'firstTurn' })
    return
  }

  const charging = user.volatile.charging
  const second = charging?.move === move.id
  if (second) delete user.volatile.charging

  let cost = 0
  if (!move.struggle && !second) {
    cost = user.moves.find((m) => m.id === move.id)?.energyCost ?? energyCost(move.pp)
    if (user.energy < cost) {
      events.push({ t: 'noEnergy', uid: user.uid })
      move = STRUGGLE
      cost = 0
    }
  }
  if (move.effect.volatile !== 'protect') user.volatile.stall = 0

  const { list, self, spread, lane } = pickTargets(state, user, move, targetUid)
  const empty = !self && !list.length
  if (empty && lane == null) {
    miss(events, user, null, 'noTarget')
    return
  }
  if (move.spatial === 'melee' && list.some(({ c, aim }) => spatialFactors(move, user, c, { aim }).outOfReach)) {
    miss(events, user, list[0].c, 'outOfReach')
    return
  }

  if (cost > 0) {
    user.energy -= cost
    events.push({ t: 'energy', uid: user.uid, value: user.energy })
  }
  events.push({ t: 'move', uid: user.uid, move: move.id, targets: list.map(({ c }) => c.uid) })
  if (!move.struggle && !user.itemUsed && CHOICE.includes(user.item)) user.volatile.choiceLock = move.id

  if (empty) {
    // the straight shot flew down a lane that nobody stood in any more
    miss(events, user, null, 'dodged')
    return
  }

  if (move.flags.includes('charge') && !second && !(state.field.weather === 'sun' && /^solar-/.test(move.id))) {
    user.volatile.charging = { move: move.id, target: targetUid }
    events.push({ t: 'charge', uid: user.uid, move: move.id })
    return
  }
  if (move.effect.volatile === 'protect') {
    protect(state, user, events)
    return
  }

  let dealt = 0
  let hitAny = false
  for (const { c: t, aim } of list) {
    if (t.fainted) continue
    if (move.cls === 'status') {
      if (!self && t.volatile.protect && move.flags.includes('protect')) {
        miss(events, user, t, 'protect')
        continue
      }
      if (!self && runHook(state, 'onTryHit', { user, target: t, move, events, immune: false }, [[t, 'target']]).immune) {
        events.push({ t: 'immune', uid: t.uid })
        continue
      }
      if (!self && STATUS_RESPECTS_IMMUNITY.has(move.id) && typeEffectiveness(move.type, t.types) === 0) {
        events.push({ t: 'immune', uid: t.uid })
        continue
      }
      if (!self && move.acc !== true && !rollHit(state.rng, hitChance(move, user, t, 4096, state))) {
        miss(events, user, t, 'accuracy')
        continue
      }
      statusMove(state, user, move, t, events)
      hitAny = true
      continue
    }
    if (t.volatile.protect && move.flags.includes('protect')) {
      miss(events, user, t, 'protect')
      continue
    }
    const eff = move.struggle ? 1 : typeEffectiveness(move.type, t.types)
    if (eff === 0 || (t.uid !== user.uid && runHook(state, 'onTryHit', { user, target: t, move, events, immune: false }, [[t, 'target']]).immune)) {
      events.push({ t: 'immune', uid: t.uid })
      continue
    }
    if (blocksPriority(state, user, t, move)) {
      miss(events, user, t, 'terrain')
      continue
    }
    if (move.id === 'dream-eater' && t.status !== 'slp') {
      events.push({ t: 'immune', uid: t.uid })
      continue
    }
    const sp = spatialFactors(move, user, t, { aim })
    if (sp.dodged) {
      miss(events, user, t, 'dodged')
      continue
    }
    if (move.ohko) {
      if (user.level < t.level) {
        miss(events, user, t, 'ohko')
        continue
      }
      if (!rollHit(state.rng, 30 + user.level - t.level)) {
        miss(events, user, t, 'accuracy')
        continue
      }
    } else if (!rollHit(state.rng, hitChance(move, user, t, sp.acc, state))) {
      miss(events, user, t, 'accuracy')
      continue
    }
    const d = damagingHit(state, user, move, t, sp, Boolean(spread) && SPREAD !== 4096, events)
    dealt += d
    hitAny = true
    if (d > 0) secondaries(state, user, move, t, events)
    if (d > 0 && move.effect.volatile === 'partiallytrapped' && !t.fainted && !t.volatile.trap) t.volatile.trap = 5 + nextInt(state.rng, 2)
  }

  if (hitAny && move.cls !== 'status') {
    if (move.struggle) chip(state, user, Math.round(user.maxHp / 4), events, 'recoil')
    else if (move.recoil && dealt > 0 && user.ability !== 'rockhead') chip(state, user, Math.round((dealt * move.recoil[0]) / move.recoil[1]), events, 'recoil')
    if (move.drain && dealt > 0) {
      const mods = []
      runHook(state, 'modifyHeal', { cause: 'drain', mods }, [[user, 'self']])
      let amount = Math.max(1, Math.round((dealt * move.drain[0]) / move.drain[1]))
      if (mods.length) amount = mod4096(amount, chain(mods))
      healTo(state, user, amount, events, { cause: 'drain' })
    }
    if (move.effect.selfBoosts && !user.fainted) applyBoosts(state, user, move.effect.selfBoosts, events)
    if (move.flags.includes('recharge') && !user.fainted) user.volatile.recharge = 1
    const koed = list.some(({ c }) => c.fainted && c.uid !== user.uid)
    runHook(state, 'onAfterMove', { user, move, dealt, koed, events }, [[user, 'user']])
  }
}
