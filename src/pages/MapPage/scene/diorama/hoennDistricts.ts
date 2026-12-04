import { Kit, ball, blob, box, cone, cyl, mat } from './kit'
import { bar } from './builders'
import * as T from './hoennTerrain.mjs'

const WOOD = ['#b8683c', '#9c5430'], CREAM = '#fff1d2'

/** Dewford: a plank house on stilts over the water, with ladder and a hanging net. */
export function stiltHouse(k: Kit, x: number, z: number, turn: number, i: number) {
  const y = 1.2, m = (p: number[], s: number[], r = [0, turn, 0]) => mat({ p: [x + p[0], y + p[1], z + p[2]], s: s as any, r: r as any })
  for (const [dx, dz] of [[-3.5, -3], [3.5, -3], [-3.5, 3], [3.5, 3]]) k.add(cyl(0.4, 0.5, 9, 6), WOOD[1], mat({ p: [x + dx, y - 3.2, z + dz] }))
  k.add(box(), WOOD[0], m([0, 1.2, 0], [10, 0.7, 8]), { top: '#e0a470' })
  k.add(box(), CREAM, m([0, 4.2, 0], [7.4, 5, 5.8]), { top: '#fff9e8' })
  k.add(cone(4), i % 2 ? '#2fb8d8' : '#ff8a3a', m([0, 8, 0], [5.8, 3.6, 5], [0, turn + Math.PI / 4, 0]), { top: '#ffd49a' })
  k.add(box(), '#8a4a2c', m([0, 3.2, 3], [1.8, 3, 0.4]))
  k.add(box(), '#7fd8ff', m([2.2, 4.6, 3], [1.5, 1.5, 0.3]))
  k.add(box(), WOOD[1], m([0, 0.4, 7], [1.6, 0.4, 5], [0, turn, 0.2]))
  for (let j = 0; j < 3; j++) k.add(ball(5, 4), j % 2 ? '#ff5a4a' : '#ffd23f', m([-3 + j * 3, 2, -5.2], [0.7, 0.7, 0.7]))
}

/** Fortree: a round house raised among the trunks on a platform, with a rope bridge down to the ground. */
export function treeHouse(k: Kit, x: number, y: number, z: number, lift: number, turn: number, i: number) {
  const top = y + lift
  bar(k, [x, y, z], [x + 0.6, top, z], 1.1, 0.8, '#8c4a2c')
  for (let b = 0; b < 2; b++) { const a = b * 3.14 + i; k.add(blob(1, 0.1, b + i), b % 2 ? '#2fd36a' : '#52e87a', mat({ p: [x + Math.cos(a) * 3, top + 6.5, z + Math.sin(a) * 3], s: [5.5, 2.6, 4.6] }), { top: '#b6f58a', tint: 0.04 })}
  k.add(cyl(5.6, 5.6, 0.7, 10), WOOD[0], mat({ p: [x, top, z] }), { top: '#e0a470' })
  k.add(cyl(3.4, 3.4, 3.6, 10), CREAM, mat({ p: [x, top + 2.2, z] }), { top: '#fff9e8' })
  k.add(cone(10), i % 2 ? '#ee4b3f' : '#16bfa8', mat({ p: [x, top + 5.6, z], s: [4.6, 3.2, 4.6] }), { top: '#ff9a88' })
  k.add(box(), '#8a4a2c', mat({ p: [x + Math.sin(turn) * 3.4, top + 1.8, z + Math.cos(turn) * 3.4], s: [1.3, 2.2, 0.3], r: [0, turn, 0] }))
  const n = 9, ex = x + Math.sin(turn) * 12, ez = z + Math.cos(turn) * 12
  for (let s = 0; s < n; s++) { const u = s / (n - 1); k.add(box(), '#c8884c', mat({ p: [x + (ex - x) * u, top - 0.2 - u * lift * 0.96, z + (ez - z) * u], s: [1.6, 0.18, 1], r: [0, turn, 0] })) }
}

/** Mossdeep: a small space centre: white dome, launch gantry and a dish. */
export function spaceCentre(k: Kit, x: number, z: number) {
  const y = T.groundAt(x, z)
  k.add(cyl(9, 10, 1.4, 12), '#e9e4d8', mat({ p: [x, y + 0.7, z] }), { top: '#ffffff' })
  k.add(ball(12, 8), '#f4f7ff', mat({ p: [x - 4, y + 1.4, z], s: [6, 4.6, 6] }), { top: '#ffffff' })
  k.add(box(), '#2f6fe0', mat({ p: [x - 4, y + 2.8, z], s: [10, 0.6, 0.6] }))
  bar(k, [x + 5, y, z - 2], [x + 5, y + 20, z - 2], 0.8, 0.5, '#8a96a8')
  bar(k, [x + 8, y, z - 2], [x + 8, y + 20, z - 2], 0.8, 0.5, '#8a96a8')
  for (let j = 0; j < 4; j++) k.add(box(), '#c4ccd8', mat({ p: [x + 6.5, y + 4 + j * 4.5, z - 2], s: [3, 0.4, 0.4] }))
  k.add(cone(8), '#ff5a3c', mat({ p: [x + 6.5, y + 22, z - 2], s: [1.8, 6, 1.8] }), { top: '#ffd0b0' })
  k.add(cyl(3.2, 0.5, 1.6, 10), '#e9e4d8', mat({ p: [x + 12, y + 3.4, z + 6], r: [0.7, 0, 0.5] }), { top: '#ffffff' })
}

