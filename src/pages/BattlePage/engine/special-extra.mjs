// The moves Gen 9 dropped but Pokémon can still carry (Miracle Eye, Pursuit, Snatch, Return…), and the Gen 9 stragglers.
// Same contract as special-damage.mjs / special-status.mjs; the few that need the engine's help set a volatile that move.mjs,
// effects.mjs, accuracy.mjs, conditions.mjs, hooks.mjs or residual.mjs read.
import { MOVES } from '../data/battle-data.mjs'
import { applyBoosts, chip, cureStatus, healTo, inflictStatus } from './effects.mjs'
import { setTypes } from './rewrite.mjs'
import { nextInt } from './rng.mjs'
import { allActive } from './state.mjs'
import { guardsOf, sideBag } from './lingering.mjs'

const team = (state, c) => state.sides[c.side].team
const positive = (c) => Object.values(c.boosts).reduce((n, v) => n + Math.max(0, v), 0)
const hurtNow = (state, c) => c.volatile.hurtTurn === state.turn
const double = (cond) => ({ move }) => (cond ? move.power * 2 : move.power)
const tag = (name) => ({ target, events, fail }) => { if (target.volatile[name]) return fail(name); target.volatile[name] = 1; events.push({ t: 'volatile', uid: target.uid, name }) }
const crash = ({ state, user, events, hit }) => { if (!hit && !user.fainted) chip(state, user, user.maxHp / 2, events, 'crash') }
const cureOne = (status) => ({ target, events, hit }) => { if (hit && !target.fainted && status in target.statuses) cureStatus(target, events, status) }
const guard = (kind) => (c) => {
  const { state, user, events } = c
  const n = Math.min(user.volatile.stall ?? 0, 6)
  if (n > 0 && nextInt(state.rng, 3 ** n) !== 0) { user.volatile.stall = 0; return c.fail('protect') }
  user.volatile.protect = 1
  user.volatile.protectKind = kind
  user.volatile.stall = n + 1
  events.push({ t: 'protect', uid: user.uid })
}
const NATURE = { grassy: 'energy-ball', electric: 'thunderbolt', misty: 'moonblast', psychic: 'psychic' }
const TERRAIN_TYPE = { grassy: 'grass', electric: 'electric', misty: 'fairy', psychic: 'psychic' }
const field = (key, name) => ({ state, events, fail }) => { if (state.field[key] > 0) return fail(name); state.field[key] = 5; events.push({ t: 'field', name, on: true }) }

export const EXTRA_DAMAGE = {
  'bolt-beak': { power: ({ state, move, target }) => (state.acted?.includes(target.uid) ? move.power : move.power * 2) },
  'fishious-rend': { power: ({ state, move, target }) => (state.acted?.includes(target.uid) ? move.power : move.power * 2) },
  'jump-kick': { after: crash },
  'ice-ball': { pre: ({ state, user }) => { const v = user.volatile.roll; user.volatile.roll = { turn: state.turn, n: v && v.turn === state.turn - 1 ? v.n + 1 : 0 } }, power: ({ user }) => 30 * 2 ** Math.min(user.volatile.roll?.n ?? 0, 4) },
  frustration: { power: () => 102 },
  return: { power: () => 102 },
  psywave: { fixed: ({ state, user }) => Math.max(1, Math.floor((user.level * (50 + nextInt(state.rng, 101))) / 100)) },
  punishment: { power: ({ target }) => Math.min(200, 60 + 20 * positive(target)) },
  revenge: { power: ({ state, user, move }) => (hurtNow(state, user) ? move.power * 2 : move.power) },
  pursuit: {},
  'smelling-salts': { power: ({ target, move }) => ('par' in target.statuses ? move.power * 2 : move.power), after: cureOne('par') },
  'wake-up-slap': { power: ({ target, move }) => ('slp' in target.statuses ? move.power * 2 : move.power), after: cureOne('slp') },
  synchronoise: { fail: ({ user, target }) => (user.types.some((t) => target.types.includes(t)) ? null : 'synchronoise') },
  'trump-card': { power: ({ user }) => Math.round(Math.min(200, Math.max(40, 200 - 1.6 * user.energy))) },
  'wring-out': { power: ({ target }) => Math.max(1, Math.floor((120 * target.hp) / target.maxHp)) },
  'mind-blown': { after: ({ state, user, events }) => user.fainted || chip(state, user, user.maxHp / 2, events, 'recoil') },
  'natures-madness': { fixed: ({ target }) => Math.max(1, Math.floor(target.hp / 2)) },
  // Bide, folded into one hit: it pays back twice what the user took this turn
  bide: { fail: ({ state, user }) => (hurtNow(state, user) ? null : 'bide'), fixed: ({ user }) => Math.max(1, 2 * (user.volatile.hurt?.amount ?? 1)) },
  'shell-trap': { fail: ({ state, user }) => (user.volatile.hurt?.turn === state.turn && user.volatile.hurt.cls === 'physical' ? null : 'shelltrap') },
}

