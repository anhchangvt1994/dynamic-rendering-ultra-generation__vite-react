// Turning the island (pure). The camera orbits the island's centre: `yaw` is the heading in radians, unbounded
// (it may wind past a full circle), and 0 is the original view.
const TAU = Math.PI * 2

/** The signed shortest change from angle a to angle b, in (-π, π]. */
export const turnDelta = (a, b) => {
  const d = (((b - a) % TAU) + TAU * 1.5) % TAU - Math.PI
  return d === -Math.PI ? Math.PI : d
}

/** Angle of the line from point a to point b (two fingers). */
export const angleBetween = (a, b) => Math.atan2(b.y - a.y, b.x - a.x)

/** True once the island is turned away from the original view (a full circle counts as home). */
export const turnedAway = (yaw) => Math.abs(turnDelta(0, yaw)) > 0.03

/**
 * Tells a notched mouse wheel from a touchpad scroll, once per gesture (a gesture ends after `pause` ms of quiet).
 * A wheel notch arrives as one big step (or in whole lines) with no sideways part; a touchpad starts with small
 * fractional steps and keeps streaming. The size is not compared to 100/120: display scaling and browser zoom
 * change it (125% gives 125/150), so only "big first step" is used.
 */
export const createWheelClassifier = ({ pause = 200, notch = 40 } = {}) => {
  let last = -Infinity
  let kind = 'touchpad'
  return (e, now) => {
    if (now - last > pause) {
      kind = Math.abs(e.deltaX) <= 0.5 && (e.deltaMode !== 0 || Math.abs(e.deltaY) >= notch) ? 'mouse' : 'touchpad'
    }
    last = now
    return kind
  }
}

/** Radians one wheel event turns the island: scrolling down turns it one way, up the other. */
export const wheelTurn = (e) => Math.max(-150, Math.min(150, e.deltaY * (e.deltaMode === 1 ? 16 : 1))) * 0.004

/**
 * How far the camera target moves on the ground for a drag of (dx, dy) screen pixels, so the land follows the
 * finger at any heading. `k` is world units per pixel, `sinPitch` the camera's tilt factor.
 */
export const panOnGround = (dx, dy, yaw, k, sinPitch) => {
  const right = dx * k
  const back = (dy * k) / sinPitch
  const s = Math.sin(yaw), c = Math.cos(yaw)
  return [0 - (right * c + back * s), 0 - (back * c - right * s)]
}

/** True when a point (island-local x, z) is on the far side of the island from a camera at heading `yaw`. */
export const behindIsland = (x, z, yaw, depth) => x * Math.sin(yaw) + z * Math.cos(yaw) < -depth
