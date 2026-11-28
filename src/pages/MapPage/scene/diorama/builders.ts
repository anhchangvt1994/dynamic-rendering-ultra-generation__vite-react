import { Matrix4, Quaternion, Vector3 } from 'three'
import { Kit, ball, blob, box, cone, cyl, disc, frond, gable, mat, tri, within } from './kit'

export type Ctx = { kit: Kit; shade: Kit }
const TAU = Math.PI * 2
const UP = new Vector3(0, 1, 0)

/** A tapering bar from A to B: trunks, rails, masts. */
export function bar(k: Kit, a: number[], b: number[], r0: number, r1: number, colour: string, seg = 5, o: { top?: string } = {}) {
  const A = new Vector3(a[0], a[1], a[2])
  const B = new Vector3(b[0], b[1], b[2])
  const d = B.clone().sub(A)
  const len = d.length()
  const q = new Quaternion().setFromUnitVectors(UP, d.clone().normalize())
  const m = new Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), q, new Vector3(1, 1, 1))
  k.add(cyl(r0, r1, len, seg), colour, m, o)
}
const shadow = (c: Ctx, x: number, y: number, z: number, rx: number, rz = rx, a = 0.5) => c.shade.add(disc(), '#2b2a58', mat({ p: [x + rx * 0.3, y + 0.16, z - rz * 0.18], s: [rx, 1, rz * (0.8 + a * 0.2)], r: [-Math.PI / 2, 0, 0] }))

const RUST = ['#c4472f', '#e6862b', '#d9b43d', '#b8392e']
const GREEN = ['#4fb868', '#79cf6e', '#37a064', '#2d9a8a']

export function palm(c: Ctx, x: number, y: number, z: number, s: number, turn: number) {
  shadow(c, x, y, z, 6 * s)
  const lean = 0.5 + (Math.sin(turn * 3) + 1) * 0.25
  let p = [x, y, z]
  const pts = [p]
  for (let i = 1; i <= 4; i++) {
    const t = i / 4
    p = [x + Math.sin(turn) * lean * 6.5 * t * t * s, y + 3.3 * i * s, z + Math.cos(turn) * lean * 6.5 * t * t * s]
    pts.push(p)
  }
  for (let i = 0; i < 4; i++) bar(c.kit, pts[i], pts[i + 1], (1.05 - i * 0.1) * s, (0.95 - i * 0.1) * s, i % 2 ? '#8a5a3a' : '#9d6a44')
  const top = pts[4]
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + turn
    c.kit.add(frond(8.2 * s, 0.7), '#4fb53c', mat({ p: [top[0], top[1] + 0.3, top[2]], r: [-0.28 + (i % 2) * 0.35, a, 0] }), { top: '#93e55f', tint: 0.07 })
  }
  c.kit.add(blob(0, 0.1, 3), '#6b4a2e', mat({ p: [top[0], top[1] - 0.4, top[2]], s: 1.1 * s }))
}

export function acacia(c: Ctx, x: number, y: number, z: number, s: number, turn: number, i: number) {
  shadow(c, x, y, z, 9 * s)
  const col = RUST[i % RUST.length]
  const top = [x + Math.sin(turn) * 1.4 * s, y + 9.2 * s, z + Math.cos(turn) * 1.4 * s]
  bar(c.kit, [x, y, z], [x + Math.sin(turn) * 0.6 * s, y + 5 * s, z + Math.cos(turn) * 0.6 * s], 0.85 * s, 0.7 * s, '#6e4a35')
  bar(c.kit, [x + Math.sin(turn) * 0.6 * s, y + 5 * s, z + Math.cos(turn) * 0.6 * s], top, 0.7 * s, 0.5 * s, '#7a533a')
  bar(c.kit, [x + Math.sin(turn) * 0.6 * s, y + 5 * s, z + Math.cos(turn) * 0.6 * s], [top[0] + 3.5 * s, top[1] + 0.6 * s, top[2] - 1 * s], 0.5 * s, 0.35 * s, '#7a533a')
  c.kit.add(blob(1, 0.16, 5), col, mat({ p: [top[0], top[1] + 1.4 * s, top[2]], s: [8.6 * s, 2.6 * s, 8.2 * s], r: [0, turn, 0] }), { top: '#f6d68a', tint: 0.08 })
  c.kit.add(blob(1, 0.2, 6), col, mat({ p: [top[0] + 3.6 * s, top[1] + 1 * s, top[2] - 1 * s], s: [4.6 * s, 1.9 * s, 4.4 * s] }), { top: '#f6d68a', tint: 0.08 })
  c.kit.add(blob(1, 0.2, 7), col, mat({ p: [top[0] - 2.8 * s, top[1] + 2.3 * s, top[2] + 1.4 * s], s: [4.2 * s, 1.7 * s, 4 * s] }), { top: '#f6d68a', tint: 0.08 })
}

