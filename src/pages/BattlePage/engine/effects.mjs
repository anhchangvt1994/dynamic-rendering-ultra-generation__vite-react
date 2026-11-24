import { statusImmune } from './conditions.mjs'
import { ABILITIES } from './abilities.mjs'
import { runHook } from './hooks.mjs'
import { boostFactor, resolveSource, src } from './source.mjs'
import { nextInt } from './rng.mjs'
import { restoreOriginals } from './rewrite.mjs'
import { findCombatant } from './state.mjs'
import { freeSlot, hasStatus, rollTurns } from './statuses.mjs'

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

export function faint(state, c, events) {
  if (c.fainted) return
  restoreOriginals(c)
  c.hp = 0
  c.fainted = true
  c.volatile = {}
  events.push({ t: 'faint', uid: c.uid })
}

/** Remove HP (never below 0); emits `damage` and, if it was the last HP, `faint`. Returns the HP actually removed. */
export function damageTo(state, target, amount, events, meta = {}) {
  let amt = Math.max(0, Math.min(amount, target.hp))
  if (meta.by && !meta.cause && target.volatile.sub > 0 && !meta.ignoreSub) {
    const absorbed = Math.min(amt, target.volatile.sub)
    target.volatile.sub -= absorbed
    events.push({ t: 'damage', uid: target.uid, amount: 0, ...meta, source: resolveSource(meta), blocked: absorbed })
    if (target.volatile.sub <= 0) { delete target.volatile.sub; events.push({ t: 'cure', uid: target.uid, status: 'substitute', source: resolveSource({}, src('volatile', 'substitute')) }) }
    return 0
  }
  // a hit from a move that would knock out may be survived (Focus Sash, Sturdy…)
  if (meta.by && !meta.cause && amt >= target.hp && !meta.ohko) {
    const ctx = runHook(state, 'onLethal', { c: target, amount: amt, events }, [[target, 'target']])
    amt = Math.max(0, Math.min(ctx.amount, target.hp))
  }
  if (meta.by && !meta.cause && target.volatile.endure && amt >= target.hp) amt = Math.max(0, target.hp - 1)
  target.hp -= amt
  if (meta.by && !meta.cause && amt > 0) {
    target.volatile.hurt = { by: meta.by, amount: amt, cls: meta.cls, turn: state.turn }
    target.volatile.hurtTurn = state.turn
    target.volatile.hurtCount = (target.volatile.hurtCount ?? 0) + 1
  }
  events.push({ t: 'damage', uid: target.uid, amount: amt, ...meta, source: resolveSource(meta) })
  if (target.hp <= 0) {
    faint(state, target, events)
    const killer = meta.by && findCombatant(state, meta.by)
    if (killer && target.volatile.grudge && !meta.cause) { killer.energy = 0; events.push({ t: 'energy', uid: killer.uid, value: 0 }) }
    if (killer && state.destiny?.[target.uid] === state.turn) faint(state, killer, events)
  }
  else runHook(state, 'onUpdate', { c: target, events }, [[target, 'self']])
  return amt
}

/** Indirect damage (weather, poison, recoil…); Magic Guard cancels it and Poison Heal turns it into healing. */
export function chip(state, c, amount, events, cause) {
  if (c.fainted) return 0
  const ctx = runHook(state, 'onResidualDamage', { c, cause, cancel: false, heal: 0 }, [[c, 'self']])
  if (ctx.cancel) {
    if (ctx.heal) healTo(state, c, ctx.heal, events, { cause })
    return 0
  }
  return damageTo(state, c, Math.max(1, Math.floor(amount)), events, { cause })
}

export function healTo(state, c, amount, events, meta = {}) {
  const amt = c.volatile.healBlock > 0 ? 0 : Math.max(0, Math.min(amount, c.maxHp - c.hp))
  if (amt > 0 && !c.fainted) {
    c.hp += amt
    events.push({ t: 'heal', uid: c.uid, amount: amt, ...meta, source: resolveSource(meta) })
  }
  return amt
}

const IMMUNE_TYPE = { brn: ['fire'], par: ['electric'], psn: ['poison', 'steel'], tox: ['poison', 'steel'], frz: ['ice'] }

export const canInflict = (state, target, status) =>
  !target.fainted &&
  freeSlot(target, status) &&
  !statusImmune(state, target, status) &&
  !(state.field.safeguard?.[target.side] > 0) &&
  !(ABILITIES[target.ability]?.immuneStatus ?? []).includes(status) &&
  !(IMMUNE_TYPE[status] ?? []).some((t) => target.types.includes(t))

/** Add a status next to the ones already held; false when it is held, immune, or a second poison. Lasts 2–7 turns (seeded). */
export function inflictStatus(state, target, status, events, source) {
  if (!canInflict(state, target, status)) return false
  target.statuses[status] = rollTurns(state.rng)
  if (status === 'tox') target.statusTurns = 1
  events.push({ t: 'status', uid: target.uid, status, by: source?.uid ?? null, source: resolveSource({}, src('status', status)) })
  runHook(state, 'onUpdate', { c: target, events }, [[target, 'self']])
  return true
}

/** Remove one status (or, with no id, every one); each emits its own `cure`. Returns whether anything was removed. */
export function cureStatus(c, events, only) {
  const ids = only ? (Array.isArray(only) ? only : [only]).filter((id) => hasStatus(c, id)) : Object.keys(c.statuses)
  for (const id of ids) {
    delete c.statuses[id]
    events.push({ t: 'cure', uid: c.uid, status: id, source: resolveSource({}, src('status', id)) })
  }
  if (!hasStatus(c, 'tox')) c.statusTurns = 0
  return ids.length > 0
}

export function confuse(state, target, events) {
  if (target.fainted || target.volatile.confusion || state.field.terrain === 'misty' || target.ability === 'owntempo') return false
  target.volatile.confusion = rollTurns(state.rng)
  events.push({ t: 'volatile', uid: target.uid, name: 'confusion' })
  return true
}

/** Stat stage changes, clamped to ±6; emits one `boost` per stat that actually moved. */
const STAGE_KEY = { accuracy: 'acc', evasion: 'eva' }
export function applyBoosts(state, target, boosts, events, source = null) {
  for (const [key, delta] of Object.entries(boosts)) {
    const stat = STAGE_KEY[key] ?? key
    if (!(stat in target.boosts) || target.fainted) continue
    if (delta < 0 && source && source.side !== target.side && state.field.mist?.[target.side] > 0) continue
    const next = clamp(target.boosts[stat] + delta, -6, 6)
    const stages = next - target.boosts[stat]
    if (stages === 0) continue
    target.boosts[stat] = next
    events.push({ t: 'boost', uid: target.uid, stat, stages, factor: boostFactor(stat, next), source: resolveSource({}, src('move', 'boost')) })
    if (stages < 0) runHook(state, 'onStatDrop', { source, stat, stages, events }, [[target, 'self']])
  }
}
