import { Color } from 'three'

/** Same hue, printed-paper pigment: saturation capped and eased down, value pulled into a soft mid range. Keeps each island's identity. */
export function paperTone(hex, { mute = 0.66, cap = 0.55 } = {}) {
  const c = new Color(hex), h = c.getHSL({})
  const s = Math.min(cap, h.s * mute), l = Math.min(0.92, Math.max(0.4, h.l * 0.92 + 0.03))
  return '#' + c.setHSL(h.h, s, l).getHexString()
}
