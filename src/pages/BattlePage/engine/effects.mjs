import { statusImmune } from './conditions.mjs'
import { ABILITIES } from './abilities.mjs'
import { runHook } from './hooks.mjs'
import { nextInt } from './rng.mjs'

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

export function faint(state, c, events) {
  if (c.fainted) return
  c.hp = 0
  c.fainted = true
  c.volatile = {}
  events.push({ t: 'faint', uid: c.uid })
}

/** Remove HP (never below 0); emits `damage` and, if it was the last HP, `faint`. Returns the HP actually removed. */
export function damageTo(state, target, amount, events, meta = {}) {
  let amt = Math.max(0, Math.min(amount, target.hp))
  // a hit from a move that would knock out may be survived (Focus Sash, Sturdy…)
  if (meta.by && !meta.cause && amt >= target.hp && !meta.ohko) {
    const ctx = runHook(state, 'onLethal', { c: target, amount: amt, events }, [[target, 'target']])
    amt = Math.max(0, Math.min(ctx.amount, target.hp))
  }
  target.hp -= amt
  events.push({ t: 'damage', uid: target.uid, amount: amt, ...meta })
  if (target.hp <= 0) faint(state, target, events)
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
  const amt = Math.max(0, Math.min(amount, c.maxHp - c.hp))
  if (amt > 0 && !c.fainted) {
    c.hp += amt
    events.push({ t: 'heal', uid: c.uid, amount: amt, ...meta })
  }
  return amt
}

const IMMUNE_TYPE = { brn: ['fire'], par: ['electric'], psn: ['poison', 'steel'], tox: ['poison', 'steel'], frz: ['ice'] }

export const canInflict = (state, target, status) =>
  !target.fainted &&
  !target.status &&
  !statusImmune(state, target, status) &&
  !(ABILITIES[target.ability]?.immuneStatus ?? []).includes(status) &&
  !(IMMUNE_TYPE[status] ?? []).some((t) => target.types.includes(t))

/** Give a major status; false when the target already has one or is immune. */
export function inflictStatus(state, target, status, events, source) {
  if (!canInflict(state, target, status)) return false
  target.status = status
  target.statusTurns = status === 'slp' ? 2 + nextInt(state.rng, 3) : status === 'tox' ? 1 : 0
  events.push({ t: 'status', uid: target.uid, status, by: source?.uid ?? null })
  runHook(state, 'onUpdate', { c: target, events }, [[target, 'self']])
  return true
}

export function cureStatus(c, events) {
  if (!c.status) return
  events.push({ t: 'cure', uid: c.uid, status: c.status })
  c.status = null
  c.statusTurns = 0
}

export function confuse(state, target, events) {
  if (target.fainted || target.volatile.confusion || state.field.terrain === 'misty' || target.ability === 'owntempo') return false
  target.volatile.confusion = 2 + nextInt(state.rng, 4)
  events.push({ t: 'volatile', uid: target.uid, name: 'confusion' })
  return true
}

/** Stat stage changes, clamped to ±6; emits one `boost` per stat that actually moved. */
export function applyBoosts(state, target, boosts, events, source = null) {
  for (const [stat, delta] of Object.entries(boosts)) {
    if (!(stat in target.boosts) || target.fainted) continue
    const next = clamp(target.boosts[stat] + delta, -6, 6)
    const stages = next - target.boosts[stat]
    if (stages === 0) continue
    target.boosts[stat] = next
    events.push({ t: 'boost', uid: target.uid, stat, stages })
    if (stages < 0) runHook(state, 'onStatDrop', { source, stat, stages, events }, [[target, 'self']])
  }
}
