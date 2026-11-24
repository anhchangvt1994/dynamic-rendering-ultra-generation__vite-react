// Status moves with a rule of their own. A handler gets c = { state, user, target, move, events, use, fail }:
// `use(moveId, targetUid)` plays another move for the user, `fail(reason)` reports that the move did nothing.
import { MOVES } from '../data/battle-data.mjs'
import { energyCost } from './constants.mjs'
import { applyBoosts, chip, cureStatus, faint, healTo } from './effects.mjs'
import { setWeather } from './field.mjs'
import { nextInt } from './rng.mjs'
import { setAbility, setMoves, setStat, setTypes } from './rewrite.mjs'
import { allActive } from './state.mjs'
import { autoReserve, swapForced } from './swap.mjs'
import { guardsOf, sideBag } from './lingering.mjs'

const STATS = ['atk', 'def', 'spa', 'spd', 'spe']
const ALL_TYPES = ['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy']
const half = (c) => Math.floor(c.maxHp / 2)
const team = (state, c) => state.sides[c.side].team
const allyOf = (state, c) => allActive(state).find((m) => m.side === c.side && m.uid !== c.uid && !m.fainted)
const lastOf = (c) => c.volatile.lastMove
const heal = ({ state, user, events }, n, cause) => healTo(state, user, n, events, { cause })
const weatherHeal = (state) => ({ sun: 2 / 3, rain: 1 / 4, sand: 1 / 4, snow: 1 / 4 })[state.field.weather] ?? 1 / 2
const cureAll = (state, c, events) => team(state, c).forEach((m) => !m.fainted && cureStatus(m, events))
const swapBoosts = (a, b, keys) => keys.forEach((k) => ([a.boosts[k], b.boosts[k]] = [b.boosts[k], a.boosts[k]]))
const avg = (a, b) => Math.floor((a + b) / 2)
const dragTarget = ({ state, target, events, fail }) => {
  const next = autoReserve(state, target.side)
  if (!next || !swapForced(state, target.uid, next, events)) fail('noreserve')
}
const flag = (name) => ({ user, events }) => { user.volatile[name] = 1; events.push({ t: 'volatile', uid: user.uid, name }) }
const onTarget = (name, value = 1) => ({ target, events, fail }) => {
  if (target.volatile[name]) return fail(name)
  target.volatile[name] = value
  events.push({ t: 'volatile', uid: target.uid, name })
}
const pass = ['sub', 'aquaRing', 'ingrain', 'focusEnergy', 'leechSeed', 'cursed', 'lockOn', 'magnetRise']
const shield = (kind) => (c) => {
  const { state, user, events } = c
  const n = Math.min(user.volatile.stall ?? 0, 6)
  if (n > 0 && nextInt(state.rng, 3 ** n) !== 0) { user.volatile.stall = 0; return c.fail('protect') }
  user.volatile.protect = 1
  user.volatile.protectKind = kind
  user.volatile.stall = n + 1
  events.push({ t: 'protect', uid: user.uid })
}
const leave = (extra) => (c) => {
  const next = autoReserve(c.state, c.user.side)
  if (!next) return c.fail('noreserve')
  extra?.(c)
  swapForced(c.state, c.user.uid, next, c.events, { pass: c.pass ?? null })
}
const hazardSide = (state, side) => state.field.hazards[side]
const clearHazards = (state, side, events) => {
  for (const k of Object.keys(hazardSide(state, side))) { delete hazardSide(state, side)[k]; events.push({ t: 'field', name: k, side, on: false }) }
}
const GUARD = (key) => ({ state, user, events }) => { guardsOf(state)[user.side][key] = 1; events.push({ t: 'field', name: `${key}guard`, side: user.side, on: true }) }