/** Lavaridge: tiered hot-spring pools stepping down the flank, wooden bath deck, stone lantern & rim. */
export function hotSpring(k: Kit, x: number, y: number, z: number, i: number) {
  k.add(box(), '#b86e42', mat({ p: [x + 5.8, y + 0.5, z], s: [3.2, 0.7, 6.2] }), { top: '#ebba82' })
  for (let t = 0; t < 2; t++) {
    k.add(cyl(5.8 - t * 1.7, 6.2 - t * 1.7, 1.0, 10), '#7a453b', mat({ p: [x, y + 0.35 + t * 0.45, z] }), { top: '#e2a384' })
    k.add(cyl(4.8 - t * 1.7, 4.8 - t * 1.7, 0.4, 10), '#28f0d4', mat({ p: [x, y + 0.95 + t * 0.45, z] }), { top: '#ccfff6' })
  }
  k.add(cyl(0.6, 0.8, 2.6, 6), '#9e624d', mat({ p: [x - 5.6, y + 1.3, z + 2] }), { top: '#e8b698' })
  k.add(box(), '#ffe678', mat({ p: [x - 5.6, y + 2.9, z + 2], s: [1.3, 1.1, 1.3] }), { top: '#ffffff' })
  for (let b = 0; b < 3; b++) k.add(ball(5, 4), '#ffffff', mat({ p: [x + (b - 1) * 1.4, y + 1.8 + b * 0.3, z], s: [0.8, 0.5, 0.8] }))
  void i
}

/** Colorful tropical hibiscus flower bed with white garden fence, bench, and lantern. */
export function tropicalGarden(k: Kit, x: number, y: number, z: number, turn: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0] })
  const blooms = ['#ff4d7e', '#ffab2e', '#9c6bff', '#2fd4c8']
  void m
  for (let row = -1; row <= 1; row += 2) {
    const rx = x + Math.cos(turn) * row * 2.1, rz = z - Math.sin(turn) * row * 2.1
    k.add(box(), '#a3653e', mat({ p: [rx, y + 0.35, rz], s: [9.5, 0.6, 2.4], r: [0, turn, 0] }), { top: '#d9965c' })
    for (let i = -3; i <= 3; i += 2) {
      const fx = rx + Math.sin(turn) * i * 1.1, fz = rz + Math.cos(turn) * i * 1.1
      k.add(blob(0, 0.15, i + 4), '#30cc6a', mat({ p: [fx, y + 0.9, fz], s: [1.1, 0.65, 1.1] }), { top: '#9ef27a' })
      k.add(ball(6, 5), blooms[(Math.abs(i) + (row > 0 ? 1 : 0)) % 4], mat({ p: [fx, y + 1.45, fz], s: 0.55 }), { top: '#ffffff' })
    }
  }
  for (const sx of [-5.2, 5.2]) {
    k.add(box(), '#fff6e0', mat({ p: [x + Math.cos(turn) * sx, y + 1.0, z - Math.sin(turn) * sx], s: [0.45, 2, 7.6], r: [0, turn, 0] }))
  }
}

/** Dewford wooden boardwalk linking its coastal stilt houses. */
export function boardwalkStrip(k: Kit, points: { x: number; z: number }[]) {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1], steps = 5
    for (let s = 0; s <= steps; s++) {
      const u = s / steps, px = a.x + (b.x - a.x) * u, pz = a.z + (b.z - a.z) * u
      k.add(box(), s % 2 ? '#b86f3f' : '#c8824c', mat({ p: [px, 1.15, pz], s: [3.2, 0.38, 3.2], r: [0, Math.atan2(b.x - a.x, b.z - a.z), 0] }), { top: '#ebba82' })
    }
  }
}

/** Sootopolis: stone steps and a ring of white-roofed houses on the crater rim, facing the water. */
export function craterRim(k: Kit) {
  const c = T.CRATER_LAKE
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, r = c.r + 11, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, y = T.groundAt(x, z)
    if (!T.isLand(x, z)) continue
    k.add(box(), CREAM, mat({ p: [x, y + 2.2, z], s: [5.4, 4.4, 4.4], r: [0, -a, 0] }), { top: '#fff9e8' })
    k.add(cone(4), i % 2 ? '#2f9fe8' : '#ee4b3f', mat({ p: [x, y + 5.6, z], s: [4.6, 3, 4.6], r: [0, -a + Math.PI / 4, 0] }), { top: '#9fd8ff' })
  }
  for (let s = 0; s < 10; s++) { const a = 0.6, r = c.r + 2 + s * 1.1; k.add(box(), '#e2c394', mat({ p: [c.x + Math.cos(a) * r, T.groundAt(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r) + 0.2, c.z + Math.sin(a) * r], s: [3, 0.5, 1.6] })) }
}
