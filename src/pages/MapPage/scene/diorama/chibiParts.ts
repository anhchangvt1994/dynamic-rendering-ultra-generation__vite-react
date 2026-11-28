import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, LatheGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mat } from './kit'

export type Bucket = { clay: BufferGeometry[]; gloss: BufferGeometry[]; metal: BufferGeometry[] }
export type MatKind = keyof Bucket

export const lighter = (h: string | Color, a = 0.12) => new Color(h).offsetHSL(0, 0.03, a)
export const darker = (h: string | Color, a = 0.16) => new Color(h).offsetHSL(0, 0.04, -a)

const SEG_CAPSULE = new CapsuleGeometry(1, 1, 8, 16)
const UP_V = new Vector3(0, 1, 0)

/** Adds `geo` to one of the 3 material buckets, preserving smooth normals and painting vertex colours. */
export function addPart(
  buckets: Bucket,
  kind: MatKind,
  geo: BufferGeometry,
  colour: string | Color,
  pose: Parameters<typeof mat>[0],
  opts: { top?: string | Color; paintFn?: (x: number, y: number, z: number, base: Color) => Color } = {}
) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  if (g.attributes.uv) g.deleteAttribute('uv')
  if (!g.attributes.normal) g.computeVertexNormals()
  g.applyMatrix4(mat(pose) as Matrix4)

  const pos = g.attributes.position as BufferAttribute
  let lo = Infinity, hi = -Infinity
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y < lo) lo = y
    if (y > hi) hi = y
  }
  const base = new Color(colour)
  const topCol = opts.top ? new Color(opts.top) : base
  const col = new Float32Array(pos.count * 3)
  const tmp = new Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    if (opts.paintFn) {
      tmp.copy(opts.paintFn(x, y, z, base))
    } else {
      const u = Math.min(1, Math.max(0, (y - lo) / Math.max(1e-3, hi - lo)))
      tmp.copy(base).lerp(topCol, u)
    }
    col[i * 3] = tmp.r
    col[i * 3 + 1] = tmp.g
    col[i * 3 + 2] = tmp.b
  }
  g.setAttribute('color', new BufferAttribute(col, 3))
  buckets[kind].push(g)
}

/** Sculpted smooth closed/tapered tube along 3D points (flowing hair strands, limbs with elbows/knees, frog limbs, horns). */
export function taperedTube(pts: [number, number, number][], radii: number[], radialSeg = 12, tubularSeg = 18): BufferGeometry {
  const curve = new CatmullRomCurve3(pts.map((p) => new Vector3(...p)))
  const frames = curve.computeFrenetFrames(tubularSeg, false)
  const pos: number[] = []
  const norm: number[] = []
  const idx: number[] = []

  const getRadius = (t: number) => {
    const f = t * (radii.length - 1)
    const i = Math.min(radii.length - 2, Math.floor(f))
    return radii[i] + (radii[i + 1] - radii[i]) * (f - i)
  }

  for (let i = 0; i <= tubularSeg; i++) {
    const t = i / tubularSeg
    const p = curve.getPointAt(t)
    const N = frames.normals[i]
    const B = frames.binormals[i]
    const r = Math.max(0.015, getRadius(t))
    for (let j = 0; j <= radialSeg; j++) {
      const th = (j / radialSeg) * Math.PI * 2
      const cs = Math.cos(th), sn = Math.sin(th)
      const nx = cs * N.x + sn * B.x
      const ny = cs * N.y + sn * B.y
      const nz = cs * N.z + sn * B.z
      pos.push(p.x + r * nx, p.y + r * ny, p.z + r * nz)
      norm.push(nx, ny, nz)
    }
  }
  for (let i = 0; i < tubularSeg; i++) {
    for (let j = 0; j < radialSeg; j++) {
      const a = i * (radialSeg + 1) + j
      const b = (i + 1) * (radialSeg + 1) + j
      const c = (i + 1) * (radialSeg + 1) + (j + 1)
      const d = i * (radialSeg + 1) + (j + 1)
      idx.push(a, b, d, b, c, d)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(norm), 3))
  g.setIndex(idx)
  return g
}

