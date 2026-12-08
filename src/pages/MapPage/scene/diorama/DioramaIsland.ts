import {
  BackSide, BufferAttribute, BufferGeometry, CircleGeometry, EdgesGeometry, FrontSide, LineBasicMaterial, LineSegments, type Side, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, ShaderMaterial, type Material,
} from 'three'
import { hashSeed, makeRng } from '../../rng.mjs'
import { PALETTES, LIGHT, GROUND } from './artBible.mjs'
import { acacia, balloon, boat, boulder, bridge, bush, dock, house, islet, lighthouse, palm, pavilion, pine, round, spire, stairs, type Ctx } from './builders'
import { Kit, ball, blob, mat } from './kit'
import generatedKanto from './kantoLayout.generated.json'
import { storyPaths, storyProps } from './storyProps'
import { createWeather } from '../Weather'
import { nightLights } from './nightLights'
import { beachProps } from './beachProps'
import { oceanLife } from './oceanLife'
import { weatherAt } from './weatherCycle.mjs'
import { OCEAN_D, seabedY, waterTone } from './reef.mjs'
import { FRESH } from './artBible.mjs'
import { cliffBand, paperCloud, paperMaterial, paperStrata, paperTerraces } from './paper.mjs'
import { PAPER_SKY } from '../paperSky.mjs'
import { streamRibbon, waterTones } from './streamDressing.mjs'
import { lakeSurface } from './lakeWater.mjs'
import { animateBird, makeBird } from './creatureRig'
import * as T from './kantoTerrain.mjs'
import { behindIsland } from '../orbit.mjs'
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