export function pine(c: Ctx, x: number, y: number, z: number, s: number, i: number) {
  shadow(c, x, y, z, 4.2 * s)
  c.kit.add(cyl(0.6, 0.8, 3, 5), '#6e4a35', mat({ p: [x, y + 1.5 * s, z], s }))
  const col = ['#2f9468', '#3fa575', '#27876a'][i % 3]
  for (let k = 0; k < 4; k++) c.kit.add(cone(7), col, mat({ p: [x, y + (4.2 + k * 3.7) * s, z], s: [(5.2 - k * 1.05) * s, 5.4 * s, (5.2 - k * 1.05) * s], r: [0, k, 0] }), { top: '#74d49a', tint: 0.06 })
}

export function round(c: Ctx, x: number, y: number, z: number, s: number, turn: number, i: number) {
  shadow(c, x, y, z, 6 * s)
  c.kit.add(cyl(0.7, 0.95, 5.4, 5), '#7a5238', mat({ p: [x, y + 2.7 * s, z], s }))
  const col = GREEN[i % GREEN.length]
  c.kit.add(blob(1, 0.18, i), col, mat({ p: [x, y + 8 * s, z], s: [4.6 * s, 4 * s, 4.6 * s], r: [0, turn, 0] }), { top: '#b6f08a', tint: 0.08 })
  c.kit.add(blob(1, 0.2, i + 3), col, mat({ p: [x + 2.7 * s, y + 6.8 * s, z + 1.2 * s], s: [3 * s, 2.7 * s, 3 * s] }), { top: '#b6f08a', tint: 0.08 })
  c.kit.add(blob(1, 0.2, i + 7), col, mat({ p: [x - 2.2 * s, y + 10.2 * s, z - 1 * s], s: [3 * s, 2.7 * s, 3 * s] }), { top: '#c8f59a', tint: 0.08 })
}

export function bush(c: Ctx, x: number, y: number, z: number, s: number, i: number) {
  shadow(c, x, y, z, 3 * s)
  const col = GREEN[(i + 1) % GREEN.length]
  c.kit.add(blob(1, 0.2, i), col, mat({ p: [x, y + 1.4 * s, z], s: [2.6 * s, 1.9 * s, 2.4 * s] }), { top: '#b6f08a' })
  c.kit.add(blob(1, 0.2, i + 2), col, mat({ p: [x + 1.8 * s, y + 1 * s, z + 0.6 * s], s: [1.8 * s, 1.4 * s, 1.7 * s] }), { top: '#b6f08a' })
}

export function boulder(c: Ctx, x: number, y: number, z: number, s: number, turn: number, i: number) {
  shadow(c, x, y, z, 3.4 * s)
  c.kit.add(blob(0, 0.3, i), i % 2 ? '#b9916d' : '#a48564', mat({ p: [x, y + 1 * s, z], s: [3.3 * s, 2.3 * s, 2.9 * s], r: [0.2, turn, 0.1] }), { top: '#ead6b8', tint: 0.09 })
}

export function spire(c: Ctx, x: number, y: number, z: number, s: number, turn: number) {
  shadow(c, x, y, z, 9 * s)
  const col = ['#e5a06a', '#d78a5a', '#eab27c']
  c.kit.add(cone(5), col[0], mat({ p: [x, y + 15 * s, z], s: [6.5 * s, 30 * s, 5.5 * s], r: [0.04, turn, 0.05] }), { top: '#f6d2a6', tint: 0.1 })
  c.kit.add(cone(5), col[1], mat({ p: [x + 5.5 * s, y + 10 * s, z + 1.5 * s], s: [4.6 * s, 20 * s, 4.2 * s], r: [0, turn + 1, -0.07] }), { top: '#f0c08e', tint: 0.1 })
  c.kit.add(blob(0, 0.3, 4), '#b88060', mat({ p: [x - 4 * s, y + 1.4 * s, z - 2 * s], s: [4 * s, 2.6 * s, 3.4 * s] }), { top: '#e4c8a6' })
}

