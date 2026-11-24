// Damaging moves whose power, hit count, damage or aftermath depends on the situation. Each entry may define
// pre(c) · fail(c) → reason · power(c) → number · hits(c) → number · fixed(c) → number · after(c): c = { state, user, target, move, events, hit, dealt }.
import { MOVES, SPECIES } from '../data/battle-data.mjs'
import { chip, faint, applyBoosts, confuse } from './effects.mjs'
import { effectiveSpeed } from './order.mjs'
import { nextInt } from './rng.mjs'
import { flinch } from './gate.mjs'
import { autoReserve, swapForced } from './swap.mjs'

const weightOf = (c) => SPECIES[c.species]?.weight ?? 100
const statuses = (c) => Object.keys(c.statuses).length
const hurtNow = (state, c) => c.volatile.hurtTurn === state.turn
const ratio = (c) => c.hp / c.maxHp
const positive = (c) => Object.values(c.boosts).reduce((n, v) => n + Math.max(0, v), 0)
const fainted = (state, c) => state.sides[c.side].team.filter((m) => m.fainted).length
const byHp = (cur, max) => { const p = Math.floor((48 * cur) / max); return p <= 1 ? 200 : p <= 4 ? 150 : p <= 9 ? 100 : p <= 16 ? 80 : p <= 32 ? 40 : 20 }
const lowKick = (w) => (w < 100 ? 20 : w < 250 ? 40 : w < 500 ? 60 : w < 1000 ? 80 : w < 2000 ? 100 : 120)
const heavy = (a, b) => { const r = a / b; return r >= 5 ? 120 : r >= 4 ? 100 : r >= 3 ? 80 : r >= 2 ? 60 : 40 }
const ownSpeed = (state, c) => Math.max(1, effectiveSpeed(state, c))
const streak = (key) => ({ pre: ({ state, user }) => { const v = user.volatile[key]; user.volatile[key] = { turn: state.turn, n: v && v.turn === state.turn - 1 ? v.n + 1 : 0 } } })
const switchUser = ({ state, user, events, hit }) => {
  if (!hit || user.fainted) return
  const next = autoReserve(state, user.side)
  if (next) swapForced(state, user.uid, next, events)
}
const dragOut = ({ state, target, events, hit }) => {
  if (!hit || target.fainted) return
  const next = autoReserve(state, target.side)
  if (next) swapForced(state, target.uid, next, events)
}
const selfFaint = ({ state, user, events }) => faint(state, user, events)
const crash = ({ state, user, events, hit }) => { if (!hit && !user.fainted) chip(state, user, user.maxHp / 2, events, 'crash') }
const lockIn = {
  pre: ({ state, user, move }) => { if (!user.volatile.locked) user.volatile.locked = { move: move.id, turns: 2 + nextInt(state.rng, 2) } },
  after: ({ state, user, events }) => {
    const l = user.volatile.locked
    if (l && --l.turns <= 0) {
      delete user.volatile.locked
      confuse(state, user, events)
    }
  },
}

