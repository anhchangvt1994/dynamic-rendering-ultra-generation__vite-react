const ALPHA_MIN = 24

/** Bounding box (0..1 of the image) of the pixels that are really drawn; faint antialiasing is ignored. */
export function boxFromAlpha(data, w, h) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < ALPHA_MIN) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null
  const r = (n) => Math.round(n * 1e6) / 1e6
  return { x0: r(x0 / w), x1: r((x1 + 1) / w), y0: r(y0 / h), y1: r((y1 + 1) / h) }
}

/** Where the drawn mass sits in its image: horizontal centre, feet line, and its height and width shares. */
export function layoutFor(box) {
  if (!box) return { cx: 0.5, by1: 0.95, hf: 0.9, wf: 0.8 }
  const r = (n) => Math.round(n * 1e6) / 1e6
  return { cx: r((box.x0 + box.x1) / 2), by1: box.y1, hf: r(box.y1 - box.y0), wf: r(box.x1 - box.x0) }
}

/**
 * Scale and shift (in frame units) that put the drawn mass in the middle of a square frame at a size of `fill`
 * (capped by `max`), so a long tail or a wing no longer decides where a Pokémon seems to stand.
 * `anchor: 'feet'` plants the bottom of the mass on the ground line instead of centring it vertically.
 */
export function fitFor(box, { fill = 0.86, max = 2.4, anchor = 'center' } = {}) {
  if (!box) return { s: 1, dx: 0, dy: 0 }
  const wf = box.x1 - box.x0
  const hf = box.y1 - box.y0
  const s = Math.min(fill / wf, fill / hf, max)
  const dx = (0.5 - (box.x0 + box.x1) / 2) * s
  const dy = anchor === 'feet' ? 0.5 + fill / 2 - (0.5 + (box.y1 - 0.5) * s) : (0.5 - (box.y0 + box.y1) / 2) * s
  return { s, dx, dy }
}
