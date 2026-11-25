import { allActive } from './state.mjs'
import { boostFactor, currentSource, src } from './source.mjs'

/** Internal volatile key → stable presentation name. Never renames engine state. */
export const VOLATILE_TRACKED = {
  confusion: 'confusion', trap: 'trap', leechSeed: 'leechseed', taunt: 'taunt', encore: 'encore', disabled: 'disable',
  torment: 'torment', healBlock: 'healblock', embargo: 'embargo', sub: 'substitute', aquaRing: 'aquaring', ingrain: 'ingrain',
  nightmare: 'nightmare', cursed: 'curse', perish: 'perishsong', yawn: 'yawn', magnetRise: 'magnetrise', telekinesis: 'telekinesis',
  focusEnergy: 'focusenergy', flinch: 'flinch',
}
const active = (v) => Boolean(v && (typeof v !== 'number' || v > 0))
const FIELD_KEY = { trickRoom: 'trickroom' }
function fields(state) {
  const f = state.field
  const out = new Map()
  if (f.weather) out.set(f.weather, { name: f.weather })
  if (f.terrain) out.set(f.terrain, { name: f.terrain })
  for (const k of ['trickRoom', 'gravity', 'magicRoom', 'wonderRoom', 'fairyLock', 'mudSport', 'waterSport']) if (f[k] > 0) out.set(k, { name: FIELD_KEY[k] ?? k })
  for (const k of ['tailwind', 'mist', 'safeguard', 'luckychant']) f[k]?.forEach((n, side) => { if (n > 0) out.set(`${k}:${side}`, { name: k, side }) })
  for (const k of ['screens', 'hazards']) f[k]?.forEach((bag, side) => { for (const [name, v] of Object.entries(bag)) if (v) out.set(`${name}:${side}`, { name, side }) })
  return out
}

/** Engine-only observation around an action: no RNG, no mutations of battle rules. */
export function watch(state) {
  return {
    mons: allActive(state).map((c) => ({ uid: c.uid, volatile: Object.fromEntries(Object.entries(VOLATILE_TRACKED).map(([k]) => [k, active(c.volatile[k])])), boosts: { ...c.boosts }, stats: { ...c.stats } })),
    fields: fields(state),
  }
}

/** Report mutations at the boundary that performed them, never by guessing in the UI. */
export function report(state, before, events, start, source = currentSource()) {
  const emitted = events.slice(start)
  // a turn-level pass sees the whole turn: what an action already reported is not reported twice
  const now = new Map(allActive(state).map((c) => [c.uid, c]))
  for (const old of before.mons) {
    const c = now.get(old.uid)
    // fainting and withdrawing are already explicit events: their persistent effects are cleared there
    if (!c || c.fainted) continue
    for (const [key, name] of Object.entries(VOLATILE_TRACKED)) {
      if (old.volatile[key] && !active(c.volatile[key]) && !emitted.some((e) => e.t === 'volatileEnd' && e.uid === c.uid && e.name === name)) {
        events.push({ t: 'volatileEnd', uid: c.uid, name, source: source ?? src('volatile', name) })
      }
    }
    for (const [stat, n] of Object.entries(c.boosts)) {
      if (n !== old.boosts[stat] && !emitted.some((e) => e.t === 'boost' && e.uid === c.uid && e.stat === stat)) events.push({ t: 'boost', uid: c.uid, stat, stages: n - old.boosts[stat], factor: boostFactor(stat, n), source })
    }
    for (const [stat, n] of Object.entries(c.stats)) {
      if (n !== old.stats[stat]) events.push({ t: 'statShare', uid: c.uid, stat, from: old.stats[stat], to: n, source })
    }
  }
  const afterFields = fields(state)
  for (const [key, f] of before.fields) {
    if (!afterFields.has(key) && !events.some((e) => e.t === 'fieldEnd' && e.name === f.name && e.side === f.side)) events.push({ t: 'fieldEnd', ...f, source: source ?? src('field', f.name) })
  }
}
