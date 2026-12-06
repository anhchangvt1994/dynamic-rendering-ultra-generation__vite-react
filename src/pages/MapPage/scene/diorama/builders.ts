import { IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three'
import { HOUSE_TONES } from './artBible.mjs'
import { roofTiles } from './roofTiles.mjs'
import { paperArch, paperCanopy, paperPleatedCone, paperPleatedRim, paperScallopDisc } from './paper.mjs'
import { Kit, ball, blob, box, cone, cyl, disc, frond, gable, mat, tri, within } from './kit'

const canopy = paperCanopy()
const archDoor = paperArch(1, 2.15, 1)
// ported from dao-giay: origami spruce tiers, icosahedron puffs and scalloped die-cut rosettes
const PINE = ['#3d7a58', '#4b8d63', '#2f6549'], PINE_LIGHT = ['#599a70', '#67aa79', '#458360']
const OAK = ['#7eb842', '#96ca52', '#649c38'], BLOSSOM = ['#f7a5be', '#fcc3d4', '#f08ba9']
const CREAM = '#faf2e2', OAK_RIM = '#e6efd3', BLOSSOM_RIM = '#fff3ec'
const tiers = [[0.66, 0.98, 7, 0.9], [0.52, 0.86, 7, 1.44], [0.37, 0.72, 6, 1.92]].map(([r, h, n, y]) => ({ cone: paperPleatedCone(r, h, n), rim: paperPleatedRim(r, h, n, 0.05), y }))
const puff = new IcosahedronGeometry(0.53, 1), rosette = paperScallopDisc(0.5, 7, 0.14), rosetteRim = paperScallopDisc(0.555, 7, 0.085)
const PUFFS = [[0, 1.28, 0, 1.06, 0.94, 1.04], [0.42, 1.1, 0.22, 0.82, 0.76, 0.8], [-0.4, 1.12, 0.18, 0.8, 0.74, 0.78], [0.14, 1.08, -0.4, 0.82, 0.76, 0.8], [-0.24, 1.14, -0.32, 0.78, 0.72, 0.76], [0.15, 1.58, 0.08, 0.74, 0.68, 0.72], [-0.16, 1.54, -0.12, 0.68, 0.62, 0.68]]
const CARDS = [[0, 1.32, 0.34, -0.34, 0, 0.06, 0.92], [0.34, 1.24, -0.1, -0.32, 1.22, -0.06, 0.84], [-0.34, 1.25, -0.12, -0.32, -1.22, 0.08, 0.84], [0, 1.3, -0.34, -0.34, Math.PI, -0.05, 0.88], [0.02, 1.66, 0.02, Math.PI * 0.48, 0.35, 0, 0.84]]
/** One broadleaf tree: trunk, seven puffs, five scalloped card rosettes with cream rims. */
function broadleaf(c: Ctx, x: number, y: number, z: number, K: number, turn: number, i: number, pal: string[], rim: string) {
  shadow(c, x, y, z, 1.2 * K)
  c.kit.add(cyl(0.085, 0.145, 0.76, 6), '#7d5539', mat({ p: [x, y + 0.44 * K, z], s: [1.08 * K, 1.24 * K, 1.08 * K] }))
  const col = (k: number) => pal[(i + k) % pal.length]
  const mobile = typeof window !== 'undefined' && window.innerWidth < 700
  PUFFS.filter((_, i) => !mobile || i < 3).forEach(([px, py, pz, sx, sy, sz], k) => c.kit.add(puff, [col(0), col(1), col(2)][k % 3], mat({ p: [x + px * K, y + py * K, z + pz * K], s: [sx * K, sy * K, sz * K], r: [k * 0.9, turn + k * 1.3, k * 0.5] }), { tint: 0.03 }))
  CARDS.filter((_, i) => !mobile || i < 2).forEach(([cx, cy, cz, rx, ry, rz, sc], k) => {
    const m = (o: number) => mat({ p: [x + (cx + o * Math.sin(ry) * 0.036) * K, y + (cy + o * 0.02) * K, z + (cz + o * Math.cos(ry) * 0.036) * K], s: [sc * K, sc * K, K], r: [rx, ry + turn, rz] })
    c.kit.add(rosetteRim, rim, m(0), { tint: 0.01 })
    c.kit.add(rosette, col(k % 2 ? 1 : 0), m(1), { tint: 0.03 })
  })
}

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

const RUST = ['#fb8d9e', '#f6ba63', '#d998d9', '#68ccba']
const GREEN = ['#77a85a', '#a3c778', '#689b64', '#569578']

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
  for (let i = 0; i < 4; i++) bar(c.kit, pts[i], pts[i + 1], (1.05 - i * 0.1) * s, (0.95 - i * 0.1) * s, i % 2 ? '#e0866a' : '#c06a4e')
  const top = pts[4]
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + turn
    c.kit.add(frond(9.4 * s, 1.15), i % 2 ? '#2fc24a' : '#49d65a', mat({ p: [top[0], top[1] + 0.3, top[2]], r: [-0.34 + (i % 2) * 0.4, a, 0] }), { top: '#a6f070', tint: 0.04 })
  }
  c.kit.add(blob(0, 0.1, 3), '#6b4a2e', mat({ p: [top[0], top[1] - 0.4, top[2]], s: 1.1 * s }))
}

