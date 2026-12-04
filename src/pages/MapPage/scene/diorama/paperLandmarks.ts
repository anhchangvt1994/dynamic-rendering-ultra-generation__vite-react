import { Vector3 } from 'three'
import { bar, palm, type Ctx } from './builders'
import { blob, box, cone, cyl, disc, mat, within } from './kit'

const TAU = Math.PI * 2
/** One signature landmark per region, built from the same paper forms as Kanto's lighthouse. Base sits on y. */
export function paperLandmark(c: Ctx, kind: string, x: number, y: number, z: number) {
  const m = mat({ p: [x, y, z] })
  c.shade.add(disc(), '#2b2a58', mat({ p: [x + 3, y + 0.16, z - 2], s: [16, 1, 14], r: [-Math.PI / 2, 0, 0] }))
  const at = (px: number, py: number, pz: number) => new Vector3(px, py, pz).applyMatrix4(m).toArray()
  if (kind === 'pagoda') {
    c.kit.add(cyl(9, 10, 2, 8), '#cdbfa8', within(m, { p: [0, 1, 0] }))
    for (let i = 0; i < 5; i++) {
      const w = 10 - i * 1.5
      c.kit.add(box(), '#f3e6c4', within(m, { p: [0, 4 + i * 6, 0], s: [w, 4, w] }), { top: '#fffaf0' })
      c.kit.add(cone(4), i % 2 ? '#2f8f7a' : '#b9532e', within(m, { p: [0, 7 + i * 6, 0], s: [w + 6, 3, w + 6], r: [0, Math.PI / 4, 0] }), { top: '#e07a4a' })
    }
    c.kit.add(cone(5), '#e8b94a', within(m, { p: [0, 36, 0], s: [1.4, 6, 1.4] }))
  } else if (kind === 'volcano') {
    c.kit.add(cone(9), '#6e5a60', within(m, { p: [0, 9, 0], s: [20, 18, 20] }), { top: '#9a8088', tint: 0.08 })
    c.kit.add(cone(9), '#8f3e35', within(m, { p: [0, 21, 0], s: [10, 10, 10] }), { top: '#d1583a' })
    c.kit.add(cyl(3, 3.4, 1.4, 9), '#ff7a2a', within(m, { p: [0, 26.2, 0] }), { top: '#ffd23f' })
    for (let i = 0; i < 4; i++) c.kit.add(blob(0, 0.2, i), '#e8e2d6', within(m, { p: [Math.sin(i) * 2, 30 + i * 3.4, Math.cos(i) * 2], s: 2 + i * 0.7 }))
  } else if (kind === 'spire') {
    for (let i = 0; i < 5; i++) c.kit.add(cone(6), i % 2 ? '#9fa7d8' : '#cfd3f0', within(m, { p: [0, 6 + i * 9, 0], s: [10 - i * 1.6, 13, 10 - i * 1.6], r: [0, i * 0.5, 0] }), { top: '#ffffff', tint: 0.06 })
    c.kit.add(cone(5), '#ffffff', within(m, { p: [0, 50, 0], s: [2.4, 8, 2.4] }))
  } else if (kind === 'ferris') {
    const hub = at(0, 24, 0), P = (i: number, r: number) => at(Math.cos((i / 16) * TAU) * r, 24 + Math.sin((i / 16) * TAU) * r, 0)
    for (let i = 0; i < 16; i++) bar(c.kit, P(i, 20), P(i + 1, 20), 0.5, 0.5, '#f3f0e6')
    for (let i = 0; i < 8; i++) {
      bar(c.kit, hub, P(i * 2, 20), 0.25, 0.25, '#cfc7b8')
      const g = P(i * 2, 20)
      c.kit.add(box(), ['#ff9ab8', '#ffd23f', '#7ac8ff', '#5fe3b4'][i % 4], mat({ p: [g[0], g[1] - 1.6, g[2]], s: [3.2, 2.6, 3.2] }))
    }
    for (const s of [-1, 1]) bar(c.kit, hub, at(s * 9, 0, 0), 0.8, 0.9, '#8a96b0')
  } else if (kind === 'prism') {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bar(c.kit, at(sx * 9, 0, sz * 9), at(sx * 1.6, 44, sz * 1.6), 0.9, 0.5, '#e8e0d0')
    for (const [h, w] of [[14, 9.6], [28, 6]]) c.kit.add(box(), '#8a96b0', within(m, { p: [0, h, 0], s: [w, 1.2, w] }))
    c.kit.add(cyl(2.2, 2.6, 5, 8), '#fff1a6', within(m, { p: [0, 46.5, 0] }), { top: '#ffffff' })
    c.kit.add(cone(8), '#e8e0d0', within(m, { p: [0, 54, 0], s: [3, 9, 3] }))
  } else if (kind === 'palmhut') {
    c.kit.add(cyl(6, 6.6, 5, 8), '#e8d3a0', within(m, { p: [0, 2.5, 0] }), { top: '#fff1c4' })
    c.kit.add(cone(8), '#c9a24a', within(m, { p: [0, 8, 0], s: [10, 6, 10] }), { top: '#e8c870', tint: 0.06 })
    c.kit.add(box(), '#7c4a2c', within(m, { p: [0, 1.8, 6.2], s: [2.4, 3.6, 0.5] }))
    palm(c, x + 10, y, z + 2, 1, 0.5)
  } else if (kind === 'castle') {
    c.kit.add(box(), '#d8d2c6', within(m, { p: [0, 8, 0], s: [14, 16, 14] }), { top: '#f4f0e6', tint: 0.04 })
    for (let i = -3; i <= 3; i++) c.kit.add(box(), '#cfc8ba', within(m, { p: [i * 2, 17, 7], s: [1.2, 2, 1.2] }))
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      c.kit.add(cyl(3.2, 3.6, 22, 8), '#cfc8ba', within(m, { p: [sx * 8, 11, sz * 8] }), { top: '#f4f0e6' })
      c.kit.add(cone(8), '#6f86b8', within(m, { p: [sx * 8, 25, sz * 8], s: [8, 7, 8] }), { top: '#9db3e0' })
    }
    c.kit.add(box(), '#5a4636', within(m, { p: [0, 3.2, 7.2], s: [4, 6.4, 0.5] }))
  } else {
    // crater: a ring of stone around a glowing bowl
    for (let i = 0; i < 10; i++) c.kit.add(blob(0, 0.3, i), i % 2 ? '#d99a6c' : '#c98a62', within(m, { p: [Math.cos((i / 10) * TAU) * 11, 2, Math.sin((i / 10) * TAU) * 11], s: [4.2, 3.6, 4.2] }), { top: '#f0c8a0' })
    c.kit.add(cyl(7.5, 8, 0.8, 10), '#ff9a4a', within(m, { p: [0, 0.6, 0] }), { top: '#ffd23f' })
    for (let i = 0; i < 3; i++) c.kit.add(cone(5), '#b97a58', within(m, { p: [Math.cos(i * 2.1) * 3, 7, Math.sin(i * 2.1) * 3], s: [3, 14 - i * 2, 3] }), { top: '#e8b890' })
  }
}