export const EXTRA_STATUS = {
  aromatherapy: { run: ({ state, user, events }) => team(state, user).forEach((m) => !m.fainted && cureStatus(m, events)) },
  purify: { run: ({ state, user, target, events, fail }) => (Object.keys(target.statuses).length ? (cureStatus(target, events), healTo(state, user, Math.floor(user.maxHp / 2), events, { cause: 'purify' })) : fail('purify')) },
  refresh: { run: ({ user, events, fail }) => (cureStatus(user, events, ['par', 'psn', 'tox', 'brn']) ? 0 : fail('refresh')) },
  camouflage: { run: ({ state, user }) => setTypes(user, [TERRAIN_TYPE[state.field.terrain] ?? 'normal']) },
  'crafty-shield': { run: ({ state, user, events }) => { guardsOf(state)[user.side].crafty = 1; events.push({ t: 'field', name: 'craftyguard', side: user.side, on: true }) } },
  'kings-shield': { run: guard('king') },
  obstruct: { run: guard('obstruct') },
  'mat-block': { run: (c) => (c.user.volatile.acted > 1 ? c.fail('matblock') : guard('mat')(c)) },
  electrify: { run: tag('electrify') },
  'ion-deluge': { run: ({ state, events }) => { state.field.ionDeluge = state.turn; events.push({ t: 'field', name: 'ionDeluge', on: true }) } },
  powder: { run: tag('powder') },
  'mind-reader': { run: ({ user, target, events }) => { user.volatile.lockOn = target.uid; events.push({ t: 'volatile', uid: user.uid, name: 'lockon' }) } },
  'laser-focus': { run: ({ user, events }) => { user.volatile.laser = 1; events.push({ t: 'volatile', uid: user.uid, name: 'laserfocus' }) } },
  foresight: { run: ({ target, events }) => { target.volatile.identified = 'ghost'; events.push({ t: 'volatile', uid: target.uid, name: 'identified' }) } },
  'odor-sleuth': { run: ({ target, events }) => { target.volatile.identified = 'ghost'; events.push({ t: 'volatile', uid: target.uid, name: 'identified' }) } },
  'miracle-eye': { run: ({ target, events }) => { target.volatile.identified = 'dark'; events.push({ t: 'volatile', uid: target.uid, name: 'identified' }) } },
  'lucky-chant': { run: ({ state, user, events, fail }) => { const b = sideBag(state, 'luckychant'); if (b[user.side] > 0) return fail('luckychant'); b[user.side] = 5; events.push({ t: 'field', name: 'luckychant', side: user.side, on: true }) } },
  'mud-sport': { run: field('mudSport', 'mudSport') },
  'water-sport': { run: field('waterSport', 'waterSport') },
  'heal-block': { run: ({ target, events, fail }) => { if (target.volatile.healBlock > 0) return fail('healblock'); target.volatile.healBlock = 5; events.push({ t: 'volatile', uid: target.uid, name: 'healblock' }) } },
  embargo: { run: ({ target, events, fail }) => { if (target.volatile.embargo > 0) return fail('embargo'); target.volatile.embargo = 5; events.push({ t: 'volatile', uid: target.uid, name: 'embargo' }) } },
  telekinesis: { run: ({ target, events, fail }) => { if (target.volatile.telekinesis > 0 || target.volatile.ingrain) return fail('telekinesis'); target.volatile.telekinesis = 3; events.push({ t: 'volatile', uid: target.uid, name: 'telekinesis' }) } },
  nightmare: { run: ({ target, events, fail }) => ('slp' in target.statuses && !target.volatile.nightmare ? (target.volatile.nightmare = 1, events.push({ t: 'volatile', uid: target.uid, name: 'nightmare' })) : fail('nightmare')) },
  octolock: { run: ({ user, target, events, fail }) => { if (target.volatile.octolock) return fail('octolock'); target.volatile.octolock = user.uid; target.volatile.trapped = user.uid; events.push({ t: 'volatile', uid: target.uid, name: 'octolock' }) } },
  'spider-web': { run: ({ user, target, events }) => { target.volatile.trapped = user.uid; events.push({ t: 'volatile', uid: target.uid, name: 'trapped' }) } },
  grudge: { run: ({ user, events }) => { user.volatile.grudge = 1; events.push({ t: 'volatile', uid: user.uid, name: 'grudge' }) } },
  bestow: { run: ({ user, target, events, fail }) => { if (!user.item || user.itemUsed || (target.item && !target.itemUsed)) return fail('bestow'); target.item = user.item; target.itemUsed = false; user.item = null; events.push({ t: 'item', uid: target.uid, gained: target.item }) } },
  spotlight: { run: ({ target, events }) => { target.volatile.redirect = 1; events.push({ t: 'volatile', uid: target.uid, name: 'spotlight' }) } },
  'psycho-shift': { run: ({ state, user, target, events, fail }) => { const s = Object.keys(user.statuses)[0]; if (!s || !inflictStatus(state, target, s, events, user)) return fail('psychoshift'); cureStatus(user, events, s) } },
  'flower-shield': { run: ({ state, events }) => allActive(state).filter((c) => c.types.includes('grass')).forEach((c) => applyBoosts(state, c, { def: 1 }, events)) },
  rototiller: { run: ({ state, events }) => allActive(state).filter((c) => c.types.includes('grass')).forEach((c) => applyBoosts(state, c, { atk: 1, spa: 1 }, events)) },
  'gear-up': { run: ({ state, user, events, fail }) => { const on = allActive(state).filter((c) => c.side === user.side && ['plus', 'minus'].includes(c.ability)); if (!on.length) return fail('gearup'); on.forEach((c) => applyBoosts(state, c, { atk: 1, spa: 1 }, events)) } },
  'trick-or-treat': { run: ({ target }) => setTypes(target, [...target.types.filter((t) => t !== 'ghost'), 'ghost'].slice(0, 3)) },
  'venom-drench': { run: ({ state, target, events, fail }) => (('psn' in target.statuses || 'tox' in target.statuses) ? applyBoosts(state, target, { atk: -1, spa: -1, spe: -1 }, events) : fail('venomdrench')) },
  'nature-power': { run: ({ state, target, use }) => use(NATURE[state.field.terrain] ?? 'tri-attack', target.uid) },
  'mirror-move': { run: ({ target, use, fail }) => { const m = target.volatile.lastMove; return m && MOVES[m]?.flags.includes('mirror') ? use(m, target.uid) : fail('mirrormove') } },
  'me-first': { run: ({ state, target, use, fail }) => { const m = state.plans?.[target.uid]; return m && !state.acted?.includes(target.uid) && MOVES[m]?.cls !== 'status' ? use(m, target.uid) : fail('mefirst') } },
  assist: { run: ({ state, user, use, fail }) => { const pool = team(state, user).filter((m) => m.uid !== user.uid).flatMap((m) => m.moves.map((x) => x.id)).filter((id) => MOVES[id] && !['assist', 'metronome', 'me-first', 'mirror-move', 'snatch', 'struggle'].includes(id)); return pool.length ? use(pool[nextInt(state.rng, pool.length)]) : fail('assist') } },
  snatch: { run: ({ user, events }) => { user.volatile.snatch = 1; events.push({ t: 'volatile', uid: user.uid, name: 'snatch' }) } },
  'magic-coat': { run: ({ user, events }) => { user.volatile.coat = 1; events.push({ t: 'volatile', uid: user.uid, name: 'magiccoat' }) } },
}
