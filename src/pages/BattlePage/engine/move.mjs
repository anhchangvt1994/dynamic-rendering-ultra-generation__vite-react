import { MOVES } from '../data/battle-data.mjs'
import { critStage, hitChance, rollCrit, rollHit } from './accuracy.mjs'
import { DODGE_GRAZE_ACC, DODGE_GRAZE_MAX_PCT, DODGE_STREAK_LIMIT, energyCost, SPREAD } from './constants.mjs'
import { computeDamage, typeEffectiveness } from './damage.mjs'
import { moveEffectiveness } from './conditions.mjs'
import { blockReason, hasStatus } from './statuses.mjs'
import { applyBoosts, chip, confuse, cureStatus, damageTo, healTo, inflictStatus } from './effects.mjs'
import { applyFieldEffect, blocksPriority, defenseMod, screenMod, terrainPowerMod, terrainTargetMod, weatherDamageMod } from './field.mjs'
import { lineTarget, spatialFactors } from './grid.mjs'
import { guardFor } from './bodyguard.mjs'
import { runHook, modifyStat } from './hooks.mjs'
import { applyStage, chain, mod4096 } from './math.mjs'
import { chance, nextInt } from './rng.mjs'
import { flinch } from './gate.mjs'
import { behindInLane, pierceFactor } from './pierce.mjs'
import { boostFactor, currentSource, src, withSource } from './source.mjs'
import { report, watch } from './watch.mjs'
import { activeOf, findCombatant } from './state.mjs'
import { SPECIAL } from './special.mjs'
import { guardBlocks, sideBag } from './lingering.mjs'

export const STRUGGLE = {
  id: 'struggle', name: 'Struggle', type: '???', cls: 'physical', power: 50, acc: true, pp: 1, priority: 0, target: 'normal',
  flags: ['contact', 'protect'], secondary: [], crit: 1, willCrit: false, multihit: null, recoil: null, drain: null, heal: null,
  fixed: null, ohko: false, effect: {}, spatial: 'homing', struggle: true,
}
export const getMove = (id) => (id === 'struggle' ? STRUGGLE : MOVES[id])

const FIRST_TURN_ONLY = new Set(['fake-out', 'first-impression'])
// works only against a foe that chose a damaging move this turn and has not acted yet
const NEEDS_FOE_ATTACK = new Set(['sucker-punch'])
const SELF_TARGETS = new Set(['self', 'allySide', 'allyTeam', 'adjacentAllyOrSelf', 'adjacentAlly', 'allies', 'all', 'foeSide'])
const SPREAD_TARGETS = new Set(['allAdjacentFoes', 'allAdjacent'])
const STATUS_RESPECTS_IMMUNITY = new Set(['thunder-wave'])
const MULTI = [2, 2, 2, 3, 3, 3, 4, 5]

const CHOICE = ['choiceband', 'choicespecs', 'choicescarf']

/** Priority after Prankster, Quick Claw and friends (Quick Claw adds 0.1: first within its bracket). */
export const movePriority = (state, user, move) => runHook(state, 'modifyPriority', { user, move, priority: move.priority }, [[user, 'self']]).priority

const badCommand = (why) => Object.assign(new Error(`bad_command: ${why}`), { code: 'bad_command' })

const miss = (events, user, target, reason, move = null, extra = {}) => (user.volatile.failedTurn = user.volatile.turnNow, events.push({ t: 'miss', uid: user.uid, target: target?.uid ?? null, reason, ...(move ? { move: move.id } : {}), ...extra }))

/** Punishment from a protecting Pokémon for a contact move that was stopped. */
function protectPunish(state, user, t, move, events) {
  if (!move.flags.includes('contact')) return
  const kind = t.volatile.protectKind
  if (kind === 'spiky') chip(state, user, user.maxHp / 8, events, 'spiky')
  else if (kind === 'poison') inflictStatus(state, user, 'psn', events, t)
  else if (kind === 'burn') inflictStatus(state, user, 'brn', events, t)
  else if (kind === 'silk') applyBoosts(state, user, { spe: -1 }, events, t)
  else if (kind === 'king') applyBoosts(state, user, { atk: -1 }, events, t)
  else if (kind === 'obstruct') applyBoosts(state, user, { def: -2 }, events, t)
}

