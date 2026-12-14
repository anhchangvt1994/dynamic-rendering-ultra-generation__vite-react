import { MOVES } from '../data/battle-data.mjs'
import { heldItemOf } from '../heldItems.mjs'
import { suggestRolesFor } from '../auto/roles.mjs'
import { analyze, statsOf, typesOf, TYPES } from './analyze.mjs'

/**
 * At most a few safe changes for a team. Pure data: each suggestion carries the action that applies it and the one that
 * undoes it; the screen performs them. Gains rank suggestions against each other and are never shown as a rate.
 */
export const GAIN = { item: 0.5, roleMissing: 1, roleDisagree: 0.25 }
export const MAX_SUGGESTIONS = 3
export const MAX_PER_KIND = { swap: 1, role: 1, item: 2 }
const KIND_ORDER = ['swap', 'role', 'item']

const moveOf = (m) => (m && typeof m === 'object' ? (MOVES[m.id] ?? m) : MOVES[m]) ?? null
const attackTypesOf = (m) => (m.moves ?? []).map(moveOf).filter((mv) => mv && mv.cls !== 'status' && Number(mv.power) > 0 && TYPES.includes(mv.type)).map((mv) => mv.type)
const bulkOf = (m) => { const s = statsOf(m); return s.hp * (s.def + s.spd) }
const copyRole = (r) => (r ? { primary: r.primary, secondary: r.secondary ?? null } : null)

function itemSuggestions(members, stock) {
  const left = { ...stock }
  const out = []
  for (const m of members) {
    if (m.item) continue
    const own = typesOf(m)
    const attacks = new Set(attackTypesOf(m))
    const id = Object.keys(left).find((itemId) => left[itemId] > 0 && own.includes(heldItemOf(itemId)?.type) && attacks.has(heldItemOf(itemId)?.type))
    if (!id) continue
    left[id] -= 1
    out.push({
      id: `item:${m.uid}:${id}`, kind: 'item', gain: GAIN.item,
      params: { uid: m.uid, itemId: id, type: heldItemOf(id).type },
      apply: { type: 'equip', uid: m.uid, itemId: id },
      undo: { type: 'equip', uid: m.uid, itemId: null },
    })
  }
  return out
}

function roleSuggestion(members, config, before) {
  const entry = (uid) => config?.rolesByPokemon?.[uid] ?? null
  const make = (uid, next, reason, gain) => ({
    id: `role:${uid}:${next.primary}`, kind: 'role', gain,
    params: { uid, from: before.roles.byUid[uid]?.primary ?? null, to: next.primary, reason },
    apply: { type: 'role', uid, next },
    undo: { type: 'role', uid, next: copyRole(entry(uid)) },
  })
  const current = (uid) => before.roles.byUid[uid] ?? { primary: null, secondary: null }
  // with a single Pokémon "no front line" or "no carry" says nothing useful, so only a disagreement can be suggested
  const several = members.length >= 2
  if (several && !before.roles.hasFront) {
    const tank = [...members].sort((a, b) => bulkOf(b) - bulkOf(a))[0]
    const prev = current(tank.uid)
    return make(tank.uid, { primary: 'tank', secondary: prev.secondary === 'tank' ? null : prev.secondary ?? null }, 'noFront', GAIN.roleMissing)
  }
  if (several && !before.roles.hasCarry) {
    const power = (m) => { const s = statsOf(m); return Math.max(s.atk, s.spa) }
    const carry = [...members].sort((a, b) => power(b) - power(a))[0]
    const s = statsOf(carry)
    const prev = current(carry.uid)
    const primary = s.atk >= s.spa ? 'brawler' : 'ranged'
    return make(carry.uid, { primary, secondary: prev.secondary === primary ? null : prev.secondary ?? null }, 'noCarry', GAIN.roleMissing)
  }
  for (const m of members) {
    const saved = entry(m.uid)
    if (!saved) continue
    const suggested = suggestRolesFor({ species: m.species, stats: statsOf(m), moves: m.moves ?? [] })
    if (suggested.primary && suggested.primary !== saved.primary) {
      return make(m.uid, { primary: suggested.primary, secondary: suggested.secondary ?? null }, 'disagree', GAIN.roleDisagree)
    }
  }
  return null
}

function swapSuggestion(members, config, candidates, slots, before) {
  const uids = members.map((m) => m.uid)
  const inTeam = new Set(uids)
  const free = members.length < slots
  const score = (roster) => {
    const after = analyze(roster, config)
    return { after, gain: (before.exposed.length - after.exposed.length) + (before.uncovered.length - after.uncovered.length) }
  }
  let best = null
  for (const c of candidates ?? []) {
    if (!c || inTeam.has(c.uid)) continue
    const options = free ? [{ roster: [...members, c], list: [...uids, c.uid], out: null }]
      : members.map((m, i) => ({ roster: members.map((x, j) => (j === i ? c : x)), list: uids.map((u, j) => (j === i ? c.uid : u)), out: m.uid }))
    for (const o of options) {
      const { after, gain } = score(o.roster)
      if (gain < 1) continue
      if (!best || gain > best.gain || (gain === best.gain && (c.level ?? 0) > (best.level ?? 0))) {
        best = { gain, level: c.level ?? 0, c, o, after }
      }
    }
  }
  if (!best) return null
  return {
    id: `swap:${best.c.uid}:${best.o.out ?? 'free'}`, kind: 'swap', gain: best.gain,
    params: {
      inUid: best.c.uid, outUid: best.o.out,
      exposed: [before.exposed.length, best.after.exposed.length],
      uncovered: [before.uncovered.length, best.after.uncovered.length],
    },
    apply: { type: 'team', members: best.o.list },
    undo: { type: 'team', members: uids },
  }
}

/** ctx: { config, stock: { itemId: copies }, candidates: eligible members outside the team, slots } */
export function suggest(members, ctx = {}) {
  const team = (members ?? []).filter(Boolean)
  if (!team.length) return []
  const { config = null, stock = {}, candidates = [], slots = team.length } = ctx
  const before = analyze(team, config)
  const all = [
    swapSuggestion(team, config, candidates, slots, before),
    roleSuggestion(team, config, before),
    ...itemSuggestions(team, stock),
  ].filter(Boolean)
  all.sort((a, b) => b.gain - a.gain || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
  const taken = { swap: 0, role: 0, item: 0 }
  const out = []
  for (const s of all) {
    if (out.length >= MAX_SUGGESTIONS) break
    if (taken[s.kind] >= MAX_PER_KIND[s.kind]) continue
    taken[s.kind] += 1
    out.push(s)
  }
  return out
}