export function acacia(c: Ctx, x: number, y: number, z: number, s: number, turn: number, i: number) {
  broadleaf(c, x, y, z, 6.4 * s, turn, i, BLOSSOM, BLOSSOM_RIM)
}

export function pine(c: Ctx, x: number, y: number, z: number, s: number, i: number) {
  const K = 7.4 * s
  shadow(c, x, y, z, 0.7 * K)
  c.kit.add(cyl(0.085, 0.145, 0.76, 6), '#7d5539', mat({ p: [x, y + 0.34 * K, z], s: K }))
  tiers.forEach((t, k) => {
    const at = mat({ p: [x, y + t.y * K, z], s: K, r: [0, k * 0.45, 0] })
    c.kit.add(t.rim, CREAM, at, { tint: 0.01 })
    c.kit.add(t.cone, (k % 2 ? PINE_LIGHT : PINE)[i % 3], at, { tint: 0.03 })
  })
}

export function round(c: Ctx, x: number, y: number, z: number, s: number, turn: number, i: number) {
  broadleaf(c, x, y, z, 6.4 * s, turn, i, OAK, OAK_RIM)
}

export function bush(c: Ctx, x: number, y: number, z: number, s: number, i: number) {
  shadow(c, x, y, z, 3 * s)
  const col = GREEN[(i + 1) % GREEN.length]
  c.kit.add(canopy, col, mat({ p: [x, y + 1.4 * s, z], s: [2.6 * s, 1.9 * s, 2.4 * s] }), { tint: 0.025 })
  c.kit.add(canopy, col, mat({ p: [x + 1.8 * s, y + s, z + 0.6 * s], s: [1.8 * s, 1.4 * s, 1.7 * s], r: [0, 0.7, 0.1] }), { tint: 0.025 })
}

export function boulder(c: Ctx, x: number, y: number, z: number, s: number, turn: number, i: number) {
  shadow(c, x, y, z, 3.4 * s)
  c.kit.add(blob(0, 0.3, i), i % 2 ? '#e08a5a' : '#cf7648', mat({ p: [x, y + 1 * s, z], s: [3.6 * s, 2.5 * s, 3.1 * s], r: [0.2, turn, 0.1] }), { top: '#f5b88a', tint: 0.05 })
}

export function spire(c: Ctx, x: number, y: number, z: number, s: number, turn: number) {
  shadow(c, x, y, z, 9 * s)
  const col = ['#e5a06a', '#d78a5a', '#eab27c']
  c.kit.add(cone(5), col[0], mat({ p: [x, y + 15 * s, z], s: [6.5 * s, 30 * s, 5.5 * s], r: [0.04, turn, 0.05] }), { top: '#f6d2a6', tint: 0.1 })
  c.kit.add(cone(5), col[1], mat({ p: [x + 5.5 * s, y + 10 * s, z + 1.5 * s], s: [4.6 * s, 20 * s, 4.2 * s], r: [0, turn + 1, -0.07] }), { top: '#f0c08e', tint: 0.1 })
  c.kit.add(blob(0, 0.3, 4), '#b88060', mat({ p: [x - 4 * s, y + 1.4 * s, z - 2 * s], s: [4 * s, 2.6 * s, 3.4 * s] }), { top: '#e4c8a6' })
}