/** Who the move lands on, with the cell each was aimed at. */
function pickTargets(state, user, move, targetUid) {
  const aimOf = (c) => state.aims?.[c.uid] ?? c.pos
  if (SELF_TARGETS.has(move.target)) return { list: [{ c: user, aim: user.pos }], self: true }
  const foes = activeOf(state, 1 - user.side)
  if (SPREAD_TARGETS.has(move.target)) {
    const list = foes.map((c) => ({ c, aim: aimOf(findCombatant(state, targetUid) ?? c) }))
    // allAdjacent (Earthquake, Surf, Discharge…) also strikes the user's own partners; never the user
    if (move.target === 'allAdjacent') list.push(...activeOf(state, user.side).filter((a) => a.uid !== user.uid).map((c) => ({ c, aim: c.pos })))
    return { list, spread: list.length >= 2 }
  }
  const aimed = findCombatant(state, state.swapped?.[targetUid] ?? targetUid)
  const wanted = foes.find((f) => f.volatile.redirect) ?? (aimed && !aimed.fainted && aimed.side !== user.side ? aimed : foes[0])
  if (!wanted) return { list: [] }
  if (move.spatial === 'line' || move.spatial === 'long') {
    const aimLane = aimOf(wanted).lane
    const bodyguard = guardFor(state,user,wanted,move)
    if (bodyguard) return { list: [{c:wanted,aim:aimOf(wanted)}],lane:aimLane,wanted }
    const hit = lineTarget(state, user, aimLane)
    if (hit) return { list: [{ c: hit, aim: { lane: aimLane, col: hit.pos.col } }], lane: aimLane, wanted }
    // Aimed lane emptied because `wanted` sidestepped before this shot:
    // 2nd+ consecutive sidestep (spam) cannot dodge at all; 1st sidestep enters reduced-accuracy / 0..25% graze check.
    if (!wanted.fainted && wanted.pos.lane !== aimLane) {
      const spam = (state.streak?.[wanted.uid] ?? 0) > DODGE_STREAK_LIMIT
      if (spam) return { list: [{ c: wanted, aim: wanted.pos }], lane: wanted.pos.lane, wanted }
      return { list: [{ c: wanted, aim: { lane: aimLane, col: wanted.pos.col }, sidestepped: true }], lane: aimLane, wanted }
    }
    return { list: [], lane: aimLane, wanted }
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
  const eff = moveEffectiveness(state, move, t)
  const off = move.cls === 'physical' ? 'atk' : 'spa'
  const def = (move.cls === 'physical') !== (state.field.wonderRoom > 0) ? 'def' : 'spd'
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
  if ((move.type === 'electric' && state.field.mudSport > 0) || (move.type === 'fire' && state.field.waterSport > 0)) bp.push(1352)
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
    burn: hasStatus(user, 'brn') && move.cls === 'physical' && move.id !== 'facade' && user.ability !== 'guts',
    spread,
    weather: weatherDamageMod(state, move.type),
    other,
  })
}