const WIN = '#9fdcf2'
const FRAME = '#fff8ec'
function window_(c: Ctx, m: Matrix4, x: number, y: number, z: number, w: number, h: number) {
  c.kit.add(box(), FRAME, within(m, { p: [x, y, z + 0.05], s: [w + 0.5, h + 0.5, 0.35] }), { tint: 0 })
  c.kit.add(box(), WIN, within(m, { p: [x, y, z + 0.25], s: [w, h, 0.3] }), { top: '#d9f4ff', tint: 0.02 })
}
function door(c: Ctx, m: Matrix4, x: number, z: number, h = 3.7) {
  c.kit.add(box(), '#7c4a2c', within(m, { p: [x, h / 2, z + 0.1], s: [2.4, h, 0.5] }), { tint: 0.03 })
  c.kit.add(box(), '#ece0c8', within(m, { p: [x, 0.25, z + 0.9], s: [3.4, 0.5, 1.6] }), { tint: 0.02 })
}
function chimney(c: Ctx, m: Matrix4, x: number, y: number, z: number) {
  c.kit.add(box(), '#b5593a', within(m, { p: [x, y, z], s: [1.6, 4.4, 1.6] }), { top: '#cf7a58' })
  c.kit.add(box(), '#5a3a2e', within(m, { p: [x, y + 2.3, z], s: [2, 0.5, 2] }))
}

export function house(c: Ctx, kind: string, x: number, y: number, z: number, turn: number, s: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0], s })
  shadow(c, x, y, z, 10 * s, 8 * s)
  if (kind === 'manor') {
    c.kit.add(box(), '#f3c648', within(m, { p: [0, 5.2, 0], s: [11, 10.4, 9] }), { top: '#ffe08a', tint: 0.04 })
    c.kit.add(gable(), '#e2702c', within(m, { p: [0, 10.4, 0], s: [13.4, 5.8, 11.2] }), { top: '#f29a52', tint: 0.05 })
    c.kit.add(box(), '#f3c648', within(m, { p: [6.8, 3.6, 1.2], s: [5.4, 7.2, 6.4] }), { top: '#ffe08a' })
    c.kit.add(gable(), '#d95a2e', within(m, { p: [6.8, 7.2, 1.2], s: [6.6, 3.8, 7.6], r: [0, Math.PI / 2, 0] }), { top: '#ef8650' })
    door(c, m, -2.4, 4.5)
    window_(c, m, 2.4, 3, 4.5, 2, 2.2)
    for (const wx of [-2.8, 2.8]) window_(c, m, wx, 7.6, 4.5, 1.9, 2.2)
    c.kit.add(box(), '#8a5a3a', within(m, { p: [0, 5.6, 5.5], s: [6.4, 0.4, 2.2] }))
    for (let i = 0; i < 6; i++) c.kit.add(box(), '#6e4428', within(m, { p: [-3 + i * 1.2, 6.4, 6.5], s: [0.3, 1.4, 0.3] }))
    chimney(c, m, -3.6, 13.6, -1.6)
  } else if (kind === 'thatch') {
    c.kit.add(box(), '#ecd9ae', within(m, { p: [0, 2.6, 0], s: [9, 5.2, 9] }), { top: '#f7ebc9' })
    for (let i = 0; i < 3; i++) c.kit.add(cyl(7.2 - i * 1.7, 6.2 - i * 1.7, 2.1, 4), i % 2 ? '#f0c53f' : '#f7d95a', within(m, { p: [0, 5.9 + i * 1.9, 0], r: [0, Math.PI / 4, 0] }), { top: '#fff0a0', tint: 0.07 })
    c.kit.add(cone(4), '#e2a92f', within(m, { p: [0, 12.6, 0], s: [2.2, 2.8, 2.2], r: [0, Math.PI / 4, 0] }))
    door(c, m, 0, 4.5, 3.4)
    window_(c, m, -3, 3.2, 4.5, 1.6, 1.6)
    window_(c, m, 3, 3.2, 4.5, 1.6, 1.6)
    c.kit.add(blob(1, 0.2, 8), '#58b46a', within(m, { p: [-5.4, 0.9, 3.8], s: [1.7, 1.2, 1.6] }))
    c.kit.add(blob(0, 0.2, 9), '#f06fa0', within(m, { p: [-5.4, 2, 3.8], s: 0.7 }))
  } else if (kind === 'tudor') {
    c.kit.add(box(), '#f7edd9', within(m, { p: [0, 3.5, 0], s: [10.4, 7, 8] }), { top: '#fffaee', tint: 0.03 })
    c.kit.add(gable(), '#c8352f', within(m, { p: [0, 7, 0], s: [12.4, 6.6, 9.6] }), { top: '#e45a48', tint: 0.05 })
    for (const bx of [-5, -2.5, 0, 2.5, 5]) c.kit.add(box(), '#7a4a2a', within(m, { p: [bx, 3.5, 4.05], s: [0.4, 7, 0.3] }))
    for (const by of [0.4, 3.6, 6.8]) c.kit.add(box(), '#7a4a2a', within(m, { p: [0, by, 4.05], s: [10.4, 0.4, 0.3] }))
    door(c, m, 0, 3.9, 3.7)
    window_(c, m, -3.4, 3.8, 4.1, 1.9, 2)
    window_(c, m, 3.4, 3.8, 4.1, 1.9, 2)
    chimney(c, m, 3.6, 10.4, -1.8)
  } else {
    c.kit.add(box(), '#f6f0e2', within(m, { p: [0, 3, 0], s: [8.5, 6, 7] }), { top: '#fffaee' })
    c.kit.add(gable(), '#e0662f', within(m, { p: [0, 6, 0], s: [10.4, 5, 8.4] }), { top: '#f2924f' })
    door(c, m, 1.8, 3.4, 3.5)
    window_(c, m, -2.2, 3.4, 3.7, 1.8, 1.9)
    chimney(c, m, -2.8, 9.6, -1.4)
  }
}