const WIN = '#6286a6' // dao-giay leadlight glass
const FRAME = '#634231' // dao-giay oak window frame
const PLASTER = '#ebd6b4'
const STONE = ['#75675a', '#9c8c77', '#827463']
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

/** Framed door with a stone step and a small lamp (refs 45-47): the door always faces the path. */
function framedDoor(c: Ctx, m: Matrix4, x: number, z: number, trim: string, h = 4) {
  c.kit.add(box(), trim, within(m, { p: [x, h / 2 + 0.2, z + 0.05], s: [3.4, h + 0.5, 0.45] }), { tint: 0.02 })
  c.kit.add(archDoor, '#79503a', within(m, { p: [x, 0.1, z + 0.28], s: [2.4, h / 2.15, 0.4] }), { top: '#9a6a48', tint: 0.03 })
  c.kit.add(ball(5, 4), '#ffd56a', within(m, { p: [x + 0.8, h / 2, z + 0.6], s: 0.22 }))
  for (let i = 0; i < 2; i++) c.kit.add(box(), '#efe6d6', within(m, { p: [x, 0.25 + i * 0.35, z + 1.2 + (1 - i) * 0.9], s: [3.6 - i * 0.6, 0.5, 1.6 - i * 0.2] }), { top: '#ffffff', tint: 0.02 })
}
function roundWindow(c: Ctx, m: Matrix4, x: number, y: number, z: number, trim: string) {
  c.kit.add(cyl(1.35, 1.35, 0.4, 10), trim, within(m, { p: [x, y, z], r: [Math.PI / 2, 0, 0] }))
  c.kit.add(cyl(1, 1, 0.45, 10), '#ffe9a8', within(m, { p: [x, y, z + 0.05], r: [Math.PI / 2, 0, 0] }), { top: '#fff7d0' })
  c.kit.add(box(), trim, within(m, { p: [x, y, z + 0.3], s: [0.2, 2, 0.15] }))
  c.kit.add(box(), trim, within(m, { p: [x, y, z + 0.3], s: [2, 0.2, 0.15] }))
}
function capChimney(c: Ctx, m: Matrix4, x: number, y: number, z: number, wall: string, cap: string) {
  c.kit.add(box(), wall, within(m, { p: [x, y, z], s: [1.9, 4.4, 1.9] }), { top: '#ffffff' })
  c.kit.add(box(), cap, within(m, { p: [x, y + 2.4, z], s: [2.6, 0.7, 2.6] }))
}
/** Plank deck with rails, as under the fisher's cabin in ref 45. */
function deck(c: Ctx, m: Matrix4, x: number, z: number, w: number, d: number) {
  for (let i = 0; i < d; i++) c.kit.add(box(), i % 2 ? '#a5603a' : '#b4693c', within(m, { p: [x, 0.35, z + i * 1.4], s: [w, 0.6, 1.3] }), { top: '#c9824f', tint: 0.04 })
}
/** Striped awning, red and butter yellow (ref 45's shop). */
function awning(c: Ctx, m: Matrix4, x: number, y: number, z: number, w: number) {
  const n = 6
  for (let i = 0; i < n; i++) c.kit.add(box(), i % 2 ? '#ffd23f' : '#ff5a4a', within(m, { p: [x - w / 2 + (i + 0.5) * (w / n), y, z], s: [w / n + 0.02, 0.3, 2.6], r: [0.45, 0, 0] }), { top: i % 2 ? '#fff0a0' : '#ff9a88' })
}

