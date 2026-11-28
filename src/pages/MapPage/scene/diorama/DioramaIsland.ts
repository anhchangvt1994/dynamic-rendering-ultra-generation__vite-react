import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, ShaderMaterial,
} from 'three'
import { hashSeed, makeRng } from '../../rng.mjs'
import { PALETTES, LIGHT } from './artBible.mjs'
import { acacia, balloon, boat, boulder, bridge, bush, dock, house, islet, lighthouse, palm, pavilion, pine, round, spire, stairs, type Ctx } from './builders'
import { Kit, ball, blob, mat } from './kit'
import { layoutKanto } from './kantoLayout.mjs'
import * as T from './kantoTerrain.mjs'
import type { Island } from '../Island'

type BaseLayout = { towns: { id: string; name: string; gym?: string; x: number; z: number }[]; zones: { id: string; kind: string; x: number; z: number; r: number }[]; routes: { from: string; to: string }[] }
type Tri = number[][]

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const sm = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const TAU = Math.PI * 2
const SUN = LIGHT.sunDir as number[]

/** Builds a flat-shaded vertex-coloured mesh from triangles, one colour per face. */
function facets(tris: Tri[], colourOf: (c: number[], n: number[]) => Color) {
  const pos = new Float32Array(tris.length * 9)
  const col = new Float32Array(tris.length * 9)
  tris.forEach((t, i) => {
    const c = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3]
    const ux = t[1][0] - t[0][0], uy = t[1][1] - t[0][1], uz = t[1][2] - t[0][2]
    const vx = t[2][0] - t[0][0], vy = t[2][1] - t[0][1], vz = t[2][2] - t[0][2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l; ny /= l; nz /= l
    const k = colourOf(c, [nx, ny, nz])
    for (let v = 0; v < 3; v++) {
      pos.set(t[v], i * 9 + v * 3)
      col.set([k.r, k.g, k.b], i * 9 + v * 3)
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

export function createDioramaIsland(base: Island, region: { id: string }, baseLayout: BaseLayout, opts: { reduced?: boolean } = {}): Island {
  const reduced = Boolean(opts.reduced)
  const pal = PALETTES[region.id as keyof typeof PALETTES]
  const L = layoutKanto(baseLayout)
  const rng = makeRng(hashSeed('kanto', 'diorama-art'))
  const C = (h: string) => new Color(h)
  const owned: { dispose(): void }[] = []
  const own = <X extends { dispose(): void }>(x: X) => (owned.push(x), x)
  const jit = (c: Color, a: number) => c.clone().offsetHSL((rng() - 0.5) * a * 0.15, (rng() - 0.5) * a * 0.4, (rng() - 0.5) * a)
  const mix = (a: Color, b: Color, u: number) => a.clone().lerp(b, clamp01(u))
  const lam = (o: Record<string, unknown> = {}) => own(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, emissive: C('#fff1de'), emissiveIntensity: 0.1, ...o }))
  const oldKids = [...base.inner.children]
  const group = new Group()
  base.inner.add(group)
  const timeU = { value: 0 }
  const SLAB = 7
  const SEA = T.SEA

  // value noise for colour patches
  const patch = (x: number, z: number, f: number) => {
    const s = Math.sin(x * f * 1.7 + 1.3) * Math.cos(z * f * 1.3 + 0.4) + Math.sin((x + z) * f * 0.9 + 2.1) * 0.6
    return (s / 1.6) * 0.5 + 0.5
  }

  // ---- land: a fine grid over the real height field
  const CELL = 3.2
  const N = Math.ceil((T.R * 2.1) / CELL)
  const ORG = -N * CELL * 0.5
  const H = new Float32Array((N + 1) * (N + 1))
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) H[i * (N + 1) + j] = T.heightAt(ORG + i * CELL, ORG + j * CELL)
  const V = (i: number, j: number) => [ORG + i * CELL, H[i * (N + 1) + j], ORG + j * CELL]
  {
    const tris: Tri[] = []
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const cx = ORG + (i + 0.5) * CELL
        const cz = ORG + (j + 0.5) * CELL
        if (Math.hypot(cx, cz) > T.coastAt(Math.atan2(cz, cx)) * 1.07) continue
        const a = V(i, j), b = V(i + 1, j), c = V(i, j + 1), d = V(i + 1, j + 1)
        if ((i + j) % 2) tris.push([a, c, b], [b, c, d])
        else tris.push([a, c, d], [a, d, b])
      }
    const grass = C(pal.grassTop), edge = C(pal.grassEdge), sand = C(pal.sand), yellow = C('#d9e07a')
    const strata = pal.strata.map(C)
    const shadow = C('#7a64a8')
    const geo = own(
      facets(tris, (c, n) => {
        const [x, h, z] = c
        const cr = T.coastAt(Math.atan2(z, x))
        const e = Math.hypot(x, z) / cr
        const rv = T.riverAt(x, z)
        const bank = h < 1.9 && (rv.d < rv.w + 4.5 || T.pondDist(x, z) < T.POND.r + 4.5)
        const lakeRim = h > 12 && T.lakeDist(x, z) < T.LAKE.r + 2.8
        let k: Color
        if (n[1] < 0.8 || h > 24) {
          const f = clamp01(h / 52) * (strata.length - 1)
          const i = Math.min(strata.length - 2, Math.floor(f))
          k = mix(strata[i], strata[i + 1], f - i)
          k = mix(k, C('#f2d6a8'), clamp01((h - 30) / 40) * 0.5)
        } else {
          k = mix(grass, edge, clamp01(0.25 + (h / 20) * 0.5 + (patch(x, z, 0.09) - 0.5) * 0.5))
          k = mix(k, yellow, sm(0.55, 0.85, patch(x + 40, z - 17, 0.06)) * 0.55 * (1 - clamp01(h / 14)))
          if (h > 17) k = mix(k, C('#9fdc7a'), 0.25)
          const steep = clamp01((0.92 - n[1]) / 0.14)
          k = mix(k, strata[1], steep * 0.7)
        }
        if (e > 0.88 || bank || lakeRim) k = mix(k, sand, bank || lakeRim ? 0.9 : sm(0.88, 0.97, e))
        const lit = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]
        k = mix(k, shadow, clamp01((0.5 - lit) * 0.7) * 0.42)
        k.offsetHSL(0, 0, lit > 0.82 ? 0.05 : 0)
        return jit(k, 0.06)
      })
    )
    group.add(new Mesh(geo, lam({ emissiveIntensity: 0.08 })))
  }

  // ---- sea tray hugging the coast, coloured by depth: shallow turquoise near the shore, deep blue offshore
  const foamMat = own(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: DoubleSide, depthWrite: false }))
  const shallow = C('#7fe7e2'), mid = C(pal.water), deep = C(pal.waterDeep)
  const waterColour = (depth: number) => (depth < 2.4 ? mix(shallow, mid, depth / 2.4) : mix(mid, deep, (depth - 2.4) / 6))
  {
    const SEG = 128, RW = 40
    const pt = (r: number, s: number) => {
      const a = ((s % SEG) / SEG) * TAU
      const u = r / RW
      return [Math.cos(a) * T.trayAt(a) * u, SEA + (r === RW ? 0 : (rng() - 0.5) * 0.3), Math.sin(a) * T.trayAt(a) * u]
    }
    const g = Array.from({ length: RW + 1 }, (_, r) => Array.from({ length: SEG }, (_, s) => pt(r, s)))
    const tris: Tri[] = []
    for (let r = 0; r < RW; r++)
      for (let s = 0; s < SEG; s++) {
        const a = g[r][s], b = g[r][(s + 1) % SEG], c = g[r + 1][s], d = g[r + 1][(s + 1) % SEG]
        if (r > 0) tris.push([a, c, b])
        tris.push([b, c, d])
      }
    const surface = new Mesh(own(facets(tris, (c) => {
      const depth = T.heightAt(c[0], c[2]) <= 0.2 ? Math.max(0, -T.heightAt(c[0], c[2])) : 0.4
      const e = Math.hypot(c[0], c[2]) / T.coastAt(Math.atan2(c[2], c[0]))
      const off = clamp01((e - 1.0) / 0.35)
      return jit(waterColour(Math.max(depth, off * 6.5)), 0.045)
    })), lam({ emissive: C(pal.water), emissiveIntensity: 0.34 }))
    surface.onBeforeRender = () => {}
    group.add(surface)

    // cut-away wall with a translucent underwater aquarium pocket at the bay mouth (ref #28)
    const bayMin = T.BAY_ANGLE - 0.36
    const bayMax = T.BAY_ANGLE + 0.36
    const inBay = (ang: number) => Math.abs(Math.atan2(Math.sin(ang - T.BAY_ANGLE), Math.cos(ang - T.BAY_ANGLE))) < 0.36
    const wallTris: Tri[] = []
    const glassTris: Tri[] = []
    const BAY_DEPTH = 26
    for (let s = 0; s < SEG; s++) {
      const a = (s / SEG) * TAU, b = ((s + 1) / SEG) * TAU
      const midA = (a + b) * 0.5
      const dA = inBay(midA) ? BAY_DEPTH : SLAB
      const P = (ang: number, y: number) => [Math.cos(ang) * T.trayAt(ang), y, Math.sin(ang) * T.trayAt(ang)]
      if (inBay(midA)) glassTris.push([P(a, SEA), P(a, -dA), P(b, SEA)], [P(b, SEA), P(a, -dA), P(b, -dA)])
      else wallTris.push([P(a, SEA), P(a, -dA), P(b, SEA)], [P(b, SEA), P(a, -dA), P(b, -dA)])
    }
    group.add(new Mesh(own(facets(wallTris, (c) => jit(mix(C('#9ef4f6'), deep, clamp01((SEA - c[1]) / SLAB) * 0.9), 0.04))), lam({ emissive: C(pal.water), emissiveIntensity: 0.32 })))
    if (glassTris.length) {
      const glassMat = own(new MeshLambertMaterial({
        vertexColors: true, transparent: true, opacity: 0.64, side: DoubleSide, depthWrite: false,
        emissive: C('#2cb8c0'), emissiveIntensity: 0.28,
      }))
      group.add(new Mesh(own(facets(glassTris, (c) => mix(C('#6be8e2'), C('#186e82'), clamp01((SEA - c[1]) / BAY_DEPTH)))), glassMat))
    }

    // underwater seabed, swaying kelp & orange fish inside the cutaway bay window (ref #28)
    const kelpKit = new Kit()
    const bayR0 = T.coastAt(T.BAY_ANGLE) * 0.96
    const bayR1 = T.trayAt(T.BAY_ANGLE) * 0.95
    for (let i = 0; i < 6; i++) {
      const a = bayMin + 0.1 + (i / 5) * (bayMax - bayMin - 0.2)
      const r = bayR0 + (bayR1 - bayR0) * (0.35 + (i % 2) * 0.35)
      const kx = Math.cos(a) * r, kz = Math.sin(a) * r
      kelpKit.add(blob(0, 0.2, i), '#f5e7be', mat({ p: [kx, -BAY_DEPTH + 1.5, kz], s: [7, 1.4, 7] }), { top: '#fff4d4' })
      for (let h = 0; h < 4; h++) {
        kelpKit.add(blob(0, 0.15, h + i), '#32a866', mat({ p: [kx + (h % 2 ? 1.1 : -0.8), -BAY_DEPTH + 4 + h * 3.5, kz], s: [0.9, 2.8, 0.9], r: [0, 0, (h % 2 ? 0.15 : -0.15)] }), { top: '#6fe08c' })
      }
    }
    group.add(new Mesh(own(kelpKit.geometry()), lam({ emissiveIntensity: 0.14 })))

    // tiny swimming orange fish inside the bay window
    const fishGroup = Array.from({ length: 4 }, (_, i) => {
      const fk = new Kit()
      fk.add(blob(0, 0, 1), '#ff7832', mat({ s: [1.4, 0.85, 0.7] }), { top: '#ffb85a' })
      fk.add(blob(0, 0, 2), '#ff5424', mat({ p: [-1.4, 0, 0], s: [0.75, 0.85, 0.25] }))
      const fg = new Group()
      fg.add(new Mesh(own(fk.geometry()), lam({ emissiveIntensity: 0.25 })))
      const a = T.BAY_ANGLE + (i - 1.5) * 0.14
      const r = (bayR0 + bayR1) * 0.52
      fg.position.set(Math.cos(a) * r, -9 - i * 2.5, Math.sin(a) * r)
      fg.userData = { a, r, baseY: -9 - i * 2.5, phase: i * 1.7 }
      group.add(fg)
      return fg
    })

    // coastal rocks in turquoise water with crisp white foam rings (ref #29)
    const surfKit = new Kit()
    const foamRingGeo = own(new CircleGeometry(1, 18))
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.35
      const r = T.coastAt(a) * 1.07 + (i % 2) * 5
      const rx = Math.cos(a) * r, rz = Math.sin(a) * r
      const sz = 3.2 + (i % 3) * 1.5
      surfKit.add(blob(0, 0.32, i + 20), pal.rockLight, mat({ p: [rx, SEA + 0.4, rz], s: [sz, sz * 0.75, sz * 0.9], r: [0.2, i, 0] }), { top: '#f7dec4' })
      const ring = new Mesh(foamRingGeo, foamMat)
      ring.rotation.x = -Math.PI / 2
      ring.position.set(rx, SEA + 0.14, rz)
      ring.scale.setScalar(sz * 1.55)
      group.add(ring)
    }
    group.add(new Mesh(own(surfKit.geometry()), lam({ emissiveIntensity: 0.1 })))

    // shoreline foam
    const ribbon: number[] = []
    const SF = 220
    for (let s = 0; s < SF; s++) {
      const p = (i: number, k: number) => {
        const a = ((i % SF) / SF) * TAU
        const cr = T.coastAt(a)
        return [Math.cos(a) * cr * k, SEA + 0.12, Math.sin(a) * cr * k]
      }
      const w = 0.03 + 0.012 * Math.sin(s * 0.7)
      ribbon.push(...p(s, 0.985), ...p(s, 1.02 + w), ...p(s + 1, 0.985), ...p(s + 1, 0.985), ...p(s, 1.02 + w), ...p(s + 1, 1.02 + w))
    }
    const fg = own(new BufferGeometry())
    fg.setAttribute('position', new BufferAttribute(new Float32Array(ribbon), 3))
    group.add(new Mesh(fg, foamMat))
    void fishGroup
  }

  // ---- rock underside: strata narrowing to a long point with ledges and hanging boulders
  {
    const steps = 11, SEG = 72, depth = T.R * 1.45
    const prof = Array.from({ length: steps }, (_, i) => {
      const u = i / (steps - 1)
      return i === 0 ? 1 : Math.max(0.035, (1 - u) ** 1.45 * (1 + (rng() - 0.5) * 0.12))
    })
    const ring = (i: number, s: number) => {
      const a = ((s % SEG) / SEG) * TAU
      const u = i / (steps - 1)
      const wob = i === 0 ? 0 : Math.sin(a * 3 + i * 1.9) * 0.08 + Math.sin(a * 7 - i * 2.3) * 0.05
      const r = T.trayAt(a) * prof[i] * (1 + wob)
      const y = -SLAB - depth * u ** 1.1 + (i === 0 ? 0 : (rng() - 0.5) * 6)
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }
    const g = Array.from({ length: steps }, (_, i) => Array.from({ length: SEG }, (_, s) => ring(i, s)))
    const tris: Tri[] = []
    for (let i = 0; i < steps - 1; i++)
      for (let s = 0; s < SEG; s++) {
        const a = g[i][s], b = g[i][(s + 1) % SEG], c = g[i + 1][s], d = g[i + 1][(s + 1) % SEG]
        tris.push([a, c, b], [b, c, d])
      }
    const apex = [0, -SLAB - depth - 26, 0]
    for (let s = 0; s < SEG; s++) tris.push([g[steps - 1][s], apex, g[steps - 1][(s + 1) % SEG]])
    const bands = pal.strata.map(C)
    const rockShadow = C('#6b4a6e')
    group.add(new Mesh(own(facets(tris, (c, n) => {
      const u = clamp01((-c[1] - SLAB) / (depth + 26))
      const f = u * (bands.length - 1)
      const i = Math.min(bands.length - 2, Math.floor(f))
      let k = mix(bands[i], bands[i + 1], sm(0.3, 0.7, f - i))
      const lit = n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]
      k = mix(k, rockShadow, clamp01(0.55 - lit) * 0.7)
      return jit(k, 0.11)
    })), lam({ emissiveIntensity: 0.05 })))
    const k = new Kit()
    for (let i = 0; i < 14; i++) {
      const a = rng() * TAU
      const u = 0.1 + rng() * 0.55
      const r = T.trayAt(a) * (1 - u) ** 1.45 * 0.98
      k.add(blob(0, 0.35, i), bands[Math.min(3, Math.floor(u * 4))], mat({ p: [Math.cos(a) * r, -SLAB - depth * u ** 1.1, Math.sin(a) * r], s: [5 + rng() * 9, 4 + rng() * 6, 5 + rng() * 9], r: [rng(), rng() * 3, 0] }), { top: '#e8c9a8', tint: 0.1 })
    }
    group.add(new Mesh(own(k.geometry()), lam({ emissiveIntensity: 0.05 })))
  }

  // ---- lake on the plateau, with the waterfall that spills into the river
  {
    const lake = new Mesh(own(new CircleGeometry(T.LAKE.r * 0.99, 40)), own(new MeshBasicMaterial({ color: '#69d6e8' })))
    lake.rotation.x = -Math.PI / 2
    lake.position.set(T.LAKE.x, T.LAKE.y - 0.45, T.LAKE.z)
    group.add(lake)
    const lakeDeep = new Mesh(own(new CircleGeometry(T.LAKE.r * 0.55, 32)), own(new MeshBasicMaterial({ color: '#3fb6dc', transparent: true, opacity: 0.8 })))
    lakeDeep.rotation.x = -Math.PI / 2
    lakeDeep.position.set(T.LAKE.x, T.LAKE.y - 0.4, T.LAKE.z)
    group.add(lakeDeep)
    const mk = (segments: number[][], w: number) => {
      const pos: number[] = [], uv: number[] = []
      const n = segments.length
      for (let i = 0; i < n; i++) {
        const [x, y, z] = segments[i]
        const nx = i < n - 1 ? segments[i + 1][0] - x : x - segments[i - 1][0]
        const nz = i < n - 1 ? segments[i + 1][2] - z : z - segments[i - 1][2]
        const l = Math.hypot(nx, nz) || 1
        const px = -nz / l, pz = nx / l
        pos.push(x + px * w, y, z + pz * w, x - px * w, y, z - pz * w)
        uv.push(0, i / (n - 1), 1, i / (n - 1))
      }
      const idx: number[] = []
      for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
      const g = own(new BufferGeometry())
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
      g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
      g.setIndex(idx)
      return g
    }
    const fallMat = own(new ShaderMaterial({
      uniforms: { uTime: timeU },
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime;
      void main(){
        float edge = smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x);
        float s = fract(vUv.y * 5. - uTime * 1.4 + sin(vUv.x * 9.) * .1);
        float streak = smoothstep(.55, 1., sin(vUv.x * 22. + vUv.y * 6. - uTime * 3.) * .5 + .5);
        vec3 c = mix(vec3(.55, .88, 1.), vec3(1.), max(s * .6, streak * .7));
        gl_FragColor = vec4(c, edge * .92);
      }`,
    }))
    const A = T.FALL.a, B = T.FALL.b
    const pts = Array.from({ length: 22 }, (_, i) => {
      const t = i / 21
      const x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t
      return [x, T.heightAt(x, z) + 0.45, z]
    })
    group.add(new Mesh(mk(pts, T.FALL.w * 0.85), fallMat))
  }

  // ---- everything standing on the land, in one lit mesh + soft contact shadows
  const kit = new Kit()
  const shade = new Kit()
  const ctx: Ctx = { kit, shade }
  L.trees.palm.forEach((t: any) => palm(ctx, t.x, t.y, t.z, t.s, t.turn))
  L.trees.acacia.forEach((t: any, i: number) => acacia(ctx, t.x, t.y, t.z, t.s, t.turn, i))
  L.trees.pine.forEach((t: any, i: number) => pine(ctx, t.x, t.y, t.z, t.s, i))
  L.trees.round.forEach((t: any, i: number) => round(ctx, t.x, t.y, t.z, t.s, t.turn, i))
  L.trees.bush.forEach((t: any, i: number) => bush(ctx, t.x, t.y, t.z, t.s, i))
  L.rocks.forEach((r: any, i: number) => boulder(ctx, r.x, r.y, r.z, r.s, r.turn, i))
  L.spires.forEach((r: any) => spire(ctx, r.x, r.y, r.z, r.s, r.turn))
  const petals = ['#ffd24a', '#ff8fb4', '#ffffff', '#b99cff']
  L.flowers.forEach((f: any, i: number) => kit.add(blob(0, 0.1, i), petals[i % 4], mat({ p: [f.x, f.y + 0.7, f.z], s: 0.7 })))
  L.houses.forEach((h: any) => house(ctx, h.kind, h.x, T.groundAt(h.x, h.z), h.z, h.turn, h.s))
  lighthouse(ctx, L.landmark.x, T.groundAt(L.landmark.x, L.landmark.z), L.landmark.z, 1.05)
  pavilion(ctx, L.pavilion.x, T.groundAt(L.pavilion.x, L.pavilion.z), L.pavilion.z)
  stairs(ctx, { ...L.stairs.from, y: T.groundAt(L.stairs.from.x, L.stairs.from.z) }, { ...L.stairs.to, y: T.groundAt(L.stairs.to.x, L.stairs.to.z) - 0.6 })
  bridge(ctx, L.bridge.x, 1.6, L.bridge.z, L.bridge.turn, L.bridge.len)
  dock(ctx, L.dock.x, SEA + 0.8, L.dock.z, L.dock.turn)
  group.add(new Mesh(own(kit.geometry()), lam({ emissiveIntensity: 0.1 })))
  group.add(new Mesh(own(shade.geometry()), own(new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide }))))

  // ---- satellite islets, a balloon, boats, birds and clouds
  const live: { m: Group; f: (t: number, dt: number) => void }[] = []
  const solo = (build: (c: Ctx) => void, f: (g: Group, t: number) => void) => {
    const k = new Kit(), s = new Kit()
    build({ kit: k, shade: s })
    const g = new Group()
    g.add(new Mesh(own(k.geometry()), lam({ emissiveIntensity: 0.1 })))
    group.add(g)
    live.push({ m: g, f: (t) => f(g, t) })
    return g
  }
  const sat = [[-T.R * 1.12, -26, T.R * 0.42, 0.62], [T.R * 1.2, -34, -T.R * 0.32, 0.5], [T.R * 0.2, -22, -T.R * 1.2, 0.46]]
  sat.forEach(([x, y, z, s], i) => solo((c) => islet(c, 0, 0, 0, s, i), (g, t) => { g.position.set(x, y + Math.sin(t * 0.6 + i * 2) * 2.4, z) }))
  solo((c) => balloon(c, 0, 0, 0, 1.15), (g, t) => g.position.set(T.R * 0.7 + Math.cos(t * 0.06) * 30, 62 + Math.sin(t * 0.5) * 3, -T.R * 0.55 + Math.sin(t * 0.06) * 24))
  const route = T.RIVER.pts
  const along = (u: number) => {
    const f = clamp01(u) * (route.length - 1)
    const i = Math.min(route.length - 2, Math.floor(f))
    const k = f - i
    return [route[i][0] + (route[i + 1][0] - route[i][0]) * k, route[i][1] + (route[i + 1][1] - route[i][1]) * k, route[i + 1][0] - route[i][0], route[i + 1][1] - route[i][1]]
  }
  L.boats.slice(0, 2).forEach((b: any, i: number) => solo((c) => boat(c, b.kind, 0, 0, 0, 0), (g, t) => {
    const [x, z, dx, dz] = along(0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.07 + i * 3)))
    g.position.set(x, SEA + 0.6 + Math.sin(t * 1.4 + i) * 0.25, z)
    g.rotation.y = Math.atan2(dx, dz)
  }))
  const bay = L.boats[2]
  solo((c) => boat(c, 'sail', 0, 0, 0, 0), (g, t) => {
    g.position.set(bay.x + Math.cos(t * 0.05) * 14, SEA + 0.6 + Math.sin(t * 1.2) * 0.3, bay.z + Math.sin(t * 0.05) * 10)
    g.rotation.y = -t * 0.05 + 1.6
  })
  const birds = Array.from({ length: 5 }, (_, i) => {
    const k = new Kit()
    k.add(blob(0, 0, 1), '#fffdf4', mat({ s: [1.4, 0.7, 2.2] }))
    k.add(blob(0, 0, 2), '#fffdf4', mat({ p: [-3, 0, 0], s: [3, 0.18, 1.1], r: [0, 0, 0.3] }))
    k.add(blob(0, 0, 3), '#fffdf4', mat({ p: [3, 0, 0], s: [3, 0.18, 1.1], r: [0, 0, -0.3] }))
    const g = new Group()
    g.add(new Mesh(own(k.geometry()), lam({ emissiveIntensity: 0.3 })))
    group.add(g)
    return { g, a: (i / 5) * TAU, r: 80 + i * 18 }
  })
  const clouds = Array.from({ length: 7 }, (_, i) => {
    const k = new Kit()
    const n = 3 + (i % 3)
    for (let p = 0; p < n; p++) k.add(ball(10, 7), '#ffffff', mat({ p: [(p - n / 2) * 14, (p % 2) * 3, (p % 3) * 4], s: [12 + (p % 2) * 5, 8 + (p % 3) * 2, 10] }), { top: '#ffffff', tint: 0.02 })
    const g = new Group()
    g.add(new Mesh(own(k.geometry()), lam({ emissive: C('#ffffff'), emissiveIntensity: 0.55 })))
    group.add(g)
    return { g, a: (i / 7) * TAU + 0.4, r: T.R * (1.05 + (i % 3) * 0.28), y: -34 - (i % 4) * 11 + (i === 3 ? 90 : 0), sp: 0.01 + i * 0.002 }
  })

  const hideOld = () => { for (const k of oldKids) k.visible = false }
  hideOld()

  const zones: Island['zones'] = {}
  for (const z of L.zones) zones[z.id] = { x: z.x, y: z.kind === 'lake' ? (T.lakeDist(z.x, z.z) < T.LAKE.r ? T.LAKE.y - 0.1 : 0.3) : z.kind === 'sea' ? 0.3 : T.groundAt(z.x, z.z) + 0.35, z: z.z, r: z.r, kind: z.kind }
  const towns = L.towns.map((t: any) => ({ id: t.id, name: t.name, gym: t.gym, x: t.x, y: T.groundAt(t.x, t.z), z: t.z }))

  return {
    ...base,
    zones,
    towns,
    layout: { towns: L.towns, zones: L.zones, routes: L.routes, landmark: L.landmark },
    groundAt: T.groundAt,
    isLand: (x: number, z: number) => T.inside(x, z),
    keepOnLand: (x: number, z: number, water = false) => T.settle(x, z, water),
    update(dt: number, t: number, focus: number) {
      base.update(dt, reduced ? 0 : t, focus)
      hideOld()
      const animT = reduced ? 0 : t
      timeU.value = animT
      foamMat.opacity = 0.66 + (reduced ? 0.12 : Math.sin(t * 1.5) * 0.2)
      for (const l of live) l.f(animT, dt)
      for (const b of birds) {
        const a = b.a + animT * 0.12
        b.g.position.set(Math.cos(a) * b.r, 46 + (reduced ? 0 : Math.sin(t * 0.8 + b.a) * 5), Math.sin(a) * b.r)
        b.g.rotation.y = -a
        b.g.scale.y = reduced ? 1 : 1 + Math.sin(t * 9 + b.a) * 0.5
      }
      for (const c of clouds) {
        const a = c.a + animT * c.sp
        c.g.position.set(Math.cos(a) * c.r, c.y, Math.sin(a) * c.r)
      }
    },
    dispose() {
      base.dispose()
      group.removeFromParent()
      for (const d of owned) d.dispose()
    },
  } as Island
}