export const DAMAGE = {
  acrobatics: { power: ({ user }) => (user.item && !user.itemUsed ? 55 : 110) },
  assurance: { power: ({ state, target }) => (hurtNow(state, target) ? 120 : 60) },
  avalanche: { power: ({ state, user }) => (hurtNow(state, user) ? 120 : 60) },
  payback: { power: ({ state, target }) => (state.acted?.includes(target.uid) ? 100 : 50) },
  hex: { power: ({ target }) => (statuses(target) ? 130 : 65) },
  'last-respects': { power: ({ state, user }) => 50 + 50 * fainted(state, user) },
  'power-trip': { power: ({ user }) => 20 + 20 * positive(user) },
  'stored-power': { power: ({ user }) => 20 + 20 * positive(user) },
  'rage-fist': { power: ({ user }) => 50 + 50 * Math.min(6, user.volatile.hurtCount ?? 0) },
  'rising-voltage': { power: ({ state, target }) => (state.field.terrain === 'electric' && !target.types.includes('flying') ? 140 : 70) },
  'stomping-tantrum': { power: ({ state, user }) => (user.volatile.failedTurn === state.turn - 1 ? 150 : 75) },
  'temper-flare': { power: ({ state, user }) => (user.volatile.failedTurn === state.turn - 1 ? 150 : 75) },
  'crush-grip': { power: ({ target }) => Math.max(1, Math.floor((120 * target.hp) / target.maxHp)) },
  'hard-press': { power: ({ target }) => Math.max(1, Math.floor((100 * target.hp) / target.maxHp)) },
  eruption: { power: ({ user }) => Math.max(1, Math.floor((150 * user.hp) / user.maxHp)) },
  'water-spout': { power: ({ user }) => Math.max(1, Math.floor((150 * user.hp) / user.maxHp)) },
  'dragon-energy': { power: ({ user }) => Math.max(1, Math.floor((150 * user.hp) / user.maxHp)) },
  flail: { power: ({ user }) => byHp(user.hp, user.maxHp) },
  reversal: { power: ({ user }) => byHp(user.hp, user.maxHp) },
  'grass-knot': { power: ({ target }) => lowKick(weightOf(target)) },
  'low-kick': { power: ({ target }) => lowKick(weightOf(target)) },
  'heavy-slam': { power: ({ user, target }) => heavy(weightOf(user), weightOf(target)) },
  'heat-crash': { power: ({ user, target }) => heavy(weightOf(user), weightOf(target)) },
  'electro-ball': { power: ({ state, user, target }) => { const r = ownSpeed(state, user) / ownSpeed(state, target); return r >= 4 ? 150 : r >= 3 ? 120 : r >= 2 ? 80 : r >= 1 ? 60 : 40 } },
  'gyro-ball': { power: ({ state, user, target }) => Math.min(150, Math.floor((25 * ownSpeed(state, target)) / ownSpeed(state, user)) + 1) },
  'echoed-voice': {
    pre: ({ state, user }) => { const e = state.field.echo; user.volatile.echoN = e && e.turn >= state.turn - 1 ? e.n : 0; state.field.echo = { turn: state.turn, n: user.volatile.echoN + 1 } },
    power: ({ user }) => 40 * Math.min(1 + (user.volatile.echoN ?? 0), 5),
  },
  'fury-cutter': { ...streak('fury'), power: ({ user }) => 40 * 2 ** Math.min(user.volatile.fury?.n ?? 0, 4) },
  rollout: { ...streak('roll'), power: ({ user }) => 30 * 2 ** Math.min(user.volatile.roll?.n ?? 0, 4) },
  'triple-axel': { power: ({ hit }) => 20 * (hit + 1) },
  'triple-kick': { power: ({ hit }) => 10 * (hit + 1) },
  'beat-up': { hits: ({ state, user }) => Math.max(1, state.sides[user.side].team.filter((m) => !m.fainted).length), power: () => 10 },
  'water-shuriken': {},
  round: { power: () => 60 },
  'fire-pledge': { power: () => 80 },
  'grass-pledge': { power: () => 80 },
  'water-pledge': { power: () => 80 },
  'tera-blast': {},
  'super-fang': { fixed: ({ target }) => Math.max(1, Math.floor(target.hp / 2)) },
  ruination: { fixed: ({ target }) => Math.max(1, Math.floor(target.hp / 2)) },
  endeavor: { fail: ({ user, target }) => (user.hp >= target.hp ? 'endeavor' : null), fixed: ({ user, target }) => target.hp - user.hp },
  'final-gambit': { fixed: ({ user }) => user.hp, after: ({ state, user, events }) => faint(state, user, events) },
  counter: { fail: ({ state, user, target }) => (user.volatile.hurt?.turn === state.turn && user.volatile.hurt.cls === 'physical' && user.volatile.hurt.by === target.uid ? null : 'counter'), fixed: ({ user }) => user.volatile.hurt.amount * 2 },
  'mirror-coat': { fail: ({ state, user, target }) => (user.volatile.hurt?.turn === state.turn && user.volatile.hurt.cls === 'special' && user.volatile.hurt.by === target.uid ? null : 'counter'), fixed: ({ user }) => user.volatile.hurt.amount * 2 },
  'metal-burst': { fail: ({ state, user, target }) => (user.volatile.hurt?.turn === state.turn && user.volatile.hurt.by === target.uid ? null : 'counter'), fixed: ({ user }) => Math.floor(user.volatile.hurt.amount * 1.5) },
  comeuppance: { fail: ({ state, user, target }) => (user.volatile.hurt?.turn === state.turn && user.volatile.hurt.by === target.uid ? null : 'counter'), fixed: ({ user }) => Math.floor(user.volatile.hurt.amount * 1.5) },
  'u-turn': { after: switchUser },
  // stats reset on the target it hits (official: after damage, the target's stat stages all become 0)
  'clear-smog': {
    after: ({ state, target, events, hit }) => {
      if (!hit || !target || target.fainted) return
      const back = Object.fromEntries(Object.entries(target.boosts).filter(([, n]) => n !== 0).map(([k, n]) => [k, -n]))
      if (Object.keys(back).length) applyBoosts(state, target, back, events)
      events.push({ t: 'volatile', uid: target.uid, name: 'clearsmog' })
    },
  },
  // steals the target's raised stages before it strikes, so the stolen attack counts (official order)
  'spectral-thief': {
    beforeHit: ({ state, user, target, events }) => {
      const gain = Object.fromEntries(Object.entries(target.boosts).filter(([, n]) => n > 0))
      if (!Object.keys(gain).length) return
      applyBoosts(state, target, Object.fromEntries(Object.entries(gain).map(([k, n]) => [k, -n])), events)
      applyBoosts(state, user, gain, events)
      events.push({ t: 'volatile', uid: user.uid, name: 'spectralthief' })
    },
  },
  // after a hit, Normal moves become Electric for the rest of the turn (Ion Deluge)
  'plasma-fists': {
    after: ({ state, events, hit }) => {
      if (!hit || state.field.ionDeluge === state.turn) return
      state.field.ionDeluge = state.turn
      events.push({ t: 'field', name: 'ionDeluge', on: true })
    },
  },
  'volt-switch': { after: switchUser },
  'flip-turn': { after: switchUser },
  'dragon-tail': { after: dragOut },
  'circle-throw': { after: dragOut },
  explosion: { after: selfFaint },
  'self-destruct': { after: selfFaint },
  'misty-explosion': { after: selfFaint },
  memento: { after: ({ state, user, target, events }) => { applyBoosts(state, target, { atk: -2, spa: -2 }, events); faint(state, user, events) } },
  'steel-beam': { after: ({ state, user, events, hit }) => hit && chip(state, user, user.maxHp / 2, events, 'recoil') },
  'high-jump-kick': { after: crash },
  'axe-kick': { after: crash },
  'supercell-slam': { after: crash },
  'focus-punch': { fail: ({ state, user }) => (hurtNow(state, user) ? 'focus' : null) },
  'beak-blast': {},
  belch: { fail: ({ user }) => (user.itemUsed && /berry$/.test(user.item ?? '') ? null : 'belch') },
  'last-resort': { fail: ({ user }) => { const used = user.volatile.used ?? []; return user.moves.length > 1 && user.moves.every((m) => m.id === 'last-resort' || used.includes(m.id)) ? null : 'lastresort' } },
  outrage: lockIn,
  thrash: lockIn,
  'petal-dance': lockIn,
  'raging-fury': lockIn,
  snore: { fail: ({ user }) => ('slp' in user.statuses ? null : 'snore') },
  'spit-up': {
    fail: ({ user }) => (user.volatile.stock ? null : 'spitup'),
    power: ({ user }) => 100 * (user.volatile.stock ?? 1),
    after: ({ state, user, events }) => { const b = user.volatile.stockBoost ?? 0; delete user.volatile.stock; delete user.volatile.stockBoost; if (b) applyBoosts(state, user, { def: -b, spd: -b }, events) },
  },
  'steel-roller': { fail: ({ state }) => (state.field.terrain ? null : 'terrain'), after: ({ state, events }) => { const t = state.field.terrain; state.field.terrain = null; state.field.terrainTurns = 0; events.push({ t: 'terrainEnd', terrain: t }) } },
  poltergeist: { fail: ({ target }) => (target.item && !target.itemUsed ? null : 'poltergeist') },
  thunderclap: { fail: ({ state, target }) => { const m = state.plans?.[target.uid]; return m && !state.acted?.includes(target.uid) && MOVES[m]?.cls !== 'status' ? null : 'thunderclap' } },
  'upper-hand': { fail: ({ state, target }) => { const planned = state.plans?.[target.uid]; return planned && !state.acted?.includes(target.uid) ? null : 'upperhand' }, after: ({ state, target, hit }) => { if (hit && !target.fainted && target.ability !== 'innerfocus') flinch(state, target) } },
}