/** Course of fieldstone around a house base, as in dao-giay's cottage. */
function plinth(c: Ctx, m: Matrix4, w: number, d: number) {
  const n = Math.round(w / 1.3)
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) c.kit.add(box(), STONE[(i + (side > 0 ? 1 : 0)) % 3], within(m, { p: [(i - (n - 1) / 2) * (w / n), 0.5, side * (d / 2 + 0.05)], s: [w / n - 0.12, 1, 0.6] }), { tint: 0.05 })
}

function tiledRoof(c: Ctx, parent: Matrix4, width: number, height: number, depth: number, colour: string) {
  c.kit.add(gable(), colour, within(parent, { s: [width, height, depth] }), { tint: 0.015 })
  const clay = ['#b65b40', '#c46b4a', '#cf7854', '#b9674a', '#d38a62']
  const tiles = roofTiles(width, depth, height)
  const mobile = typeof window !== 'undefined' && window.innerWidth < 700
  for (const t of tiles.filter((_, i) => !mobile || i % 4 === 0)) c.kit.add(box(), clay[t.tint], within(parent, { p: [t.x, t.y, t.z], s: t.size as [number, number, number], r: [0, 0, t.angle] }), { tint: 0.015 })
  for (let z = -depth / 2 + 0.4; z < depth / 2; z += 0.85) c.kit.add(box(), '#aa583e', within(parent, { p: [0, height + 0.22, z], s: [0.65, 0.38, 0.9] }), { tint: 0.02 })
}

