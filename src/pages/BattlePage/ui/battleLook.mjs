import { sizeOf } from '../../BagPage/individuals/display.mjs'

const FILL = 0.92

/**
 * How one of the player's own individuals looks on the field: its palette and marks (drawn by the room's
 * shader) and its size as a share of the cell. Wild and trainer Pokémon have none and keep the plain sprite.
 */
export function lookOf(c) {
  const appearance = c?.side === 0 ? c.build?.appearance : null
  if (!appearance) return null
  return { appearance, fill: Math.min(1.02, Math.round(FILL * sizeOf(c.uid).scale * 1000) / 1000) }
}

/** The built animation (512 px) shares the rig's frames; the still artwork (475 px) does not. */
export const isAnimatedSize = (natural) => !!natural && Math.max(natural.width, natural.height) >= 500