/** Banded lighthouse on a stone footing, lantern room and dome (reference 15). */
export function lighthouse(c: Ctx, x: number, y: number, z: number, s = 1) {
  const m = mat({ p: [x, y, z], s })
  shadow(c, x, y, z, 16 * s, 12 * s)
  c.kit.add(cyl(11, 12.2, 3.2, 9), '#cdbfa8', within(m, { p: [0, 1.6, 0] }), { top: '#e8dcc6', tint: 0.07 })
  const bands = ['#f6f2ea', '#e4572e', '#f6f2ea', '#e4572e', '#f6f2ea']
  bands.forEach((col, i) => c.kit.add(cyl(7.6 - i * 0.8, 8.4 - i * 0.8, 9, 9), col, within(m, { p: [0, 7.7 + i * 9, 0] }), { top: col === '#e4572e' ? '#f58a5e' : '#ffffff', tint: 0.04 }))
  for (const [by, bx] of [[11, 0], [20, 0], [29, 0]]) c.kit.add(box(), '#2f3e57', within(m, { p: [bx, by, 6.6 - by * 0.045], s: [1.2, 2.2, 0.5] }))
  c.kit.add(box(), '#6b4630', within(m, { p: [0, 3, 9.4], s: [2.8, 4.4, 1.2] }))
  const top = 7.7 + 5 * 9 - 4.5
  c.kit.add(cyl(6.4, 6.4, 1.2, 10), '#3a3946', within(m, { p: [0, top + 0.6, 0] }))
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    c.kit.add(box(), '#3a3946', within(m, { p: [Math.cos(a) * 6.1, top + 2, Math.sin(a) * 6.1], s: [0.35, 2.2, 0.35] }))
  }
  c.kit.add(cyl(6.3, 6.3, 0.35, 12), '#3a3946', within(m, { p: [0, top + 3.1, 0] }))
  c.kit.add(cyl(3.4, 3.8, 5, 10), '#fff1a6', within(m, { p: [0, top + 3.4, 0] }), { top: '#ffffff', tint: 0.02 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    c.kit.add(box(), '#3a3946', within(m, { p: [Math.cos(a) * 3.6, top + 3.6, Math.sin(a) * 3.6], s: [0.4, 5, 0.4] }))
  }
  c.kit.add(cyl(4.6, 4.6, 0.7, 10), '#3a3946', within(m, { p: [0, top + 6.2, 0] }))
  c.kit.add(cone(10), '#eef3ff', within(m, { p: [0, top + 8.8, 0], s: [4.8, 5.2, 4.8] }), { top: '#ffffff', tint: 0.05 })
  c.kit.add(ball(8, 6), '#e4572e', within(m, { p: [0, top + 11.8, 0], s: 0.9 }))
}

