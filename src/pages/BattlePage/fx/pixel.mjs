// The pixelfx surface the battle uses. Effects are loaded lazily so a battle only pays for what it plays.
import { EFFECTS } from './registry.mjs'

export { clearFrame, composite, createFrame, createFx } from './vendor/pixelfx/core/index.js'
import { clearFrame, composite, createFrame, createFx } from './vendor/pixelfx/core/index.js'

const cache = new Map()
/** The module of an effect id such as 'fire/flamethrower'; throws for an id we do not ship. */
export function loadEffect(id) {
  const load = EFFECTS[id]
  if (!load) return Promise.reject(new Error(`unknown effect ${id}`))
  if (!cache.has(id)) cache.set(id, load())
  return cache.get(id)
}

/**
 * Plays an effect for `steps` fixed steps and returns the last frame as RGBA bytes.
 * Used by tests and by the thumbnail previews; the live player drives createFx itself.
 */
export function render(mod, { seed = 1, steps = 30, step = 1 / 60, palette, flip = false, angle = 0 } = {}) {
  const [width, height] = mod.meta.size
  const frame = createFrame(width, height)
  const data = new Uint8ClampedArray(width * height * 4)
  const opts = { x: mod.meta.origin[0], y: mod.meta.origin[1], seed, flip, angle }
  if (palette) opts.palette = palette
  const fx = createFx(mod, opts)
  for (let i = 0; i < steps; i++) fx.update(step)
  clearFrame(frame)
  fx.draw(frame, 'back')
  fx.draw(frame, 'front')
  composite(frame, data, 0)
  return { width, height, data }
}
