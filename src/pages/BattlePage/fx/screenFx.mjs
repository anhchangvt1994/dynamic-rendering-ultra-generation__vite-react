/** Screen shake offset in px `t` seconds after a hit of strength `amp`: a quick decaying wobble, then still. */
export function shakeOffset(t, amp) {
  const fade = Math.exp(-t * 7)
  if (fade < 0.02 || amp <= 0) return [0, 0]
  return [Math.round(Math.sin(t * 83) * amp * fade), Math.round(Math.cos(t * 67) * amp * 0.6 * fade)]
}

/** White flash alpha `t` seconds after a hit: 1 at once, eased out to 0 at `dur`. */
export const flashAlpha = (t, dur) => (t >= dur ? 0 : (1 - Math.max(0, t) / dur) ** 2)