export function house(c: Ctx, kind: string, x: number, y: number, z: number, turn: number, s: number, paletteIndex = 0) {
  const tones = HOUSE_TONES[paletteIndex % HOUSE_TONES.length]
  const m = mat({ p: [x, y, z], r: [0, turn, 0], s })
  shadow(c, x, y, z, 10 * s, 8 * s)
  const TRIM = '#573a2c' // dao-giay dark oak
  if (kind === 'manor') {
    // two-storey cream house, coloured tiled roof, round attic window, framed door (ref 46)
    c.kit.add(box(), PLASTER, within(m, { p: [0, 5.2, 0], s: [11, 10.4, 9] }), { top: '#f4e6ca', tint: 0.02 })
    plinth(c, m, 11, 9)
    for (const bx of [-5.5, 5.5]) c.kit.add(box(), TRIM, within(m, { p: [bx, 5.2, 4.3], s: [0.55, 10.4, 0.5] }))
    c.kit.add(box(), TRIM, within(m, { p: [0, 5.4, 4.45], s: [11, 0.5, 0.4] }))
    tiledRoof(c, within(m, { p: [0, 10.4, 0] }), 13.6, 6.2, 11.4, tones.roof)
    c.kit.add(box(), TRIM, within(m, { p: [0, 10.2, 5.6], s: [13.8, 0.5, 0.5] }))
    c.kit.add(box(), tones.trim, within(m, { p: [6.8, 3.6, 1.2], s: [5.4, 7.2, 6.4] }), { top: tones.wall })
    c.kit.add(gable(), tones.roof, within(m, { p: [6.8, 7.2, 1.2], s: [6.8, 3.8, 7.8], r: [0, Math.PI / 2, 0] }), { top: tones.top })
    framedDoor(c, m, -2.4, 4.5, '#fff4e0')
    window_(c, m, 2.6, 3.4, 4.5, 2, 2.4)
    window_(c, m, -2.6, 7.6, 4.5, 1.9, 2.2)
    roundWindow(c, m, 2.6, 7.8, 4.6, '#fff4e0')
    capChimney(c, m, -3.8, 13.6, -1.6, '#e9dcc4', tones.roof)
  } else if (kind === 'thatch') {
    // the shop: flat cream roof with a cap chimney, striped awning, mint band and a deck with stools (ref 45)
    c.kit.add(box(), tones.wall, within(m, { p: [0, 3.2, 0], s: [9.6, 6.4, 8] }), { top: '#fffaf0', tint: 0.02 })
    c.kit.add(box(), '#6fd8b4', within(m, { p: [0, 3.4, 4.05], s: [9.6, 2.6, 0.2] }))
    c.kit.add(box(), '#fff1d6', within(m, { p: [0, 6.6, 0], s: [10.6, 0.9, 9] }), { top: '#ffffff' })
    c.kit.add(box(), tones.thatch, within(m, { p: [0, 7.1, 0], s: [8.8, 0.3, 7.2] }))
    c.kit.add(box(), '#e9dcc4', within(m, { p: [-2.4, 8.2, -1.6], s: [2.2, 2.2, 2.2] }), { top: '#ffffff' })
    awning(c, m, 0, 5.2, 5.2, 9.6)
    framedDoor(c, m, -2.4, 4.2, '#fff4e0', 3.6)
    window_(c, m, 2.6, 3.6, 4.1, 2.2, 1.8)
    deck(c, m, 0, 8, 9.6, 3)
    for (const sx of [-3, 3]) c.kit.add(cyl(0.7, 0.7, 1.3, 7), '#3fb6e8', within(m, { p: [sx, 1.3, 11.4] }), { top: '#8ee0ff' })
    c.kit.add(cyl(1.5, 1.5, 0.3, 9), '#ff9ab8', within(m, { p: [0, 1.9, 11.6] }), { top: '#ffd0de' })
  } else if (kind === 'tudor') {
    // cream half-timber cottage, vivid tiled roof, framed door (ref 46)
    c.kit.add(box(), PLASTER, within(m, { p: [0, 3.5, 0], s: [10.4, 7, 8] }), { top: '#f4e6ca', tint: 0.02 })
    plinth(c, m, 10.4, 8)
    for (const bx of [-5, -2.5, 0, 2.5, 5]) c.kit.add(box(), TRIM, within(m, { p: [bx, 3.5, 4.05], s: [0.4, 7, 0.3] }))
    for (const by of [0.4, 3.6, 6.8]) c.kit.add(box(), TRIM, within(m, { p: [0, by, 4.05], s: [10.4, 0.4, 0.3] }))
    for (const sx of [-1, 1]) {
      // dao-giay oak braces: diagonal from the post foot up to the rail
      const q = (px: number, py: number) => new Vector3(px, py, 4.1).applyMatrix4(m).toArray()
      bar(c.kit, q(sx * 5, 0.6), q(sx * 2.6, 3.4), 0.2 * s, 0.2 * s, TRIM)
      bar(c.kit, q(sx * 5, 3.8), q(sx * 2.6, 6.6), 0.2 * s, 0.2 * s, TRIM)
    }
    tiledRoof(c, within(m, { p: [0, 7, 0] }), 12.6, 6.8, 9.8, tones.roof)
    c.kit.add(box(), TRIM, within(m, { p: [0, 7, 5.1], s: [12.6, 0.5, 0.5] }))
    framedDoor(c, m, 2.2, 3.9, '#fff4e0')
    window_(c, m, -2.8, 3.8, 4.1, 2.2, 2.2)
    capChimney(c, m, -3.8, 10.2, -1.8, '#e9dcc4', tones.roof)
  } else {
    // fisher's cabin: cream walls, steep blue-tile roof with a deck and a hanging fish (ref 45's right-hand house)
    c.kit.add(box(), tones.wall, within(m, { p: [0, 3, 0], s: [8.5, 6, 7] }), { top: '#fffaf0' })
    c.kit.add(gable(), '#2a6be0', within(m, { p: [0, 6, 0], s: [10.6, 5.4, 8.6] }), { top: '#6aa0ff' })
    for (let i = 0; i < 3; i++) c.kit.add(box(), '#5f94ff', within(m, { p: [0, 7 + i * 1.4, 4.4 - i * 1.2], s: [10 - i * 3, 0.24, 0.5], r: [0.62, 0, 0] }))
    c.kit.add(box(), '#f0a030', within(m, { p: [0, 5.9, 4.4], s: [10.8, 0.45, 0.5] }))
    framedDoor(c, m, 1.8, 3.6, '#fff4e0', 3.5)
    window_(c, m, -2.2, 3.4, 3.7, 1.8, 1.9)
    deck(c, m, 0, 6.5, 6.5, 2)
    capChimney(c, m, -2.8, 9.6, -1.4, '#e9dcc4', '#2a6be0')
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