function damagingHit(state, user, move, initialTarget, initialSp, spread, events, grazePct = null, originalAlly = null, suppressLanePierce = false) {
  const hits = SPECIAL[move.id]?.hits ? SPECIAL[move.id].hits({ state, user, target: initialTarget, move, events, hit: 0, dealt: 0 }) : hitsFor(state, move)
  const grazed = grazePct !== null
  const scaleGraze = (amt) => (grazed ? Math.max(1, Math.floor((amt * grazePct) / 100)) : amt)
  let dealt = 0
  let curGuard = originalAlly ? initialTarget : null
  const receivers = []
  let lastReceiver = initialTarget
  for (let i = 0; i < hits; i++) {
    let fellBack = false
    if (originalAlly && i > 0) {
      const nextG = guardFor(state, user, originalAlly, move)
      if (curGuard && !nextG) fellBack = true
      curGuard = nextG
    }
    const t = originalAlly ? (curGuard && !curGuard.fainted ? curGuard : originalAlly) : initialTarget
    if (!t || t.fainted) break
    // Fallback target on multi-hit must still undergo its own Protect, Guard, Terrain, and Ability checks
    if (fellBack) {
      if (t.volatile.protect && move.flags.includes('protect')) {
        miss(events, user, t, 'protect')
        protectPunish(state, user, t, move, events)
        break
      }
      if (guardBlocks(state, user, t, move, Boolean(spread))) { miss(events, user, t, 'protect'); break }
      if (blocksPriority(state, user, t, move)) { miss(events, user, t, 'terrain'); break }
      if (t.uid !== user.uid && runHook(state, 'onTryHit', { user, target: t, move, events, immune: false }, [[t, 'target']]).immune) {
        events.push({ t: 'immune', uid: t.uid })
        continue
      }
    }
    const eff = moveEffectiveness(state, move, t)
    if (eff === 0) {
      if (fellBack) events.push({ t: 'immune', uid: t.uid })
      continue
    }
    const sp = t.uid === initialTarget.uid ? initialSp : spatialFactors(move, user, t, { aim: t.pos })
    const rule = SPECIAL[move.id]
    const ctx = { state, user, target: t, move, events, hit: i, dealt }
    let d = 0
    let m = rule?.power ? { ...move, power: Math.max(1, rule.power(ctx)) } : move
    if (user.volatile.helped) m = { ...m, power: Math.floor(m.power * 1.5) }
    if (user.volatile.charged && m.type === 'electric') m = { ...m, power: m.power * 2 }
    const fixed = rule?.fixed ? rule.fixed(ctx) : move.fixed
    if (move.ohko) d = damageTo(state, t, grazed ? scaleGraze(t.hp) : t.hp, events, { by: user.uid, effectiveness: eff, ohko: !grazed, ...(grazed ? { grazed: true } : {}) })
    else if (fixed != null) d = damageTo(state, t, scaleGraze(fixed === 'level' ? user.level : Math.max(1, fixed)), events, { by: user.uid, effectiveness: eff, cls: move.cls, ...(grazed ? { grazed: true } : {}) })
    else {
      const lucky = sideBag(state, 'luckychant')[t.side] > 0
      const crit = !grazed && !lucky && (move.willCrit || user.volatile.laser || rollCrit(state.rng, critStage(move, user, state)))
      delete user.volatile.laser
      const rand = nextInt(state.rng, 16)
      const amount = scaleGraze(calcDamage(state, user, m, t, sp, { crit, rand, spread }))
      const piercedAlly = originalAlly && curGuard && !curGuard.fainted && !originalAlly.fainted ? [originalAlly] : []
      const through = piercedAlly.length ? piercedAlly : !suppressLanePierce && !grazed && (move.spatial === 'line' || move.spatial === 'long') ? behindInLane(state, t) : []
      const share = through.length ? pierceFactor(state, user, m, t, crit) : 0
      d = damageTo(state, t, amount, events, { by: user.uid, crit, effectiveness: eff, cls: move.cls, ...(grazed ? { grazed: true } : {}) })
      if (share > 0) for (const back of through) {
        const effBack = moveEffectiveness(state, m, back)
        if (back.fainted || effBack === 0) continue
        const spBack = spatialFactors(m, user, back, { aim: back.pos })
        const part = Math.floor(calcDamage(state, user, m, back, spBack, { crit, rand, spread }) * share)
        if (part > 0) {
          damageTo(state, back, part, events, { by: user.uid, crit, effectiveness: effBack, cls: move.cls, reason: 'pierce', shield: t.uid })
          receivers.push(back)
        }
      }
    }
    dealt += d
    lastReceiver = t
    receivers.push(t)
    runHook(state, 'onDamagingHit', { user, target: t, move, damage: d, effectiveness: eff, events }, [[t, 'target'], [user, 'user']])
  }
  return { dealt, lastReceiver, receivers }
}

function secondaries(state, user, move, t, events) {
  if (user.ability === 'sheerforce') return
  for (const s of move.secondary) {
    if (t.fainted) break
    if (!chance(state.rng, Math.min(100, user.ability === 'serenegrace' ? s.chance * 2 : s.chance), 100)) continue
    if (s.status) inflictStatus(state, t, s.status, events, user)
    if (s.volatile === 'flinch' && t.ability !== 'innerfocus') flinch(state, t)
    if (s.volatile === 'confusion') confuse(state, t, events)
    if (s.boosts) applyBoosts(state, t, s.boosts, events)
    if (s.self) applyBoosts(state, user, s.self, events)
  }
}

/** Psych Up: the user takes the target's stat stages as they are (set, not added; no ability reacts to it). */
function copyBoosts(user, target, events) {
  let changed = false
  for (const stat of Object.keys(user.boosts)) {
    const stages = (target.boosts[stat] ?? 0) - user.boosts[stat]
    if (stages === 0) continue
    user.boosts[stat] = target.boosts[stat]
    events.push({ t: 'boost', uid: user.uid, stat, stages, factor: boostFactor(stat, user.boosts[stat]), source: currentSource() ?? src('move', 'psych-up') })
    changed = true
  }
  if (!changed) events.push({ t: 'fail', uid: user.uid, reason: 'psychup' })
}