export function stairs(c: Ctx, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  const n = 14
  const turn = Math.atan2(b.x - a.x, b.z - a.z)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    c.kit.add(box(), i % 2 ? '#cbbba3' : '#d8c9b2', mat({ p: [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t], s: [6.4, 1.4, 3.2], r: [0, turn, 0] }), { top: '#efe4d2', tint: 0.04 })
  }
}

export function pavilion(c: Ctx, x: number, y: number, z: number) {
  const m = mat({ p: [x, y, z] })
  shadow(c, x, y, z, 10)
  c.kit.add(box(), '#a8764a', within(m, { p: [0, 0.6, 0], s: [11, 1.2, 11] }), { top: '#c8935c' })
  for (const [px, pz] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]) c.kit.add(cyl(0.45, 0.45, 6.4, 5), '#7c4e30', within(m, { p: [px, 4.4, pz] }))
  c.kit.add(cone(4), '#4fae6a', within(m, { p: [0, 9.2, 0], s: [8.8, 4.6, 8.8], r: [0, Math.PI / 4, 0] }), { top: '#8fe08a', tint: 0.06 })
  c.kit.add(cone(4), '#3f9c5e', within(m, { p: [0, 11.8, 0], s: [4.8, 3, 4.8], r: [0, Math.PI / 4, 0] }))
  c.kit.add(box(), '#f3f0e6', within(m, { p: [0, 3.4, 5.1], s: [4, 2.2, 0.3] }))
}

export function bridge(c: Ctx, x: number, y: number, z: number, turn: number, len: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0] })
  const n = 16
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1)
    const px = (u - 0.5) * len
    const py = 2.4 * (1 - (2 * u - 1) ** 2) + 0.4
    c.kit.add(box(), i % 2 ? '#b07548' : '#9c6540', within(m, { p: [0, py, px], s: [6.4, 0.55, len / n * 1.05], r: [(2 * u - 1) * -0.35, 0, 0] }), { tint: 0.06 })
    if (i % 3 === 0) for (const sx of [-3.2, 3.2]) c.kit.add(cyl(0.3, 0.3, 2.4, 5), '#6e4428', within(m, { p: [sx, py + 1.2, px] }))
  }
  for (const sx of [-3.2, 3.2]) {
    const pts = Array.from({ length: n }, (_, i) => [sx, 2.4 * (1 - (2 * (i / (n - 1)) - 1) ** 2) + 2.6, (i / (n - 1) - 0.5) * len])
    for (let i = 0; i < n - 1; i++) {
      const A = new Vector3(...(pts[i] as [number, number, number])).applyMatrix4(m)
      const B = new Vector3(...(pts[i + 1] as [number, number, number])).applyMatrix4(m)
      bar(c.kit, [A.x, A.y, A.z], [B.x, B.y, B.z], 0.22, 0.22, '#7a4a2e', 4)
    }
  }
}

