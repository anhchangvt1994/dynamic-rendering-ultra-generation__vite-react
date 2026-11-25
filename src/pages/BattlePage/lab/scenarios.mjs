import { MOVES } from '../data/battle-data.mjs'
import { energyCost } from '../engine/constants.mjs'
import { createBattle, findCombatant, makeCombatant } from '../engine/state.mjs'
import { stepMut } from '../engine/turn.mjs'

export const GATE_MOVES = ['flamethrower', 'thunderbolt', 'surf', 'earthquake', 'psychic', 'shadow-ball', 'close-combat', 'ice-beam']

const STATS = { hp: 320, atk: 120, def: 100, spa: 120, spd: 100, spe: 110 }
const mv = (id) => ({ id, energyCost: Math.min(20, energyCost(MOVES[id]?.pp ?? 15)) })

const WEAK_TYPE = {
  fire: ['grass'], water: ['fire'], electric: ['water'], grass: ['water'], ice: ['dragon'], fighting: ['normal'],
  poison: ['grass'], ground: ['fire'], flying: ['grass'], psychic: ['fighting'], bug: ['grass'], rock: ['fire'],
  ghost: ['psychic'], dragon: ['dragon'], dark: ['psychic'], steel: ['ice'], fairy: ['dragon'], normal: ['normal'],
}
const IMMUNE_TYPE = {
  normal: ['ghost'], fighting: ['ghost'], electric: ['ground'], ground: ['flying'], ghost: ['normal'], psychic: ['dark'], poison: ['steel'], dragon: ['fairy'],
}

function makeBattle({ mode = '1v1', a = {}, b = {}, extraA = [], extraB = [], seed = 7, startCol = 1 }) {
  const mk = (uid, side, o) => makeCombatant({
    uid, side, species: side === 0 ? 6 : 9, level: 50, types: [side === 0 ? 'fire' : 'water'],
    stats: { ...STATS, ...o.stats }, moves: [mv('tackle'), mv('protect')], ...o,
  })
  const s = createBattle({
    seed, mode, terrain: 'grass', startCol,
    sides: [
      { name: 'Bạn', team: [mk('a', 0, a), ...extraA.map((o, i) => mk(`a${i + 2}`, 0, o))] },
      { name: 'Đối thủ', team: [mk('b', 1, b), ...extraB.map((o, i) => mk(`b${i + 2}`, 1, o))] },
    ],
  })
  s.started = true
  return s
}

/**
 * Produce a deterministic `{ before, state, events }` from the real engine for FX Lab playback and recording.
 */