function statusMove(state, user, move, t, events) {
  const e = move.effect
  const subject = move.target === 'self' ? user : t
  if (e.status && !inflictStatus(state, subject, e.status, events, user)) events.push({ t: 'fail', uid: subject.uid, reason: 'status' })
  if (e.boosts) applyBoosts(state, subject, e.boosts, events)
  if (e.copyBoosts) copyBoosts(user, t, events)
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
  if (move.heal) {
    if (user.hp >= user.maxHp && !e.boosts && !e.status) events.push({ t: 'fail', uid: user.uid, reason: 'full' })
    else healTo(state, user, Math.round((user.maxHp * move.heal[0]) / move.heal[1]), events)
  }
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
export function useMove(state, user, moveId, targetUid, events, opts = {}) {
  return withSource(src('move', moveId), () => {
    const before = watch(state)
    const start = events.length
    const out = useMoveInner(state, user, moveId, targetUid, events, opts)
    report(state, before, events, start)
    return out
  })
}
function useMoveInner(state, user, moveId, targetUid, events, opts) {
  if (user.fainted) return
  user.volatile.turnNow = state.turn
  let move = getMove(moveId)
  if (!move) throw badCommand(`unknown move ${moveId}`)
  if (move.unsupported) {
    events.push({ t: 'unsupported', id: move.id })
    return
  }
  // Snatch: a foe waiting with it takes over a self-boosting move
  if (move.flags.includes('snatch') && !opts.free) {
    const thief = activeOf(state, 1 - user.side).find((f) => f.volatile.snatch)
    if (thief) { delete thief.volatile.snatch; events.push({ t: 'volatile', uid: thief.uid, name: 'snatched' }); user = thief }
  }
  if (user.volatile.electrify || (state.field.ionDeluge === state.turn && move.type === 'normal')) move = { ...move, type: 'electric' }
  if (user.volatile.powder && move.type === 'fire') {
    delete user.volatile.powder
    chip(state, user, user.maxHp / 4, events, 'powder')
    events.push({ t: 'fail', uid: user.uid, reason: 'powder' })
    return
  }
  if (!opts.free) {
    user.volatile.lastMove = move.id
    ;(user.volatile.used ??= []).push(move.id)
    state.lastMove = move.id
  }
  const special = SPECIAL[move.id]
  const firstTurn = !user.volatile.acted
  user.volatile.acted = 1
  if (FIRST_TURN_ONLY.has(move.id) && !firstTurn) {
    events.push({ t: 'fail', uid: user.uid, reason: 'firstTurn' })
    return
  }

  if (NEEDS_FOE_ATTACK.has(move.id)) {
    const foe = findCombatant(state, state.swapped?.[targetUid] ?? targetUid)
    const planned = foe && state.plans?.[foe.uid]
    const attacking = planned && getMove(planned)?.cls !== 'status'
    if (!foe || foe.fainted || !attacking || state.acted?.includes(foe.uid)) {
      events.push({ t: 'fail', uid: user.uid, reason: 'suckerPunch' })
      return
    }
  }

  const charging = user.volatile.charging
  const second = charging?.move === move.id
  if (second) delete user.volatile.charging

  let cost = 0
  // a locked rampage (Outrage…) is paid on its first turn only, like PP officially
  const rampage = user.volatile.locked?.move === move.id
  if (!move.struggle && !second && !rampage && !opts.free) {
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
    miss(events, user, null, 'noTarget', move)
    return
  }
  const from = state.aims?.[user.uid] ?? user.pos
  if (move.spatial === 'melee' && list.some(({ c, aim }) => spatialFactors(move, user, c, { aim, from }).outOfReach)) {
    miss(events, user, list[0].c, 'outOfReach', move)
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
  const landed = new Set()
  const actualReceivers = []
  if (special?.pre) special.pre({ state, user, target: list[0]?.c, move, events })
  for (const { c: original, aim: originalAim, sidestepped: originalSidestep } of list) {
    if (original.fainted) continue
    const guard = guardFor(state, user, original, move)
    const t = guard ?? original
    const aim = guard ? t.pos : originalAim
    const sidestepped = guard ? false : originalSidestep
    if (guard) events.push({ t: 'guard', uid: guard.uid, target: original.uid, move: move.id })
    if (move.cls === 'status') {
      if (!self && t.volatile.protect && move.flags.includes('protect')) {
        miss(events, user, t, 'protect')
        continue
      }
      if (!self && t.volatile.coat && move.flags.includes('reflectable')) {
        events.push({ t: 'volatile', uid: t.uid, name: 'magiccoat' })
        statusMove(state, t, move, user, events)
        hitAny = true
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
      const pStatus = !self && move.acc !== true ? hitChance(move, user, t, 4096, state) : true
      if (!rollHit(state.rng, pStatus)) {
        miss(events, user, t, 'accuracy', null, { chance: Math.round(pStatus) })
        continue
      }
      if (special?.run) {
        let failed = false
        const fail = (reason) => { failed = true; events.push({ t: 'fail', uid: user.uid, reason }); user.volatile.failedTurn = state.turn }
        const use = (id, tUid = null, who = user) => useMove(state, who, id, tUid ?? activeOf(state, 1 - who.side)[0]?.uid ?? null, events, { free: true })
        const mark = events.length
        special.run({ state, user, target: t, move, events, use, fail })
        // a rewrite (stats, type, ability, boosts) has no event of its own: say it, so the screen shows what the move did
        if (!failed && events.length === mark) events.push({ t: 'volatile', uid: self || move.target === 'self' ? user.uid : t.uid, name: `fx:${move.id}` })
        if (!failed) hitAny = true
        continue
      }
      statusMove(state, user, move, t, events)
      hitAny = true
      continue
    }
    if (t.volatile.protect && move.flags.includes('protect')) {
      miss(events, user, t, 'protect')
      protectPunish(state, user, t, move, events)
      continue
    }
    if (guardBlocks(state, user, t, move, Boolean(spread))) {
      miss(events, user, t, 'protect')
      continue
    }
    const why = special?.fail?.({ state, user, target: t, move, events, hit: 0, dealt: 0 })
    if (why) {
      events.push({ t: 'fail', uid: user.uid, reason: why })
      user.volatile.failedTurn = state.turn
      continue
    }
    const eff = moveEffectiveness(state, move, t)
    if (eff === 0 || (t.uid !== user.uid && runHook(state, 'onTryHit', { user, target: t, move, events, immune: false }, [[t, 'target']]).immune)) {
      events.push({ t: 'immune', uid: t.uid })
      continue
    }
    if (blocksPriority(state, user, t, move)) {
      miss(events, user, t, 'terrain')
      continue
    }
    if (move.id === 'dream-eater' && !hasStatus(t, 'slp')) {
      events.push({ t: 'immune', uid: t.uid })
      continue
    }
    let pHit = true
    const sp = spatialFactors(move, user, t, { aim })
    const dodging = Boolean(sidestepped || sp.dodged) && (state.streak?.[t.uid] ?? 0) <= DODGE_STREAK_LIMIT
    let grazePct = null
    if (dodging) {
      // Sidestepping lowers accuracy; if the reduced-accuracy shot still connects, damage is random 0..25% (0% = clean dodge).
      const reducedAcc = Math.round(sp.acc * DODGE_GRAZE_ACC)
      if (!rollHit(state.rng, (pHit = hitChance(move, user, t, reducedAcc, state)))) {
        miss(events, user, t, 'dodged')
        continue
      }
      grazePct = nextInt(state.rng, DODGE_GRAZE_MAX_PCT + 1)
      if (grazePct === 0) {
        miss(events, user, t, 'dodged')
        continue
      }
    } else if (move.ohko) {
      if (user.level < t.level) {
        miss(events, user, t, 'ohko')
        continue
      }
      if (!rollHit(state.rng, 30 + user.level - t.level)) {
        miss(events, user, t, 'accuracy')
        continue
      }
    } else if (!rollHit(state.rng, (pHit = hitChance(move, user, t, sp.acc, state)))) {
      miss(events, user, t, 'accuracy', null, { chance: pHit === true ? 100 : Math.round(pHit) })
      continue
    }
    special?.beforeHit?.({ state, user, target: t, move, events })
    const res = damagingHit(state, user, move, t, sp, Boolean(spread) && SPREAD !== 4096, events, grazePct, guard ? original : null, Boolean(guard) || Boolean(spread))
    const d = res.dealt
    const finalT = res.lastReceiver ?? t
    actualReceivers.push(...res.receivers)
    dealt += d
    if (d > 0) landed.add(finalT.uid)
    hitAny = true
    if (d > 0 && !finalT.fainted) secondaries(state, user, move, finalT, events)
    if (d > 0 && move.effect.volatile === 'partiallytrapped' && !finalT.fainted && !finalT.volatile.trap) { finalT.volatile.trap = 5 + nextInt(state.rng, 2); finalT.volatile.trapBy = move.id.replace(/-/g, '') }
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
    const koed = [...list.map((x) => x.c), ...actualReceivers].some((c) => c.fainted && c.uid !== user.uid)
    runHook(state, 'onAfterMove', { user, move, dealt, koed, events }, [[user, 'user']])
  }
  if (special?.after && move.cls !== 'status') special.after({ state, user, target: actualReceivers[0] ?? list[0]?.c, move, events, hit: landed.size > 0, dealt })
  if (user.volatile.charged && move.type === 'electric' && move.cls !== 'status') delete user.volatile.charged
  if (user.volatile.lockOn && move.id !== 'lock-on') delete user.volatile.lockOn
}