export function boat(c: Ctx, kind: string, x: number, y: number, z: number, turn: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0] })
  c.kit.add(box(), '#b9532e', within(m, { p: [0, 0.8, 0], s: [2.6, 1.5, 7.2] }), { top: '#e07a4a' })
  c.kit.add(cone(4), '#b9532e', within(m, { p: [0, 0.8, 4.6], s: [2.6, 2.4, 2.6], r: [Math.PI / 2, Math.PI / 4, 0] }))
  c.kit.add(box(), '#f3e6c4', within(m, { p: [0, 1.7, 0], s: [2.2, 0.3, 6.4] }))
  if (kind === 'sail') {
    bar(c.kit, [x, y + 1.5, z], [x, y + 12, z], 0.25, 0.18, '#7a4a2e', 4)
    c.kit.add(tri(), '#ffffff', within(m, { p: [0.1, 2.4, -0.2], s: [5.4, 9, 1], r: [0, Math.PI / 2, 0] }), { top: '#ffeccf', tint: 0.02 })
    c.kit.add(tri(), '#f58a4a', within(m, { p: [0.1, 2.4, 3.2], s: [3.2, 7, 1], r: [0, Math.PI / 2, 0] }))
  } else {
    c.kit.add(box(), '#8a5a3a', within(m, { p: [0, 1.9, 0.6], s: [2.4, 0.3, 0.8] }))
  }
}

export function dock(c: Ctx, x: number, y: number, z: number, turn: number) {
  const m = mat({ p: [x, y, z], r: [0, turn, 0] })
  for (let i = 0; i < 9; i++) c.kit.add(box(), i % 2 ? '#a8764a' : '#b8855a', within(m, { p: [0, 0.2, i * 1.5 - 4], s: [4.4, 0.4, 1.3] }), { tint: 0.06 })
  for (let i = 0; i < 5; i++) for (const sx of [-2.1, 2.1]) c.kit.add(cyl(0.4, 0.4, 3, 5), '#6e4428', within(m, { p: [sx, -0.8, i * 3 - 4] }))
}

export function balloon(c: Ctx, x: number, y: number, z: number, s: number) {
  const bands = ['#ef4e3c', '#fff4de', '#f5b73a', '#fff4de']
  c.kit.add(ball(16, 10), '#ef4e3c', mat({ p: [x, y + 9 * s, z], s: [7.5 * s, 9 * s, 7.5 * s] }), { paint: (px, _py, pz) => bands[Math.floor(((Math.atan2(pz - z, px - x) + Math.PI) / TAU) * 8) % 4], tint: 0.03 })
  c.kit.add(box(), '#8a5a3a', mat({ p: [x, y, z], s: [2.4 * s, 1.6 * s, 2.4 * s] }))
  for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) bar(c.kit, [x + ax * 1.1 * s, y + 0.8 * s, z + az * 1.1 * s], [x + ax * 3 * s, y + 5 * s, z + az * 3 * s], 0.08 * s, 0.08 * s, '#5a3a2a', 3)
}

/** A small floating islet with its own palm and hut (references 4 and 12). */
export function islet(c: Ctx, x: number, y: number, z: number, s: number, i: number) {
  const m = mat({ p: [x, y, z], s })
  c.kit.add(cyl(13, 14, 2.4, 9), '#f2e0aa', within(m, { p: [0, 0, 0] }), { top: '#fff1c6', tint: 0.06 })
  c.kit.add(cyl(11.4, 12.4, 1.2, 9), '#74cf68', within(m, { p: [0, 1.5, 0] }), { top: '#b6e87a', tint: 0.07 })
  const strata = ['#c9906a', '#a8684f', '#7e4b3d']
  strata.forEach((col, k) => c.kit.add(cyl(13 - k * 4 - 3.5, 14 - k * 4, 4.2, 8), col, within(m, { p: [0, -3.4 - k * 4, 0], r: [0, k, 0] }), { tint: 0.1 }))
  c.kit.add(cone(7), '#6f4038', within(m, { p: [0, -17, 0], s: [4, 8, 4], r: [Math.PI, 0, 0] }))
  const sub: Ctx = { kit: c.kit, shade: c.shade }
  const at = (px: number, pz: number) => new Vector3(px, 2.2, pz).applyMatrix4(m)
  const a = at(-3, 1)
  palm(sub, a.x, a.y, a.z, 0.8 * s, i)
  if (i % 2) {
    const h = at(4, -2)
    house(sub, 'thatch', h.x, h.y, h.z, 0.6 + i, 0.55 * s)
  } else {
    const t = at(4, 0)
    round(sub, t.x, t.y, t.z, 0.7 * s, 1, i)
  }
}