/** Smooth swept hair lock: wide flat almond cross-section tapering to a soft point (Pixar style). */
export function hairLock(pts: [number, number, number][], widths: number[], thick = 0.55): BufferGeometry {
  const curve = new CatmullRomCurve3(pts.map((p) => new Vector3(...p)))
  const seg = 14
  const rad = 10
  const pos: number[] = []
  const idx: number[] = []
  const up = new Vector3(0, 1, 0)

  const getW = (t: number) => {
    const f = t * (widths.length - 1)
    const i = Math.min(widths.length - 2, Math.floor(f))
    return widths[i] + (widths[i + 1] - widths[i]) * (f - i)
  }

  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    const p = curve.getPointAt(t)
    const tang = curve.getTangentAt(t).normalize()
    const side = new Vector3().crossVectors(up, tang)
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
    side.normalize()
    const out = new Vector3().crossVectors(tang, side).normalize()
    const w = Math.max(0.02, getW(t))
    const h = Math.max(0.02, w * thick)
    for (let j = 0; j <= rad; j++) {
      const th = (j / rad) * Math.PI * 2
      const cs = Math.cos(th), sn = Math.sin(th)
      pos.push(p.x + side.x * cs * w + out.x * sn * h, p.y + side.y * cs * w + out.y * sn * h, p.z + side.z * cs * w + out.z * sn * h)
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j
      const b = (i + 1) * (rad + 1) + j
      const c = (i + 1) * (rad + 1) + (j + 1)
      const d = i * (rad + 1) + (j + 1)
      idx.push(a, b, d, b, c, d)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Chubby toddler/Pixar head built via LatheGeometry (wider soft cheeks, tucked chin, smooth top). */
export const CHIBI_HEAD = (() => {
  const pts: Vector2[] = []
  const N = 22
  for (let i = 0; i <= N; i++) {
    const t = i / N // 0 bottom, 1 top
    const a = t * Math.PI - Math.PI / 2
    const y = Math.sin(a) * 2.95
    // chubbier below equator (t ~ 0.36) for cute cheeks
    const cheek = 1 + 0.085 * Math.exp(-(((t - 0.36) / 0.18) ** 2))
    const r = Math.max(0, Math.cos(a) * 3.15 * cheek)
    pts.push(new Vector2(r, y))
  }
  const g = new LatheGeometry(pts, 32)
  g.scale(1.03, 0.96, 0.96)
  g.computeVertexNormals()
  return g
})()

/** Hoodie/jacket torso via LatheGeometry (soft pear silhouette, tucked waist). */
export const CHIBI_TORSO = (() => {
  const pts: Vector2[] = [
    new Vector2(0, -1.6),
    new Vector2(1.85, -1.58),
    new Vector2(2.38, -1.1),
    new Vector2(2.42, -0.35),
    new Vector2(2.15, 0.65),
    new Vector2(1.55, 1.35),
    new Vector2(0.85, 1.58),
    new Vector2(0, 1.62),
  ]
  const g = new LatheGeometry(pts, 24)
  g.scale(1.06, 1.0, 0.84)
  g.computeVertexNormals()
  return g
})()

export const RBOX = new RoundedBoxGeometry(1, 1, 1, 4, 0.22)
export const SPH = new SphereGeometry(1, 24, 18)
export const TOR = new TorusGeometry(1, 0.17, 10, 22, Math.PI)
export const TOR_FULL = new TorusGeometry(1, 0.16, 10, 24)

/** Connect 3D joint points with smooth capsules + spherical joints (zero Frenet twist or pinch). */
export function limbPose(
  buckets: Bucket,
  pts: [number, number, number][],
  radii: number[],
  colour: string | Color,
  topCol?: string | Color
) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new Vector3(...pts[i])
    const b = new Vector3(...pts[i + 1])
    const d = b.clone().sub(a)
    const len = d.length()
    if (len < 1e-4) continue
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const q = new Quaternion().setFromUnitVectors(UP_V, d.normalize())
    const r = (radii[i] + radii[Math.min(i + 1, radii.length - 1)]) * 0.5
    const g = SEG_CAPSULE.clone()
    if (g.attributes.uv) g.deleteAttribute('uv')
    const ng = g.index ? g.toNonIndexed() : g
    ng.applyMatrix4(new Matrix4().compose(mid, q, new Vector3(r, Math.max(0.05, len * 0.5), r)))
    addPart(buckets, 'clay', ng, colour, {}, { top: topCol })
    g.dispose()
    if (ng !== g) ng.dispose()
    if (i > 0) addPart(buckets, 'clay', SPH, colour, { p: pts[i], s: radii[i] * 1.02 }, { top: topCol })
  }
}

export function sneaker(buckets: Bucket, x: number, y: number, z: number, rotY: number, upperCol: string | Color, soleCol = '#ffffff', accentCol = '#ff6b5a', scale = 1) {
  const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rotY)
  const at = (lx: number, ly: number, lz: number): [number, number, number] => {
    const v = new Vector3(lx * scale, ly * scale, lz * scale).applyQuaternion(q)
    return [x + v.x, y + v.y, z + v.z]
  }
  // white chunky sole
  addPart(buckets, 'clay', RBOX, soleCol, { p: at(0, 0.28, 0.35), s: [1.55 * scale, 0.56 * scale, 2.55 * scale], r: [0, rotY, 0] })
  // shoe upper + toe cap
  addPart(buckets, 'clay', SPH, upperCol, { p: at(0, 0.72, 0.3), s: [0.8 * scale, 0.62 * scale, 1.25 * scale], r: [0, rotY, 0] }, { top: lighter(upperCol, 0.12) })
  addPart(buckets, 'clay', SPH, soleCol, { p: at(0, 0.56, 1.18), s: [0.68 * scale, 0.42 * scale, 0.55 * scale], r: [0, rotY, 0] })
  // ankle collar + lace stripe
  addPart(buckets, 'clay', SPH, accentCol, { p: at(0, 0.96, 0.45), s: [0.55 * scale, 0.25 * scale, 0.65 * scale], r: [0, rotY, 0] })
}
