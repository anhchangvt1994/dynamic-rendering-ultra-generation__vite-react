import { TYPE_DATA } from '../../../components/pokemon-page/type-data.mjs'

const INK = '#1a0f2b'
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => {
  const x = hex(a)
  const y = hex(b)
  return toHex(x.map((v, i) => v + (y[i] - v) * t))
}

/** A dark → bright ramp of `n` colours around the type colour (the shape pixelfx palettes expect). */
export function ramp(colour, n = 9) {
  const out = []
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    out.push(t < 0.5 ? mix(INK, colour, 0.25 + t * 1.5) : mix(colour, '#ffffff', (t - 0.5) * 1.7))
  }
  return out
}

export const TYPES = Object.keys(TYPE_DATA)

// per type: [line / projectile, area at the target, impact at the target, melee at the target]
const TABLE = {
  normal: ['projectiles/energy-disc', 'explosions/cartoon-pow', 'impacts/blunt-hit', 'melee/uppercut'],
  fire: ['fire/flamethrower', 'fire/fire-ring', 'explosions/small-explosion', 'melee/heavy-cleave'],
  water: ['water/water-jet', 'water/wave-crash', 'water/splash', 'melee/spin-slash'],
  electric: ['lightning/chain-lightning', 'lightning/thunderclap', 'lightning/zap-hit', 'melee/thrust'],
  grass: ['projectiles/magic-missile', 'nature/spore-burst', 'nature/acid-splash', 'nature/vine-whip'],
  ice: ['ice/ice-lance', 'ice/frost-nova', 'ice/ice-shatter', 'melee/double-slash'],
  fighting: ['projectiles/plasma-shot', 'impacts/ground-slam', 'impacts/blunt-hit', 'melee/uppercut'],
  poison: ['projectiles/plasma-shot', 'nature/poison-cloud', 'nature/acid-splash', 'melee/claw-swipe'],
  ground: ['nature/boulder', 'nature/quake', 'impacts/heavy-landing', 'melee/hammer-smash'],
  flying: ['projectiles/arrow', 'nature/tornado', 'impacts/hit-spark', 'melee/double-slash'],
  psychic: ['arcane/arcane-beam', 'arcane/mana-burst', 'arcane/mana-burst', 'melee/spin-slash'],
  bug: ['projectiles/magic-missile', 'nature/spore-burst', 'impacts/hit-spark', 'melee/claw-swipe'],
  rock: ['nature/boulder', 'nature/earth-spike', 'impacts/ground-slam', 'melee/hammer-smash'],
  ghost: ['shadow/soul-drain', 'shadow/dark-explosion', 'shadow/curse', 'melee/whip-crack'],
  dragon: ['fire/fire-breath', 'explosions/plasma-explosion', 'explosions/plasma-explosion', 'melee/claw-swipe'],
  dark: ['projectiles/laser-bolt', 'shadow/dark-explosion', 'shadow/dark-explosion', 'melee/claw-swipe'],
  steel: ['projectiles/laser-bolt', 'impacts/ground-slam', 'impacts/parry', 'melee/thrust'],
  fairy: ['projectiles/magic-missile', 'holy/sunburst', 'holy/feather-burst', 'melee/double-slash'],
}

/** How long (seconds) a played effect is allowed to run; one-shots with long tails are cut. */
const DUR = { cast: 0.5, line: 0.55, arc: 0.65, area: 0.8, melee: 0.3, impact: 0.55 }

const CAST = { special: 'arcane/spell-charge', physical: 'status/rage', status: 'holy/blessing' }

export const STATUS_FX = {
  brn: 'status/burning',
  par: 'lightning/electrified',
  psn: 'status/poisoned',
  tox: 'status/poisoned',
  slp: 'status/sleep',
  frz: 'status/frozen',
  confusion: 'status/confused',
  flinch: 'status/stunned',
  leechseed: 'nature/root-snare',
}
export const BOOST_FX = { up: 'status/haste', down: 'status/slowed' }
export const HEAL_FX = 'holy/heal'

/**
 * The look of one move: a cast at the user, something that travels (or lands) and an impact at the target.
 * `descriptor = { id, dur, anchor: 'attacker' | 'target' | 'self', mode?: 'lane' | 'arc' | 'area' | 'melee' }`.
 */
export function effectFor(move) {
  const type = TABLE[move.type] ? move.type : 'normal'
  const [line, area, impact, melee] = TABLE[type]
  const colour = TYPE_DATA[type].color
  const palette = ramp(colour)
  const cast = { id: CAST[move.cls] ?? CAST.status, dur: DUR.cast, anchor: 'attacker' }
  const hit = { id: impact, dur: DUR.impact, anchor: 'target' }
  let travel = null
  switch (move.spatial) {
    case 'line':
    case 'long':
      travel = { id: line, dur: DUR.line, anchor: 'attacker', mode: 'lane' }
      break
    case 'homing':
      travel = { id: line, dur: DUR.arc, anchor: 'attacker', mode: 'arc' }
      break
    case 'area':
      travel = { id: area, dur: DUR.area, anchor: 'target', mode: 'area' }
      break
    case 'melee':
      travel = { id: melee, dur: DUR.melee, anchor: 'target', mode: 'melee' }
      break
    default:
      break
  }
  return { type, colour, palette, cast, travel, impact: move.cls === 'status' ? null : hit }
}