export function scenario(kind, id, { mode = '1v1', outcome = 'hit', side = 0 } = {}) {
  const attacker = side === 0 ? 'a' : 'b'
  const defender = side === 0 ? 'b' : 'a'

  if (kind === 'move') {
    const data = MOVES[id] ?? MOVES.flamethrower
    const isPierce = outcome === 'pierce'
    const run = (seed) => {
      const defTypes = outcome === 'super' ? (WEAK_TYPE[data.type] ?? ['normal']) : outcome === 'immune' ? (IMMUNE_TYPE[data.type] ?? ['ghost']) : data.type === 'ghost' ? ['psychic'] : ['normal']
      const aOpts = { species: 6, moves: [mv(id), mv('protect')], stats: { spe: outcome === 'dodge' ? 50 : 180, atk: isPierce ? 320 : 120, spa: isPierce ? 320 : 120 } }
      const bOpts = { species: 9, types: defTypes, moves: [mv('protect'), mv('tackle')], stats: { spe: outcome === 'dodge' ? 220 : 80 } }
      const s = makeBattle({
        seed,
        startCol: data.spatial === 'melee' ? 0 : 1,
        mode: isPierce ? '2v2' : mode,
        a: side === 0 ? aOpts : bOpts,
        b: side === 0 ? bOpts : aOpts,
        extraA: isPierce || mode === '2v2' ? [{ species: 25 }] : [],
        extraB: isPierce || mode === '2v2' ? [{ species: 94, types: defTypes }] : [],
      })
      if (isPierce) {
        findCombatant(s, 'a').pos = { lane: 1, col: 0 }
        findCombatant(s, 'b').pos = { lane: 1, col: 0 }
        findCombatant(s, 'b2').pos = { lane: 1, col: 1 }
      }
      if (outcome === 'crit') findCombatant(s, attacker).volatile.laser = 1
      const before = structuredClone(s)
      const cmds = s.sides.flatMap((sd) => sd.active).map((uid) => {
        if (uid === attacker) return { uid, move: 'stay', use: { move: id, target: data.target === 'self' ? null : defender } }
        if (uid === defender && outcome === 'protect') return { uid, move: 'stay', use: { move: 'protect', target: null } }
        if (uid === defender && outcome === 'dodge') return { uid, move: 'left' }
        return { uid, move: 'stay' }
      })
      const events = stepMut(s, cmds)
      return { before, state: s, events }
    }
    if (outcome === 'miss' || outcome === 'dodge') {
      const want = outcome === 'miss' ? 'accuracy' : 'dodged'
      for (let seed = 1; seed <= 80; seed++) {
        const res = run(seed)
        if (res.events.some((e) => e.t === 'miss' && e.reason === want)) return res
      }
    }
    return run(7)
  }

  if (kind === 'stat') {
    const s = makeBattle({ a: { species: 6, moves: [mv('swords-dance'), mv('tackle')], stats: { spe: 180 } }, b: { species: 9, moves: [mv('leer'), mv('tackle')], stats: { spe: 90 } } })
    const before = structuredClone(s)
    const events = stepMut(s, [
      { uid: 'a', move: 'stay', use: { move: 'swords-dance', target: null } },
      { uid: 'b', move: 'stay', use: { move: 'leer', target: 'a' } },
    ])
    return { before, state: s, events }
  }

  if (kind === 'heal') {
    const s = makeBattle({ a: { species: 3, moves: [mv('recover'), mv('tackle')] }, b: { species: 9, moves: [mv('tackle')] } })
    findCombatant(s, 'a').hp = 160
    if (id === 'grassy') { s.field.terrain = 'grassy'; s.field.terrainTurns = 5 }
    const before = structuredClone(s)
    const events = id === 'grassy'
      ? stepMut(s, [{ uid: 'a', move: 'stay' }, { uid: 'b', move: 'stay' }])
      : stepMut(s, [{ uid: 'a', move: 'stay', use: { move: 'recover', target: null } }, { uid: 'b', move: 'stay' }])
    return { before, state: s, events }
  }

  if (kind === 'status') {
    const moveFor = { brn: 'will-o-wisp', par: 'thunder-wave', psn: 'toxic', slp: 'spore', frz: 'ice-beam' }[id] ?? 'will-o-wisp'
    const s = makeBattle({ a: { species: 6, moves: [mv(moveFor), mv('tackle')] }, b: { species: 9, types: ['normal'], moves: [mv('tackle')] } })
    const before = structuredClone(s)
    let events
    if (id === 'frz') {
      // Ice Beam has a 10% freeze secondary; search a seed where freeze lands, or show direct status + cure showcase
      for (let seed = 1; seed <= 120; seed++) {
        const t = makeBattle({ seed, a: { species: 131, moves: [mv('ice-beam')] }, b: { species: 9, types: ['normal'], moves: [mv('tackle')] } })
        const ev = stepMut(t, [{ uid: 'a', move: 'stay', use: { move: 'ice-beam', target: 'b' } }, { uid: 'b', move: 'stay' }])
        if (ev.some((e) => e.t === 'status' && e.status === 'frz')) return { before: makeBattle({ seed, a: { species: 131, moves: [mv('ice-beam')] }, b: { species: 9, types: ['normal'], moves: [mv('tackle')] } }), state: t, events: ev }
      }
    }
    events = stepMut(s, [{ uid: 'a', move: 'stay', use: { move: moveFor, target: 'b' } }, { uid: 'b', move: 'stay' }])
    return { before, state: s, events }
  }

  // kind === 'field'
  const fieldMove = { rain: 'rain-dance', sun: 'sunny-day', sand: 'sandstorm', snow: 'snowscape', grassy: 'grassy-terrain', electric: 'electric-terrain', misty: 'misty-terrain', psychic: 'psychic-terrain', trickroom: 'trick-room', reflect: 'reflect', tailwind: 'tailwind' }[id] ?? 'rain-dance'
  const s = makeBattle({ a: { species: 9, moves: [mv(fieldMove), mv('tackle')] }, b: { species: 6, moves: [mv('tackle')] } })
  const before = structuredClone(s)
  const events = stepMut(s, [{ uid: 'a', move: 'stay', use: { move: fieldMove, target: null } }, { uid: 'b', move: 'stay' }])
  return { before, state: s, events }
}