/** A generator: it yields between the heavy parts so the caller can keep the page responsive while an island is built. */
export function* createDioramaIsland(base: Island, region: { id: string }, baseLayout: BaseLayout, opts: { reduced?: boolean } = {}): Generator<void, Island, void> {
  const reduced = Boolean(opts.reduced)
  const pal = PALETTES[region.id as keyof typeof PALETTES]
  const L = structuredClone(generatedKanto.layout)
  const story = generatedKanto.story
  const rng = makeRng(hashSeed('kanto', 'diorama-art'))
  const C = (h: string) => new Color(h)
  const owned: { dispose(): void }[] = []
  const own = <X extends { dispose(): void }>(x: X) => (owned.push(x), x)
  const jit = (c: Color, a: number) => c.clone().offsetHSL((rng() - 0.5) * a * 0.15, (rng() - 0.5) * a * 0.4, (rng() - 0.5) * a)
  const mix = (a: Color, b: Color, u: number) => a.clone().lerp(b, clamp01(u))
  const lam = (o: Record<string, unknown> = {}) => own(paperMaterial(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, emissive: C('#fff6e6'), emissiveIntensity: FRESH.lift, ...o })))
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
  const CELL = typeof window !== 'undefined' && window.innerWidth < 700 ? 6.4 : 3.2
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
    const grass = C(GROUND.grass), edge = C(GROUND.grassEdge), sand = C(GROUND.sand), yellow = C(GROUND.meadow)
    const strata = pal.strata.map(C)
    const shadow = C(FRESH.shadow)
    const geo = own(
      facets(tris, (c, n) => {
        const [x, h, z] = c
        const cr = T.coastAt(Math.atan2(z, x))
        const e = Math.hypot(x, z) / cr
        const rv = T.riverAt(x, z)
        const bank = h < 1.9 && (rv.d < rv.w + 4.5 || T.pondDist(x, z) < T.POND.r + 4.5)
        const lakeRim = h > 12 && T.lakeDist(x, z) < T.LAKE.r + 2.8
        let k: Color
        if (n[1] < 0.8) {
          k = C(cliffBand(h))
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
        return jit(k, 0.022)
      })
    )
    group.add(new Mesh(geo, lam({ emissiveIntensity: 0.08 })))
    group.add(new Mesh(own(paperStrata((a: number) => T.coastAt(a) * 0.985, T.heightAt)), lam({ emissiveIntensity: 0.04 })))
    const dry = (x: number, z: number) => T.heightAt(x, z) < 3 || T.riverAt(x, z).d < T.riverAt(x, z).w + 4 || T.pondDist(x, z) < T.POND.r + 4 || T.lakeDist(x, z) < T.LAKE.r + 3
    group.add(new Mesh(own(paperTerraces((a: number) => T.coastAt(a), T.heightAt, dry, 8)), lam({ emissiveIntensity: 0.04 })))
  }

  yield
  let surfaceMat: MeshLambertMaterial = lam() as MeshLambertMaterial
  let foamPatches: { m: Mesh; ph: number }[] = []
  const reef = oceanLife({ own, lam, reduced })

  // ---- sea tray hugging the coast, coloured by depth: shallow turquoise near the shore, deep blue offshore
  const foamMat = own(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: DoubleSide, depthWrite: false }))
  const shallow = C('#b4d4bd')
  const tone = (u: number) => C(waterTone(u))
  const waterColour = (depth: number) => (depth < 2.4 ? mix(shallow, tone(0), depth / 2.4) : mix(tone(0), tone(0.5), clamp01((depth - 2.4) / 6)))
  {
    const mobile = typeof window !== 'undefined' && window.innerWidth < 700
    const SEG = mobile ? 64 : 128, RW = mobile ? 16 : 40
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
    })), lam({ emissive: C(pal.water), emissiveIntensity: 0.5 }))
    surfaceMat = surface.material as MeshLambertMaterial
    surface.onBeforeRender = () => {}
    group.add(surface)

    // ---- the sea is one block: clear wall all round, one water gradient top to bottom, sandy seabed shelving up to the island
    // clear wall: smooth per-vertex gradient (no per-face tint, so nothing stripes or flickers); far wall + near wall
    {
      const ROWS = 8, pos: number[] = [], col: number[] = [], idx: number[] = []
      for (let r = 0; r <= ROWS; r++) {
        const y = SEA + (-OCEAN_D - SEA) * (r / ROWS), k = tone(clamp01((SEA - y) / OCEAN_D))
        for (let i = 0; i < SEG; i++) { const ang = (i / SEG) * TAU; pos.push(Math.cos(ang) * T.trayAt(ang), y, Math.sin(ang) * T.trayAt(ang)); col.push(k.r, k.g, k.b) }
      }
      for (let r = 0; r < ROWS; r++) for (let i = 0; i < SEG; i++) { const n = (i + 1) % SEG, p = r * SEG, q = (r + 1) * SEG; idx.push(p + i, q + i, p + n, p + n, q + i, q + n) }
      const g = own(new BufferGeometry())
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
      g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
      g.setIndex(idx)
      const wall = (side: Side, opacity: number, order: number) => {
        const m = new Mesh(g, own(new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, side, depthWrite: false })))
        m.renderOrder = order
        group.add(m)
      }
      wall(BackSide, 0.72, 2)
      wall(FrontSide, 0.34, 4)
    }
    {
      const RS = 12, SEGB = 96
      const sand = C(FRESH.sand)
      const P = (ang: number, rf: number) => [Math.cos(ang) * T.trayAt(ang) * rf, seabedY(rf), Math.sin(ang) * T.trayAt(ang) * rf]
      const tris: Tri[] = []
      for (let i = 0; i < SEGB; i++) for (let j = 0; j < RS; j++) {
        const a0 = (i / SEGB) * TAU, a1 = ((i + 1) / SEGB) * TAU
        const r0 = 0.86 + (j / RS) * 0.14, r1 = 0.86 + ((j + 1) / RS) * 0.14
        tris.push([P(a0, r0), P(a0, r1), P(a1, r0)], [P(a1, r0), P(a0, r1), P(a1, r1)])
      }
      const closing: Tri[] = []
      for (let i = 0; i < SEGB; i++) { const a0 = (i / SEGB) * TAU, a1 = ((i + 1) / SEGB) * TAU; closing.push([[0, -3.5, 0], P(a1, 0.86), P(a0, 0.86)]) }
      group.add(new Mesh(own(facets([...tris, ...closing], (c) => jit(mix(sand, tone(clamp01((SEA - c[1]) / OCEAN_D)), 0.2 + clamp01((-3.5 - c[1]) / OCEAN_D) * 0.3), 0.03))), lam({ emissiveIntensity: 0.2 })))
    }
    group.add(reef.root)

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

    // foam as loose white patches on the water (ref 47), not a ring: each drifts in and out
    const patches: { m: Mesh; ph: number }[] = []
    const patchGeo = own(new CircleGeometry(1, 7))
    for (let i = 0; i < 46; i++) {
      const ang = (i / 46) * TAU + (rng() - 0.5) * 0.12
      const r = T.coastAt(ang) * (1.03 + rng() * 0.2)
      const m = new Mesh(patchGeo, own(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false })))
      m.rotation.x = -Math.PI / 2
      m.rotation.z = rng() * TAU
      m.position.set(Math.cos(ang) * r, SEA + 0.13, Math.sin(ang) * r)
      m.scale.set(1.4 + rng() * 3.4, 0.5 + rng() * 1.1, 1)
      group.add(m)
      patches.push({ m, ph: rng() * 6.28 })
    }
    foamPatches = patches
  }

  const tones = waterTones(pal.water, pal.waterDeep, '#f5f0d9')

  // ---- lake on the plateau, with the waterfall that spills into the river
  {
    const lakeMaterial = own(new MeshBasicMaterial({ vertexColors: true }))
    lakeMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uLakeTime = timeU
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLake;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLake = position.xz;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLake; uniform float uLakeTime;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float wave = sin(vLake.y*.8-uLakeTime*.6+sin(vLake.x*.45)*1.3);
          float strokes = (1.-smoothstep(.035,.12,abs(wave))) * smoothstep(.65,.9,sin(vLake.x*.9+vLake.y*.2));
          float inside = 1.-smoothstep(20.,23.5,length(vLake));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.86,.89,.76),strokes*inside*.3);`)
    }
    lakeMaterial.customProgramCacheKey = () => 'painted-lake-v1'
    const lake = new Mesh(own(lakeSurface(T.LAKE.r * 0.99, pal.water, pal.waterDeep)), lakeMaterial)
    lake.position.set(T.LAKE.x, T.LAKE.y - 0.45, T.LAKE.z)
    group.add(lake)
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
      uniforms: { uTime: timeU, uFall: { value: C(tones.fall) }, uFoam: { value: C(tones.foam) } },
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uFall, uFoam;
      void main(){
        float edge = smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x);
        float s = fract(vUv.y * 5. - uTime * 1.4 + sin(vUv.x * 9.) * .1);
        float streak = smoothstep(.55, 1., sin(vUv.x * 22. + vUv.y * 6. - uTime * 3.) * .5 + .5);
        vec3 c = mix(uFall, uFoam, max(s * .28, streak * .4));
        gl_FragColor = vec4(c, edge * .92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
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

  const streamMat = own(new ShaderMaterial({
    uniforms: { uTime: timeU, uWater: { value: C(tones.river) }, uFall: { value: C(tones.fall) }, uFoam: { value: C(tones.foam) } },
    side: DoubleSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uWater,uFall,uFoam;
      void main(){
        float crossWater = abs(vUv.x-.5)*2.;
        float wave = sin(vUv.y*.38-uTime*.8+sin(vUv.x*19.+vUv.y*.07)*.7);
        float broken = smoothstep(-.2,.5,sin(vUv.x*27.+sin(vUv.y*.31)*2.));
        float line = (1.-smoothstep(.04,.16,abs(wave)))*broken;
        float shore = smoothstep(.82,.96,crossWater)*(.5+.5*sin(vUv.y*1.1-uTime*.65));
        float edge = 1.-smoothstep(.72,.99,crossWater);
        float mouth = 1.-smoothstep(145.,178.,vUv.y);
        vec3 colour = mix(uWater, uWater*1.18, .5+.5*sin(vUv.y*.08+vUv.x*7.));
        colour = mix(uFall, colour, smoothstep(0.,48.,vUv.y)); // plunge pool: same tone as the fall, deepening downstream
        float pool = (1.-smoothstep(0.,30.,vUv.y))*smoothstep(.2,.8,sin(vUv.x*23.+uTime*.9));
        gl_FragColor=vec4(mix(colour,uFoam,clamp(line*.55+shore*.5+pool*.35,0.,1.)),edge*mouth*.85);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  group.add(new Mesh(own(streamRibbon()), streamMat))

  yield
  // ---- everything standing on the land, in one lit mesh + soft contact shadows
  const kit = new Kit()
  const shade = new Kit()
  const ctx: Ctx = { kit, shade }
  const paperGrassBlade = own(new BufferGeometry())
  paperGrassBlade.setAttribute('position', new BufferAttribute(new Float32Array([-0.5,0,0, 0,1,0.18, 0,0,0.2, 0,0,0.2, 0,1,0.18, 0.5,0,0]), 3))
  paperGrassBlade.computeVertexNormals()
  for (const g of generatedKanto.grass) {
    for (let blade = 0; blade < g.blades; blade++) kit.add(
      // Folded paper blades stay in the existing static batch, with no added draw calls.
      paperGrassBlade, ['#91b550', '#b8ce70', '#739b4e'][blade % 3],
      mat({ p: [g.x + (blade - (g.blades - 1) / 2) * 0.25, g.y + 0.05, g.z], s: [0.4, g.height * (0.8 + (blade % 3) * 0.15), 0.4], r: [0, g.turn + blade * 2.4, (blade - (g.blades - 1) / 2) * 0.17] }), { tint: 0.025 }
    )
  }
  yield
  storyPaths(kit, story.paths)
  beachProps(ctx, generatedKanto.beach)
  storyProps(kit, story.scenes)
  const calm = generatedKanto.calm
  L.trees = calm.trees as typeof L.trees; L.rocks = calm.rocks; L.flowers = calm.flowers; L.spires = calm.spires
  L.trees.palm.forEach((t: any) => palm(ctx, t.x, t.y, t.z, t.s, t.turn))
  L.trees.acacia.forEach((t: any, i: number) => acacia(ctx, t.x, t.y, t.z, t.s, t.turn, i))
  L.trees.pine.forEach((t: any, i: number) => pine(ctx, t.x, t.y, t.z, t.s, i))
  L.trees.round.forEach((t: any, i: number) => round(ctx, t.x, t.y, t.z, t.s, t.turn, i))
  L.trees.bush.forEach((t: any, i: number) => bush(ctx, t.x, t.y, t.z, t.s, i))
  L.rocks.forEach((r: any, i: number) => boulder(ctx, r.x, r.y, r.z, r.s, r.turn, i))
  L.spires.forEach((r: any) => spire(ctx, r.x, r.y, r.z, r.s, r.turn))
  const petals = ['#ffd24a', '#ff8fb4', '#ffffff', '#b99cff']
  L.flowers.forEach((f: any, i: number) => kit.add(blob(0, 0.1, i), petals[i % 4], mat({ p: [f.x, f.y + 0.7, f.z], s: 0.7 })))
  yield
  L.houses.forEach((h: any, i: number) => house(ctx, h.kind, h.x, T.groundAt(h.x, h.z), h.z, h.turn, h.s, i))
  lighthouse(ctx, L.landmark.x, T.groundAt(L.landmark.x, L.landmark.z), L.landmark.z, 1.05)
  pavilion(ctx, L.pavilion.x, T.groundAt(L.pavilion.x, L.pavilion.z), L.pavilion.z)
  stairs(ctx, { ...L.stairs.from, y: T.groundAt(L.stairs.from.x, L.stairs.from.z) }, { ...L.stairs.to, y: T.groundAt(L.stairs.to.x, L.stairs.to.z) - 0.6 })
  bridge(ctx, L.bridge.x, 1.6, L.bridge.z, L.bridge.turn, L.bridge.len)
  dock(ctx, L.dock.x, SEA + 0.8, L.dock.z, L.dock.turn)
  group.add(new Mesh(own(kit.geometry()), lam({ emissiveIntensity: 0.1 })))
  group.add(new Mesh(own(shade.geometry()), own(new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide }))))

  yield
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
  const birdEnv = { own, mat: () => lam({ emissiveIntensity: 0.3 }) as Material }
  const birds = Array.from({ length: typeof window !== 'undefined' && window.innerWidth < 700 ? 2 : 6 }, (_, i) => {
    const g = makeBird(birdEnv)
    g.scale.setScalar(5.5 + (i % 3) * 0.8)
    group.add(g)
    return { g, a: (i / 6) * TAU + (i % 2) * 0.35, r: 80 + (i % 4) * 22, h: 44 + (i % 3) * 9, w: 0.1 + (i % 3) * 0.018, ph: i * 1.9 }
  })
  const cloudCard = own(paperCloud())
  const cloudEdges = own(new EdgesGeometry(cloudCard, 28))
  const cloudLine = own(new LineBasicMaterial({ color: '#d5c5a6', transparent: true, opacity: 0.52 }))
  const cloudWhite = own(new MeshBasicMaterial({ color: PAPER_SKY.cloud, side: DoubleSide }))
  const cloudShade = own(new MeshBasicMaterial({ color: PAPER_SKY.cloudShade, side: DoubleSide }))
  const clouds = Array.from({ length: 11 }, (_, i) => {
    const g = new Group()
    const front = new Mesh(cloudCard, cloudWhite)
    front.add(new LineSegments(cloudEdges, cloudLine))
    const mid = new Mesh(cloudCard, cloudShade)
    mid.position.set(0.24, -0.08, -0.22); mid.scale.set(0.94, 0.9, 0.9)
    const back = new Mesh(cloudCard, cloudWhite)
    back.position.set(-0.26, -0.14, -0.44); back.scale.set(0.84, 0.82, 0.85)
    g.add(front, mid, back)
    g.scale.setScalar(16 + (i % 3) * 5)
    group.add(g)
    return { g, a: (i / 11) * TAU + 0.4, r: T.R * (1.05 + (i % 3) * 0.28), y: -34 - (i % 4) * 11 + (i === 3 ? 90 : 0), sp: 0.01 + i * 0.002 }
  })

  yield
  // ---- weather (sun / rain / snow, cross-fading), lights that come on in the dark, a turning lighthouse beam
  const kU = { value: 1 }, klU = { value: 1 }
  const wx = { sun: { value: 0 }, rain: { value: 0 }, snow: { value: 0 } }
  const wxSeed = hashSeed('kanto', 'weather-cycle') % 1000
  const wxGroups = (['rain', 'snow'] as const).map((k) => createWeather([k], { T: T.R * 1.24, time: timeU, amt: wx[k], k: kU, kl: klU, lm: new Group(), seed: hashSeed('kanto', k) }))
  for (const w of wxGroups) group.add(w.group)
  const lights = nightLights({ own, lam, L, reduced })
  group.add(lights.root)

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
    update(dt: number, t: number, focus: number, yaw = 0) {
      base.update(dt, reduced ? 0 : t, focus)
      hideOld()
      const animT = reduced ? 0 : t
      timeU.value = animT
      kU.value = base.root.scale.x
      klU.value = base.root.scale.x * 1.9 * 1.15
      // QA hook: window.__kantoWx = { sun, rain, snow, dark } pins the weather for screenshots
      const w = (globalThis as any).__kantoWx ?? weatherAt(t, wxSeed, reduced)
      wx.rain.value = w.rain * focus; wx.snow.value = w.snow * focus
      for (const g of wxGroups) { g.group.visible = focus > 0.03; g.update(dt, animT) }
      lights.set(w.dark * focus, animT)
      reef.update(animT)
      const wave = reduced ? 0 : Math.sin(t * 0.9)
      surfaceMat.emissiveIntensity = 0.5 + wave * 0.06
      for (const f of foamPatches) { const k = reduced ? 0.75 : 0.55 + 0.4 * Math.sin(t * 0.8 + f.ph); (f.m.material as MeshBasicMaterial).opacity = k; f.m.scale.x *= 1 + (reduced ? 0 : Math.sin(t * 0.8 + f.ph) * 0.0006) }
      foamMat.opacity = 0.66 + (reduced ? 0.12 : Math.sin(t * 1.5) * 0.2)
      for (const l of live) l.f(animT, dt)
      for (const b of birds) {
        const a = b.a + animT * b.w
        // heading is the circle's tangent; the inside wing dips into the turn; altitude drifts in slow thermals
        b.g.position.set(Math.cos(a) * b.r, b.h + (reduced ? 0 : Math.sin(t * 0.3 + b.ph) * 6), Math.sin(a) * b.r)
        b.g.rotation.set(0.28, -(a + Math.PI / 2), 0, 'YXZ')
        const pose = animateBird(b.g, reduced ? 0 : t, b.ph)
        b.g.position.y += pose.bob * 5
      }
      for (const c of clouds) {
        const a = c.a + animT * c.sp
        c.g.position.set(Math.cos(a) * c.r, c.y, Math.sin(a) * c.r)
        c.g.visible = behindIsland(c.g.position.x, c.g.position.z, yaw, T.R * 0.3) // never drift in front of the island
      }
    },
    dispose() {
      base.dispose()
      group.removeFromParent()
      for (const d of owned) d.dispose()
    },
  } as Island
}
