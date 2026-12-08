import { BoxGeometry, CircleGeometry, SphereGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, Matrix4, Quaternion, Vector3 } from 'three'

/** Pose: position, scale (number or per-axis) and rotation (x, y, z). */
export type Pose = { p?: [number, number, number]; s?: number | [number, number, number]; r?: [number, number, number] }
const M = new Matrix4()
const Q = new Quaternion()
const E = new Euler()
export function mat({ p = [0, 0, 0], s = 1, r = [0, 0, 0] }: Pose) {
  const sc = typeof s === 'number' ? ([s, s, s] as const) : s
  Q.setFromEuler(E.set(r[0], r[1], r[2], 'YXZ'))
  return M.clone().compose(new Vector3(p[0], p[1], p[2]), Q.clone(), new Vector3(sc[0], sc[1], sc[2]))
}
/** Compose a child pose inside a parent pose. */
export const within = (parent: Matrix4, child: Pose) => parent.clone().multiply(mat(child))

const hash = (n: number) => {
  let h = Math.imul(n ^ 0x9e3779b9, 2246822519)
  h = Math.imul(h ^ (h >>> 15), 3266489917)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/**
 * Collects many small shapes into one flat-shaded, vertex-coloured mesh: every face gets its own slight tint
 * (the faceted look of the references) and an optional top colour fades up the shape (a cheap ambient occlusion).
 */
const unindexed = new WeakMap<BufferGeometry, BufferGeometry>()
export class Kit {
  private pos: number[] = []
  private col: number[] = []
  private face = 0
  add(geo: BufferGeometry, colour: string | Color, m: Matrix4, o: { top?: string | Color; tint?: number; paint?: (x: number, y: number, z: number) => string } = {}) {
    let source = geo
    if (geo.index) {
      source = unindexed.get(geo)!
      if (!source) { source = geo.toNonIndexed(); unindexed.set(geo, source) }
    }
    // Transform positions only: cloning/transformation of normals and UVs is
    // wasted because the final batched mesh recomputes its flat normals.
    const input = source.attributes.position
    const positions = new Float32Array(input.count * 3)
    const e = m.elements
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < input.count; i++) {
      const x = input.getX(i), y = input.getY(i), z = input.getZ(i)
      const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15])
      const offset = i * 3
      positions[offset] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w
      positions[offset + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w
      positions[offset + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w
      // Match the rounded Float32 positions used by the colour gradient.
      lo = Math.min(lo, positions[offset + 1])
      hi = Math.max(hi, positions[offset + 1])
    }
    const p = new BufferAttribute(positions, 3)
    const a = new Color(colour)
    const b = o.top ? new Color(o.top) : null
    const tint = o.tint ?? 0.05
    const c = new Color(), vertexColour = new Color()
    for (let f = 0; f < p.count / 3; f++) {
      const k = (hash(this.face++) - 0.5) * tint
      const base = o.paint ? new Color(o.paint((p.getX(f * 3) + p.getX(f * 3 + 1) + p.getX(f * 3 + 2)) / 3, (p.getY(f * 3) + p.getY(f * 3 + 1) + p.getY(f * 3 + 2)) / 3, (p.getZ(f * 3) + p.getZ(f * 3 + 1) + p.getZ(f * 3 + 2)) / 3)) : a
      const flatColour = !b && !source.attributes.color
      if (flatColour) c.copy(base).offsetHSL(0, k * 0.5, k)
      for (let v = 0; v < 3; v++) {
        const i = f * 3 + v
        this.pos.push(p.getX(i), p.getY(i), p.getZ(i))
        const u = b ? (p.getY(i) - lo) / Math.max(1e-3, hi - lo) : 0
        if (!flatColour) {
          c.copy(base)
          if (source.attributes.color) c.multiply(vertexColour.fromBufferAttribute(source.attributes.color as BufferAttribute, i))
          if (b) c.lerp(b, u)
          c.offsetHSL(0, k * 0.5, k)
        }
        this.col.push(c.r, c.g, c.b)
      }
    }
  }
  geometry() {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    g.computeVertexNormals()
    return g
  }
  get empty() {
    return this.pos.length === 0
  }
}

const cache = new Map<string, BufferGeometry>()
const memo = (key: string, make: () => BufferGeometry) => {
  let g = cache.get(key)
  if (!g) cache.set(key, (g = make()))
  return g
}
export const box = () => memo('box', () => new BoxGeometry(1, 1, 1))
export const cyl = (r0: number, r1: number, h: number, seg = 6) => memo(`cyl${r0}:${r1}:${h}:${seg}`, () => new CylinderGeometry(r1, r0, h, seg, 1))
export const cone = (seg = 6) => memo(`cone${seg}`, () => new ConeGeometry(1, 1, seg, 1))
/** A lumpy low-poly ball: leaves, bushes, boulders. */
export const blob = (detail = 1, bump = 0.18, seed = 1) =>
  memo(`blob${detail}:${bump}:${seed}`, () => {
    const g = new IcosahedronGeometry(1, detail)
    const p = g.attributes.position
    const v = new Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const k = 1 + (hash(Math.round((v.x * 7.1 + v.y * 13.7 + v.z * 3.3) * 1000) + seed) - 0.5) * bump * 2
      p.setXYZ(i, v.x * k, v.y * k, v.z * k)
    }
    return g
  })
/** A gable roof: width (x), depth (z), height, resting on y = 0. */
export const gable = () =>
  memo('gable', () => {
    const g = new BufferGeometry()
    const a = [-0.5, 0, -0.5], b = [0.5, 0, -0.5], c = [0.5, 0, 0.5], d = [-0.5, 0, 0.5], t1 = [0, 1, -0.5], t2 = [0, 1, 0.5]
    const tris = [a, t1, b, d, c, t2, a, d, t2, a, t2, t1, b, t1, t2, b, t2, c, a, b, c, a, c, d]
    g.setAttribute('position', new BufferAttribute(new Float32Array(tris.flat()), 3))
    g.computeVertexNormals()
    return g
  })
/** A palm frond: a folded, drooping leaf of triangles. */
export const frond = (len = 1, droop = 0.55) =>
  memo(`frond${len}:${droop}`, () => {
    const g = new BufferGeometry()
    const rows: number[][][] = []
    for (let i = 0; i <= 4; i++) {
      const t = i / 4
      const w = Math.sin(Math.PI * (0.12 + 0.88 * t)) * 0.34 * len
      const y = t * 0.45 * len - droop * t * t * len
      rows.push([[-w, y - 0.07 * len * Math.min(1, t + 0.2), t * len], [0, y + 0.06 * len, t * len], [w, y - 0.07 * len * Math.min(1, t + 0.2), t * len]])
    }
    const tris: number[][] = []
    for (let i = 0; i < 4; i++) {
      const A = rows[i], B = rows[i + 1]
      tris.push(A[0], A[1], B[0], A[1], B[1], B[0], A[1], A[2], B[1], A[2], B[2], B[1])
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(tris.flat()), 3))
    g.computeVertexNormals()
    return g
  })

export const disc = () => memo('disc', () => new CircleGeometry(1, 14))
export const ball = (w = 12, h = 8) => memo(`ball${w}:${h}`, () => new SphereGeometry(1, w, h))
export const tri = () =>
  memo('tri', () => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0]), 3))
    g.computeVertexNormals()
    return g
  })
