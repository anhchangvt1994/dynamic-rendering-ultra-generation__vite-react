import { typeEffectiveness } from './damage.mjs'
import { isGrounded, statusImmune } from './conditions.mjs'
import { applyBoosts, chip, inflictStatus } from './effects.mjs'

export { isGrounded, statusImmune }

export const WEATHER_OF_MOVE = { raindance: 'rain', sunnyday: 'sun', sandstorm: 'sand', snowscape: 'snow', hail: 'snow' }
export const TERRAIN_OF_MOVE = { electricterrain: 'electric', grassyterrain: 'grassy', mistyterrain: 'misty', psychicterrain: 'psychic' }
const ROCK = { rain: 'damprock', sun: 'heatrock', sand: 'smoothrock', snow: 'icyrock' }
const SCREENS = new Set(['reflect', 'lightscreen', 'auroraveil'])

export function defaultFieldForArena(kind) {
  return { water: { weather: 'rain' }, desert: { weather: 'sand' }, snow: { weather: 'snow' }, volcano: { weather: 'sun' } }[kind] ?? {}
}

export function setWeather(state, weather, turns, events) {
  if (state.field.weather === weather) return false
  state.field.weather = weather
  state.field.weatherTurns = turns
  events.push({ t: 'weather', weather, turns })
  return true
}
export function setTerrain(state, terrain, turns, events) {
  if (state.field.terrain === terrain) return false
  state.field.terrain = terrain
  state.field.terrainTurns = turns
  events.push({ t: 'terrain', terrain, turns })
  return true
}

export function weatherDamageMod(state, type) {
  const w = state.field.weather
  if (w === 'sun') return type === 'fire' ? 6144 : type === 'water' ? 2048 : 4096
  if (w === 'rain') return type === 'water' ? 6144 : type === 'fire' ? 2048 : 4096
  return 4096
}

const TERRAIN_BOOST = { electric: 'electric', grassy: 'grass', psychic: 'psychic' }
/** Base-power modifier for a grounded user on a boosting terrain. */
export function terrainPowerMod(state, user, type) {
  const t = state.field.terrain
  return t && TERRAIN_BOOST[t] === type && isGrounded(state, user) ? 5325 : 4096
}
const GRASSY_HALVED = new Set(['earthquake', 'bulldoze', 'magnitude'])
/** Damage reduction a terrain gives the target (Grassy vs ground-shakers, Misty vs Dragon). */
export function terrainTargetMod(state, target, move) {
  const t = state.field.terrain
  if (!isGrounded(state, target)) return 4096
  if (t === 'grassy' && GRASSY_HALVED.has(move.id)) return 2048
  if (t === 'misty' && move.type === 'dragon') return 2048
  return 4096
}
/** Stat modifier from weather: Rock Sp.Def in sand, Ice Defense in snow. */
export function defenseMod(state, target, cls) {
  const w = state.field.weather
  if (w === 'sand' && cls === 'special' && target.types.includes('rock')) return 6144
  if (w === 'snow' && cls === 'physical' && target.types.includes('ice')) return 6144
  return 4096
}

export const blocksPriority = (state, user, target, move) =>
  state.field.terrain === 'psychic' && move.priority > 0 && target.side !== user.side && isGrounded(state, target)

/** Reflect / Light Screen / Aurora Veil: ×½ (×2732/4096 with more than one Pokémon a side), ignored by crits. */
export function screenMod(state, defenderSide, cls, crit) {
  if (crit) return 4096
  const s = state.field.screens[defenderSide]
  const up = s.auroraveil > 0 || (cls === 'physical' ? s.reflect > 0 : s.lightscreen > 0)
  if (!up) return 4096
  return state.mode === '1v1' ? 2048 : 2732
}

/** Weather, terrain, Trick Room and side conditions set by a status move. Returns false when it fails. */
export function applyFieldEffect(state, user, move, events) {
  const e = move.effect
  if (e.weather) {
    const w = WEATHER_OF_MOVE[e.weather]
    return w ? setWeather(state, w, user.item === ROCK[w] ? 8 : 5, events) : false
  }
  if (e.terrain) {
    const t = TERRAIN_OF_MOVE[e.terrain]
    return t ? setTerrain(state, t, user.item === 'terrainextender' ? 8 : 5, events) : false
  }
  if (e.pseudoWeather === 'trickroom') {
    state.field.trickRoom = state.field.trickRoom > 0 ? 0 : 5
    events.push({ t: 'field', name: 'trickroom', on: state.field.trickRoom > 0 })
    return true
  }
  const c = e.sideCondition
  if (c === 'tailwind') {
    if (state.field.tailwind[user.side] > 0) return false
    state.field.tailwind[user.side] = 4
    events.push({ t: 'field', name: 'tailwind', side: user.side, on: true })
    return true
  }
  if (SCREENS.has(c)) {
    const s = state.field.screens[user.side]
    if (s[c] > 0 || (c === 'auroraveil' && state.field.weather !== 'snow')) return false
    s[c] = user.item === 'lightclay' ? 8 : 5
    events.push({ t: 'field', name: c, side: user.side, on: true })
    return true
  }
  if (c === 'stealthrock' || c === 'spikes' || c === 'toxicspikes') {
    const h = state.field.hazards[1 - user.side]
    const max = { stealthrock: 1, spikes: 3, toxicspikes: 2 }[c]
    if ((h[c] ?? 0) >= max) return false
    h[c] = (h[c] ?? 0) + 1
    events.push({ t: 'field', name: c, side: 1 - user.side, on: true })
    return true
  }
  return false
}

const SPIKES = [0, 1 / 8, 1 / 6, 1 / 4]
/** Entry hazards when a Pokémon arrives on its side. */
export function applyHazards(state, c, events) {
  const h = state.field.hazards[c.side]
  if (c.item === 'heavydutyboots' || c.fainted) return
  if (h.stickyweb && isGrounded(state, c)) applyBoosts(state, c, { spe: -1 }, events)
  if (h.stealthrock) chip(state, c, (c.maxHp * typeEffectiveness('rock', c.types)) / 8, events, 'stealthrock')
  if (c.fainted) return
  if (isGrounded(state, c)) {
    if (h.spikes) chip(state, c, c.maxHp * SPIKES[h.spikes], events, 'spikes')
    if (!c.fainted && h.toxicspikes) {
      if (c.types.includes('poison')) {
        delete h.toxicspikes
        events.push({ t: 'field', name: 'toxicspikes', side: c.side, on: false })
      } else inflictStatus(state, c, h.toxicspikes >= 2 ? 'tox' : 'psn', events, null)
    }
  }
}
