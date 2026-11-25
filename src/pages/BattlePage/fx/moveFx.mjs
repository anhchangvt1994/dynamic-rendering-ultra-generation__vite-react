import { TYPE_DATA } from '../../../components/pokemon-page/type-data.mjs'

const INK = '#1a0f2b'
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => {
  const x = hex(a)
  const y = hex(b)
  return toHex(x.map((v, i) => v + (y[i] - v) * t))
}

/** A dark → bright ramp of `n` colours around the type colour. */
export function ramp(colour, n = 9) {
  const out = []
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    out.push(t < 0.5 ? mix(INK, colour, 0.25 + t * 1.5) : mix(colour, '#ffffff', (t - 0.5) * 1.7))
  }
  return out
}

export const TYPES = Object.keys(TYPE_DATA)

/** How long (seconds) each phase of a move is allowed to run. */
const DUR = { cast: 0.5, line: 0.55, arc: 0.65, area: 0.8, melee: 0.3, impact: 0.55 }

/**
 * The look of one move: a cast at the user, something that travels (or lands) and an impact at the target.
 * `descriptor = { id, dur, anchor: 'attacker' | 'target' | 'self', mode?: 'lane' | 'arc' | 'area' | 'melee' }`.
 */
export function effectFor(move) {
  const type = TYPES.includes(move.type) ? move.type : 'normal'
  const colour = TYPE_DATA[type].color
  const palette = ramp(colour)
  const cast = { id: 'cast', dur: DUR.cast, anchor: 'attacker' }
  const hit = { id: 'impact', dur: DUR.impact, anchor: 'target' }
  let travel = null
  switch (move.spatial) {
    case 'line':
    case 'long':
      travel = { id: 'line', dur: DUR.line, anchor: 'attacker', mode: 'lane' }
      break
    case 'homing':
      travel = { id: 'arc', dur: DUR.arc, anchor: 'attacker', mode: 'arc' }
      break
    case 'area':
      travel = { id: 'area', dur: DUR.area, anchor: 'target', mode: 'area' }
      break
    case 'melee':
      travel = { id: 'melee', dur: DUR.melee, anchor: 'target', mode: 'melee' }
      break
    default:
      break
  }
  return { type, colour, palette, cast, travel, impact: move.cls === 'status' ? null : hit }
}