export const STATUS = {
  'aqua-ring': { run: flag('aquaRing') },
  ingrain: { run: flag('ingrain') },
  attract: { run: (c) => (c.target.volatile.attract ? c.fail('attract') : onTarget('attract', c.user.uid)(c)) },
  curse: {
    run: (c) => {
      const { state, user, target, events } = c
      if (!user.types.includes('ghost')) return applyBoosts(state, user, { atk: 1, def: 1, spe: -1 }, events)
      if (target.volatile.cursed) return c.fail('curse')
      chip(state, user, half(user), events, 'curse')
      target.volatile.cursed = 1
      events.push({ t: 'volatile', uid: target.uid, name: 'curse' })
    },
  },
  'destiny-bond': { run: ({ state, user, events }) => { (state.destiny ??= {})[user.uid] = state.turn; events.push({ t: 'volatile', uid: user.uid, name: 'destinybond' }) } },
  endure: { run: (c) => { shield('endure')(c); if (c.user.volatile.protect) { delete c.user.volatile.protect; c.user.volatile.endure = 1 } } },
  'baneful-bunker': { run: shield('poison') },
  'burning-bulwark': { run: shield('burn') },
  'spiky-shield': { run: shield('spiky') },
  'silk-trap': { run: shield('silk') },
  'follow-me': { run: ({ user, events }) => { user.volatile.redirect = 1; events.push({ t: 'volatile', uid: user.uid, name: 'redirect' }) } },
  'rage-powder': { run: ({ user, events }) => { user.volatile.redirect = 1; events.push({ t: 'volatile', uid: user.uid, name: 'redirect' }) } },
  // official target: one ally only (PokéAPI 'ally'); with no partner on the field it fails
  'aromatic-mist': { run: ({ state, user, events, fail }) => { const a = allyOf(state, user); if (!a) return fail('nofriend'); applyBoosts(state, a, { spd: 1 }, events) } },
  'helping-hand': { run: ({ state, user, fail }) => { const a = allyOf(state, user); if (!a || state.acted?.includes(a.uid)) return fail('nofriend'); a.volatile.helped = 1 } },
  'ally-switch': { run: ({ state, user, fail }) => { const a = allyOf(state, user); if (!a) return fail('nofriend');[user.pos, a.pos] = [a.pos, user.pos] } },
  'after-you': { run: ({ state, user, fail }) => { const a = allyOf(state, user); const q = state.queue; const i = q?.findIndex((x, k) => k > state.cursor && x.uid === a?.uid && x.phase === 0 && x.use); if (!a || !q || i < 0) return fail('nofriend'); q.splice(state.cursor + 1, 0, ...q.splice(i, 1)) } },
  quash: { run: ({ state, target, fail }) => { const q = state.queue; const i = q?.findIndex((x, k) => k > state.cursor && x.uid === target.uid && x.phase === 0 && x.use); if (!q || i < 0) return fail('quash'); q.push(...q.splice(i, 1)) } },
  instruct: { run: ({ target, use, fail }) => (lastOf(target) ? use(lastOf(target), null, target) : fail('instruct')) },
  copycat: { run: ({ state, use, fail }) => (state.lastMove && state.lastMove !== 'copycat' && MOVES[state.lastMove] && !MOVES[state.lastMove].unsupported ? use(state.lastMove) : fail('copycat')) },
  metronome: {
    run: ({ state, use }) => {
      const pool = Object.values(MOVES).filter((m) => !m.unsupported && m.flags.includes('metronome') && m.id !== 'metronome')
      use(pool[nextInt(state.rng, pool.length)].id)
    },
  },
  'sleep-talk': {
    run: ({ state, user, use, fail }) => {
      if (!('slp' in user.statuses)) return fail('sleeptalk')
      const pool = user.moves.filter((m) => m.id !== 'sleep-talk' && MOVES[m.id] && !MOVES[m.id].unsupported)
      if (!pool.length) return fail('sleeptalk')
      user.volatile.sleepTalking = 1
      use(pool[nextInt(state.rng, pool.length)].id)
      delete user.volatile.sleepTalking
    },
  },
  mimic: { run: ({ user, target, events, fail }) => { const id = lastOf(target); if (!id || !MOVES[id] || MOVES[id].unsupported || user.moves.some((m) => m.id === id)) return fail('mimic'); setMoves(user, user.moves.map((m) => (m.id === 'mimic' ? { id, energyCost: energyCost(MOVES[id].pp) } : m))); events.push({ t: 'volatile', uid: user.uid, name: 'mimic' }) } },
  sketch: { run: ({ user, target, fail }) => { const id = lastOf(target); if (!id || !MOVES[id] || MOVES[id].unsupported || user.moves.some((m) => m.id === id)) return fail('sketch'); setMoves(user, user.moves.map((m) => (m.id === 'sketch' ? { id, energyCost: energyCost(MOVES[id].pp) } : m))) } },
  transform: {
    run: ({ user, target, events }) => {
      setTypes(user, target.types)
      setAbility(user, target.ability)
      for (const s of STATS) setStat(user, s, target.stats[s])
      setMoves(user, target.moves.map((m) => ({ ...m })))
      user.boosts = { ...target.boosts }
      events.push({ t: 'volatile', uid: user.uid, name: 'transform' })
    },
  },
  'role-play': { run: ({ user, target, fail }) => (target.ability ? setAbility(user, target.ability) : fail('roleplay')) },
  doodle: { run: ({ user, target, fail }) => (target.ability ? setAbility(user, target.ability) : fail('doodle')) },
  entrainment: { run: ({ user, target, fail }) => (user.ability ? setAbility(target, user.ability) : fail('entrainment')) },
  'skill-swap': { run: ({ user, target }) => { const a = user.ability; setAbility(user, target.ability); setAbility(target, a) } },
  'simple-beam': { run: ({ target }) => setAbility(target, 'simple') },
  'worry-seed': { run: ({ target }) => setAbility(target, 'insomnia') },
  'gastro-acid': { run: ({ target, fail }) => (target.ability ? setAbility(target, null) : fail('gastroacid')) },
  conversion: { run: ({ user, fail }) => { const t = MOVES[user.moves[0]?.id]?.type; if (!t || user.types.length === 1 && user.types[0] === t) return fail('conversion'); setTypes(user, [t]) } },
  'conversion-2': { run: ({ state, user, target, fail }) => { const last = MOVES[lastOf(target)]; if (!last) return fail('conversion'); const t = ALL_TYPES.find((x) => state.typeChart?.[last.type]?.[x] === 0 || x !== last.type && ALL_TYPES.indexOf(x) % 3 === 0); setTypes(user, [t]) } },
  'reflect-type': { run: ({ user, target }) => setTypes(user, target.types) },
  soak: { run: ({ target, fail }) => (target.types.length === 1 && target.types[0] === 'water' ? fail('soak') : setTypes(target, ['water'])) },
  'forests-curse': { run: ({ target, fail }) => (target.types.includes('grass') ? fail('curse') : setTypes(target, [...target.types, 'grass'])) },
  'magic-powder': { run: ({ target }) => setTypes(target, ['psychic']) },
  trick: { run: ({ user, target, fail }) => { if (!user.item && !target.item) return fail('trick'); [user.item, target.item] = [target.item, user.item];[user.itemUsed, target.itemUsed] = [false, false] } },
  switcheroo: { run: ({ user, target, fail }) => { if (!user.item && !target.item) return fail('trick'); [user.item, target.item] = [target.item, user.item];[user.itemUsed, target.itemUsed] = [false, false] } },
  recycle: { run: ({ user, fail }) => (user.item && user.itemUsed ? (user.itemUsed = false) : fail('recycle')) },
  'corrosive-gas': { run: ({ target, fail }) => (target.item && !target.itemUsed ? (target.itemUsed = true) : fail('corrosive')) },
  'stuff-cheeks': { run: ({ state, user, events, fail }) => { if (!/berry$/.test(user.item ?? '') || user.itemUsed) return fail('stuffcheeks'); user.itemUsed = true; applyBoosts(state, user, { def: 2 }, events) } },
  teatime: { run: ({ state, events, fail }) => { const eaters = allActive(state).filter((c) => /berry$/.test(c.item ?? '') && !c.itemUsed); if (!eaters.length) return fail('teatime'); eaters.forEach((c) => { c.itemUsed = true; healTo(state, c, Math.floor(c.maxHp / 4), events, { cause: 'teatime' }) }) } },
  disable: { run: ({ target, events, fail }) => { const move = lastOf(target); if (!move || target.volatile.disabled) return fail('disable'); target.volatile.disabled = { move, turns: 4 }; events.push({ t: 'volatile', uid: target.uid, name: 'disable' }) } },
  encore: { run: ({ target, events, fail }) => { const move = lastOf(target); if (!move || target.volatile.encore) return fail('encore'); target.volatile.encore = { move, turns: 3 }; events.push({ t: 'volatile', uid: target.uid, name: 'encore' }) } },
  taunt: { run: (c) => (c.target.volatile.taunt ? c.fail('taunt') : onTarget('taunt', 3)(c)) },
  torment: { run: onTarget('torment') },
  spite: { run: ({ target, events, fail }) => { if (!lastOf(target)) return fail('spite'); target.energy = Math.max(0, target.energy - 20); events.push({ t: 'energy', uid: target.uid, value: target.energy }) } },
  imprison: { run: flag('imprison') },
  yawn: { run: ({ target, fail, events }) => { if ('slp' in target.statuses || target.volatile.yawn) return fail('yawn'); target.volatile.yawn = 2; events.push({ t: 'volatile', uid: target.uid, name: 'yawn' }) } },
  'perish-song': { run: ({ state, events }) => allActive(state).forEach((c) => { if (c.volatile.perish == null) { c.volatile.perish = 4; events.push({ t: 'volatile', uid: c.uid, name: 'perish', count: 4 }) } }) },
  'mean-look': { run: ({ user, target, fail }) => (target.types.includes('ghost') || target.volatile.trapped ? fail('meanlook') : (target.volatile.trapped = user.uid)) },
  block: { run: ({ user, target, fail }) => (target.types.includes('ghost') || target.volatile.trapped ? fail('meanlook') : (target.volatile.trapped = user.uid)) },
  'no-retreat': { run: ({ state, user, events, fail }) => { if (user.volatile.noRetreat) return fail('noretreat'); user.volatile.noRetreat = 1; applyBoosts(state, user, { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 }, events) } },
  'fairy-lock': { run: ({ state, events }) => { state.field.fairyLock = 2; events.push({ t: 'field', name: 'fairyLock', on: true }) } },
  safeguard: { run: ({ state, user, events, fail }) => { const b = sideBag(state, 'safeguard'); if (b[user.side] > 0) return fail('safeguard'); b[user.side] = 5; events.push({ t: 'field', name: 'safeguard', side: user.side, on: true }) } },
  mist: { run: ({ state, user, events, fail }) => { const b = sideBag(state, 'mist'); if (b[user.side] > 0) return fail('mist'); b[user.side] = 5; events.push({ t: 'field', name: 'mist', side: user.side, on: true }) } },
  'quick-guard': { run: GUARD('quick') },
  'wide-guard': { run: GUARD('wide') },
  wish: { run: ({ state, user, events, fail }) => { const w = (state.field.wish ??= [null, null]); if (w[user.side]) return fail('wish'); w[user.side] = { turns: 2, slot: state.sides[user.side].active.indexOf(user.uid), amount: half(user) }; events.push({ t: 'volatile', uid: user.uid, name: 'wish' }) } },
  'healing-wish': { run: ({ state, user, events, fail }) => { if (!autoReserve(state, user.side)) return fail('healingwish'); (state.field.healWish ??= [0, 0])[user.side] = 1; faint(state, user, events) } },
  'lunar-dance': { run: ({ state, user, events, fail }) => { if (!autoReserve(state, user.side)) return fail('healingwish'); (state.field.healWish ??= [0, 0])[user.side] = 1; faint(state, user, events) } },
  'revival-blessing': { run: ({ state, user, events, fail }) => { const m = team(state, user).find((c) => c.fainted); if (!m) return fail('revive'); m.fainted = false; m.hp = Math.max(1, half(m)); m.statuses = {}; events.push({ t: 'heal', uid: m.uid, amount: m.hp, cause: 'revive', source: { kind: 'move', id: 'revival-blessing' } }) } },
  'heal-bell': { run: ({ state, user, events }) => cureAll(state, user, events) },
  'floral-healing': { run: ({ state, target, events, fail }) => (healTo(state, target, Math.floor(target.maxHp * (state.field.terrain === 'grassy' ? 2 / 3 : 1 / 2)), events, { cause: 'floral' }) ? 0 : fail('full')) },
  'heal-pulse': { run: ({ state, target, events, fail }) => (healTo(state, target, half(target), events, { cause: 'pulse' }) ? 0 : fail('full')) },
  'jungle-healing': { run: ({ state, user, events }) => team(state, user).forEach((m) => { if (m.fainted) return; healTo(state, m, Math.floor(m.maxHp / 4), events, { cause: 'jungle' }); cureStatus(m, events) }) },
  'lunar-blessing': { run: ({ state, user, events }) => team(state, user).forEach((m) => { if (m.fainted) return; healTo(state, m, Math.floor(m.maxHp / 4), events, { cause: 'lunar' }); cureStatus(m, events) }) },
  'shore-up': { run: (c) => heal(c, Math.floor(c.user.maxHp * (c.state.field.weather === 'sand' ? 2 / 3 : 1 / 2)), 'shoreup') },
  moonlight: { run: (c) => heal(c, Math.floor(c.user.maxHp * weatherHeal(c.state)), 'moonlight') },
  'morning-sun': { run: (c) => heal(c, Math.floor(c.user.maxHp * weatherHeal(c.state)), 'morningsun') },
  synthesis: { run: (c) => heal(c, Math.floor(c.user.maxHp * weatherHeal(c.state)), 'synthesis') },
  rest: { run: ({ state, user, events, fail }) => { if (user.hp === user.maxHp || 'slp' in user.statuses) return fail('rest'); cureStatus(user, events); healTo(state, user, user.maxHp - user.hp, events, { cause: 'rest' }); user.statuses.slp = 3; events.push({ t: 'status', uid: user.uid, status: 'slp', by: user.uid, source: { kind: 'move', id: 'rest' } }) } },
  stockpile: { run: ({ state, user, events, fail }) => { const n = user.volatile.stock ?? 0; if (n >= 3) return fail('stockpile'); user.volatile.stock = n + 1; user.volatile.stockBoost = (user.volatile.stockBoost ?? 0) + 1; applyBoosts(state, user, { def: 1, spd: 1 }, events) } },
  swallow: { run: ({ state, user, events, fail }) => { const n = user.volatile.stock; if (!n) return fail('swallow'); healTo(state, user, Math.floor(user.maxHp * [0, 1 / 4, 1 / 2, 1][n]), events, { cause: 'swallow' }); const b = user.volatile.stockBoost ?? 0; delete user.volatile.stock; delete user.volatile.stockBoost; if (b) applyBoosts(state, user, { def: -b, spd: -b }, events) } },
  'belly-drum': { run: ({ state, user, events, fail }) => { if (user.hp <= half(user) || user.boosts.atk >= 6) return fail('bellydrum'); chip(state, user, half(user), events, 'bellydrum'); applyBoosts(state, user, { atk: 12 }, events) } },
  acupressure: { run: ({ state, user, events, fail }) => { const open = STATS.filter((k) => user.boosts[k] < 6); if (!open.length) return fail('acupressure'); applyBoosts(state, user, { [open[nextInt(state.rng, open.length)]]: 2 }, events) } },
  charge: { run: ({ state, user, events }) => { user.volatile.charged = 1; applyBoosts(state, user, { spd: 1 }, events) } },
  'defense-curl': { run: ({ state, user, events }) => applyBoosts(state, user, { def: 1 }, events) },
  minimize: { run: ({ state, user, events }) => applyBoosts(state, user, { eva: 2 }, events) },
  'magnetic-flux': { run: ({ state, user, events }) => applyBoosts(state, user, { def: 1, spd: 1 }, events) },
  'take-heart': { run: ({ state, user, events }) => { applyBoosts(state, user, { spa: 1, spd: 1 }, events); cureStatus(user, events) } },
  'dragon-cheer': { run: ({ user, events }) => { user.volatile.focusEnergy = 1; events.push({ t: 'volatile', uid: user.uid, name: 'focusenergy' }) } },
  'lock-on': { run: ({ user, target, events }) => { user.volatile.lockOn = target.uid; events.push({ t: 'volatile', uid: user.uid, name: 'lockon' }) } },
  'magnet-rise': { run: (c) => (c.user.volatile.magnetRise ? c.fail('magnetrise') : (c.user.volatile.magnetRise = 5, c.events.push({ t: 'volatile', uid: c.user.uid, name: 'magnetrise' }))) },
  gravity: { run: ({ state, events, fail }) => { if (state.field.gravity > 0) return fail('gravity'); state.field.gravity = 5; events.push({ t: 'field', name: 'gravity', on: true }) } },
  'magic-room': { run: ({ state, events }) => { state.field.magicRoom = state.field.magicRoom > 0 ? 0 : 5; events.push({ t: 'field', name: 'magicRoom', on: state.field.magicRoom > 0 }) } },
  'wonder-room': { run: ({ state, events }) => { state.field.wonderRoom = state.field.wonderRoom > 0 ? 0 : 5; events.push({ t: 'field', name: 'wonderRoom', on: state.field.wonderRoom > 0 }) } },
  'court-change': { run: ({ state, events }) => { const f = state.field;[f.hazards[0], f.hazards[1]] = [f.hazards[1], f.hazards[0]];[f.screens[0], f.screens[1]] = [f.screens[1], f.screens[0]];[f.tailwind[0], f.tailwind[1]] = [f.tailwind[1], f.tailwind[0]]; events.push({ t: 'field', name: 'courtchange', on: true }) } },
  defog: { run: ({ state, target, events }) => { applyBoosts(state, target, { eva: -1 }, events); for (const s of [0, 1]) { clearHazards(state, s, events); state.field.screens[s] = {} } } },
  'tidy-up': { run: ({ state, user, events }) => { for (const s of [0, 1]) clearHazards(state, s, events); applyBoosts(state, user, { atk: 1, spe: 1 }, events) } },
  'sticky-web': { run: ({ state, user, events, fail }) => { const h = hazardSide(state, 1 - user.side); if (h.stickyweb) return fail('stickyweb'); h.stickyweb = 1; events.push({ t: 'field', name: 'stickyweb', side: 1 - user.side, on: true }) } },
  'tar-shot': { run: ({ state, target, events }) => { applyBoosts(state, target, { spe: -1 }, events); target.volatile.tar = 1 } },
  roar: { run: dragTarget },
  whirlwind: { run: dragTarget },
  teleport: { run: leave() },
  'baton-pass': { run: (c) => leave()({ ...c, pass: { volatile: pass } }) },
  'parting-shot': { run: (c) => { applyBoosts(c.state, c.target, { atk: -1, spa: -1 }, c.events); leave()(c) } },
  'shed-tail': { run: (c) => { if (c.user.hp <= half(c.user)) return c.fail('shedtail'); const next = autoReserve(c.state, c.user.side); if (!next) return c.fail('noreserve'); chip(c.state, c.user, half(c.user), c.events, 'shedtail'); c.user.volatile.sub = Math.floor(c.user.maxHp / 4); swapForced(c.state, c.user.uid, next, c.events, { pass: { volatile: ['sub'] } }) } },
  'chilly-reception': { run: (c) => { setWeather(c.state, 'snow', 5, c.events); leave()(c) } },
  substitute: { run: ({ state, user, events, fail }) => { const q = Math.floor(user.maxHp / 4); if (user.volatile.sub || user.hp <= q) return fail('substitute'); chip(state, user, q, events, 'substitute'); user.volatile.sub = q; events.push({ t: 'volatile', uid: user.uid, name: 'substitute' }) } },
  'pain-split': { run: ({ state, user, target, events }) => { const n = avg(user.hp, target.hp); for (const c of [user, target]) { if (c.hp > n) chip(state, c, c.hp - n, events, 'painsplit'); else healTo(state, c, n - c.hp, events, { cause: 'painsplit' }) } } },
  'power-split': { run: ({ user, target }) => { for (const k of ['atk', 'spa']) { const v = avg(user.stats[k], target.stats[k]); setStat(user, k, v); setStat(target, k, v) } } },
  'guard-split': { run: ({ user, target }) => { for (const k of ['def', 'spd']) { const v = avg(user.stats[k], target.stats[k]); setStat(user, k, v); setStat(target, k, v) } } },
  'power-swap': { run: ({ user, target }) => swapBoosts(user, target, ['atk', 'spa']) },
  'guard-swap': { run: ({ user, target }) => swapBoosts(user, target, ['def', 'spd']) },
  'heart-swap': { run: ({ user, target }) => { const b = user.boosts; user.boosts = target.boosts; target.boosts = b } },
  'speed-swap': { run: ({ user, target }) => { const a = user.stats.spe; setStat(user, 'spe', target.stats.spe); setStat(target, 'spe', a) } },
  'power-trick': { run: ({ user }) => { const a = user.stats.atk; setStat(user, 'atk', user.stats.def); setStat(user, 'def', a) } },
  'strength-sap': { run: ({ state, user, target, events, fail }) => { if (target.boosts.atk <= -6) return fail('strengthsap'); healTo(state, user, target.stats.atk, events, { cause: 'strengthsap' }); applyBoosts(state, target, { atk: -1 }, events) } },
  'topsy-turvy': { run: ({ target, fail }) => { const ks = Object.keys(target.boosts).filter((k) => target.boosts[k]); if (!ks.length) return fail('topsy'); ks.forEach((k) => (target.boosts[k] = -target.boosts[k])) } },
  haze: { run: ({ state, events }) => allActive(state).forEach((c) => { for (const k of Object.keys(c.boosts)) c.boosts[k] = 0; events.push({ t: 'volatile', uid: c.uid, name: 'haze' }) }) },
  splash: { run: ({ user, events }) => events.push({ t: 'fail', uid: user.uid, reason: 'splash' }) },
}
