// Kanto's sea block for any coast (pure): faceted turquoise skin coloured by depth, a clear wall in one
// water gradient, and a sandy seabed shelving from the island edge down to the floor.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { OCEAN_D, seabedY, waterTone } from './reef.mjs'

const c01 = (v) => Math.min(1, Math.max(0, v))
const SEA = -0.2

export function oceanSlabGeometry(coastAt, heightAt, SEG = 128, RW = 40) {
  const trayAt = (a) => coastAt(a) * 1.17 + 16
  const tone = (u) => new Color(waterTone(u)), shallow = new Color('#b4d4bd'), sand = new Color('#ffe28a')
  const waterColour = (d) => (d < 2.4 ? shallow.clone().lerp(tone(0), d / 2.4) : tone(0).lerp(tone(0.5), c01((d - 2.4) / 6)))
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const jit = (k, a) => k.offsetHSL((rnd() - 0.5) * a * 0.15, (rnd() - 0.5) * a * 0.4, (rnd() - 0.5) * a)
  const facets = (tris, colourOf) => {
    const pos = [], col = []
    for (const t of tris) {
      const k = colourOf([(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3])
      for (const v of t) { pos.push(...v); col.push(k.r, k.g, k.b) }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  }
  const ang = (s) => ((s % SEG) / SEG) * Math.PI * 2
  // surface: rings out to the tray, faintly rippled, turquoise over the shelf deepening to Kanto blue
  const ring = Array.from({ length: RW + 1 }, (_, r) => Array.from({ length: SEG }, (_, s) => {
    const a = ang(s), u = r / RW
    return [Math.cos(a) * trayAt(a) * u, SEA + (r === RW ? 0 : (rnd() - 0.5) * 0.3), Math.sin(a) * trayAt(a) * u]
  }))
  const st = []
  for (let r = 0; r < RW; r++) for (let s = 0; s < SEG; s++) {
    const a = ring[r][s], b = ring[r][(s + 1) % SEG], c = ring[r + 1][s], d = ring[r + 1][(s + 1) % SEG]
    if (r > 0) st.push([a, c, b])
    st.push([b, c, d])
  }
  const surface = facets(st, ([x, , z]) => {
    // Kanto's shelf (0.2 - (e-1)*34) sets the pale band offshore; inland water (bays, lakes) uses its own depth
    const e = Math.hypot(x, z) / coastAt(Math.atan2(z, x)), h = heightAt(x, z), off = c01((e - 1) / 0.35)
    const d = e >= 1 ? Math.max(0, (e - 1) * 34 - 0.2) : h <= 0.2 ? -h : 0.4
    return jit(waterColour(Math.max(d, off * 6.5)), 0.045)
  })
  // clear wall: smooth per-vertex gradient, closed all round
  const ROWS = 8, wp = [], wc = [], wi = []
  for (let r = 0; r <= ROWS; r++) {
    const y = SEA + (-OCEAN_D - SEA) * (r / ROWS), k = tone(c01((SEA - y) / OCEAN_D))
    for (let i = 0; i < SEG; i++) { const a = ang(i); wp.push(Math.cos(a) * trayAt(a), y, Math.sin(a) * trayAt(a)); wc.push(k.r, k.g, k.b) }
  }
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < SEG; i++) { const n = (i + 1) % SEG, p = r * SEG, q = (r + 1) * SEG; wi.push(p + i, q + i, p + n, p + n, q + i, q + n) }
  const wall = new BufferGeometry()
  wall.setAttribute('position', new Float32BufferAttribute(wp, 3))
  wall.setAttribute('color', new Float32BufferAttribute(wc, 3))
  wall.setIndex(wi)
  // seabed shelving from the island edge (rf 0.86) to the flat floor at the wall
  const RS = 12, SB = 96, P = (a, rf) => [Math.cos(a) * trayAt(a) * rf, seabedY(rf), Math.sin(a) * trayAt(a) * rf], ft = []
  for (let i = 0; i < SB; i++) {
    const a0 = (i / SB) * Math.PI * 2, a1 = ((i + 1) / SB) * Math.PI * 2
    for (let j = 0; j < RS; j++) {
      const r0 = 0.86 + (j / RS) * 0.14, r1 = 0.86 + ((j + 1) / RS) * 0.14
      ft.push([P(a0, r0), P(a0, r1), P(a1, r0)], [P(a1, r0), P(a0, r1), P(a1, r1)])
    }
    ft.push([[0, -3.5, 0], P(a1, 0.86), P(a0, 0.86)])
  }
  const floor = facets(ft, ([, y]) => jit(sand.clone().lerp(tone(c01((SEA - y) / OCEAN_D)), 0.2 + c01((-3.5 - y) / OCEAN_D) * 0.3), 0.03))
  return { surface, wall, floor, trayAt }
}
