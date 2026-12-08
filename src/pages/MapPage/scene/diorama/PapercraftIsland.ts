import { BufferAttribute, BufferGeometry, Color, DoubleSide, EdgesGeometry, Group, LineBasicMaterial, LineSegments, type Material, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three'
import type { Island } from '../Island'
import { PALETTES, FRESH } from './artBible.mjs'
import { papercraftRegion } from './papercraftRegion.mjs'
import { paperTerrain } from './paperTerrain.mjs'
type PaperLayouts = typeof import('./paperLayouts.generated.json')
// The eight regional layouts are ~800 KB of data: fetched after the first frame, not with the map route.
let generatedLayouts: PaperLayouts | undefined
export const paperLayoutsLoaded = () => generatedLayouts !== undefined
export const loadPaperLayouts = async () => {
  generatedLayouts ??= (await import('./paperLayouts.generated.json')).default
}
import { acacia, bush, house, palm, pine, round, type Ctx } from './builders'
import { campfire } from './beachProps'
import { paperLandmark } from './paperLandmarks'
import { Kit, blob, mat } from './kit'
import { paperCloud, paperCloudStack, paperMaterial, paperStrata, paperTerraces } from './paper.mjs'
import { PAPER_SKY } from '../paperSky.mjs'
import { createOceanSlab } from './oceanSlabView'
import { animateBird, makeBird } from './creatureRig'
import { behindIsland } from '../orbit.mjs'

type Region = { id: string; name: string }
type Layout = NonNullable<Island['layout']>
const TAU = Math.PI * 2

/** Every non-Kanto region, rebuilt from scratch in Kanto's paper language on its own authored composition. */
export function* createPapercraftIsland(base: Island, region: Region, baseLayout: Layout, opts: { reduced?: boolean } = {}): Generator<void, Island, void> {
  const reduced = Boolean(opts.reduced)
  if (!generatedLayouts) throw new Error('loadPaperLayouts() must finish before a papercraft island is built')
  const generated = generatedLayouts[region.id as keyof typeof generatedLayouts]
  const c = papercraftRegion(region.id), L = generated.layout, pal = PALETTES[region.id as keyof typeof PALETTES]
  const owned: { dispose(): void }[] = []
  const own = <X extends { dispose(): void }>(x: X) => (owned.push(x), x)
  const lam = (o: Record<string, unknown> = {}) => own(paperMaterial(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, emissive: new Color('#fff6e6'), emissiveIntensity: FRESH.lift, ...o })))
  const old = [...base.inner.children], group = new Group()
  base.inner.add(group)
  const hideOld = () => { for (const k of old) k.visible = false }
  hideOld()

  // ---- land: Kanto's faceted paper hills (soft terraces, cream/kraft cliff faces, laminated coast, contour rings)
  const grass = new Color(pal.grassTop), edge = new Color(pal.grassEdge), sand = new Color(pal.sand), rock = new Color(pal.rockLight)
  const snowy = c.biome === 'alpine' || c.biome === 'moor'
  const tint = (x: number, y: number, z: number) => {
    const e = Math.hypot(x, z) / c.coastAt(Math.atan2(z, x))
    if (y < 1.5 || e > 0.92) return '#' + sand.getHexString()
    if (snowy && y > 30) return '#f4f2ec'
    if (y > 24) return '#' + rock.clone().lerp(new Color('#f2e6cc'), Math.min(1, (y - 24) / 40)).getHexString()
    const k = 0.5 + 0.5 * Math.sin(x * 0.05) * Math.cos(z * 0.06)
    return '#' + grass.clone().lerp(edge, k * 0.5 + Math.min(1, y / 30) * 0.3).getHexString()
  }
  const mobile = typeof window !== 'undefined' && window.innerWidth < 700
  const land = paperTerrain(c, { tint, cell: mobile ? 6.4 : 3.2 })
  const groundAt = land.groundAt
  const wet = (x: number, z: number) => c.features.some((f: { kind: string; x: number; z: number; r: number }) => (f.kind === 'lake' || f.kind === 'bay') && Math.hypot(x - f.x, z - f.z) < f.r * 1.15)
  group.add(new Mesh(own(land.surface), lam({ emissiveIntensity: 0.08 })))
  group.add(new Mesh(own(paperStrata((a: number) => c.coastAt(a) * 0.985, land.heightAt)), lam({ emissiveIntensity: 0.04 })))
  group.add(new Mesh(own(paperTerraces(c.coastAt, land.heightAt, (x: number, z: number) => land.heightAt(x, z) < 3 || wet(x, z), 8)), lam({ emissiveIntensity: 0.04 })))

  yield
  // ---- Kanto's ocean: same clear turquoise block, reef fronts, rocks in foam
  const ocean = createOceanSlab({ coastAt: c.coastAt, heightAt: land.heightAt, water: PALETTES.kanto.water, rock: pal.rockLight, own, lam, reduced })
  ocean.hitSurface.userData = { kind: 'island', id: region.id }
  group.add(ocean.root)

  yield
  // ---- one batched lit mesh for every static paper object
  const kit = new Kit(), shade = new Kit(), ctx: Ctx = { kit, shade }, S = generated.scatter
  const blade = own(new BufferGeometry())
  blade.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, 0, 0, 0, 1, 0.18, 0, 0, 0.2, 0, 0, 0.2, 0, 1, 0.18, 0.5, 0, 0]), 3))
  blade.computeVertexNormals()
  const meadowTufts = S.tufts.filter((_, i) => !mobile || i % 3 === 0)
  for (const g of meadowTufts) for (let b = 0; b < g.blades; b++) kit.add(blade, ['#91b550', '#b8ce70', '#739b4e'][b % 3], mat({ p: [g.x + (b - (g.blades - 1) / 2) * 0.25, groundAt(g.x, g.z) + 0.05, g.z], s: [0.4, g.h, 0.4], r: [0, g.turn + b * 2.4, (b - 1) * 0.17] }), { tint: 0.025 })
  const petals = ['#ffd24a', '#ff8fb4', '#ffffff', '#b99cff']
  for (const f of S.flowers) kit.add(blob(0, 0.1, f.i), petals[f.i % 4], mat({ p: [f.x, groundAt(f.x, f.z) + 0.7, f.z], s: 0.7 }))
  for (const t of S.trees.filter((_, i) => !mobile || i % 2 === 0)) {
    const y = groundAt(t.x, t.z)
    if (t.kind === 'pine') pine(ctx, t.x, y, t.z, t.s, t.i)
    else if (t.kind === 'palm') palm(ctx, t.x, y, t.z, t.s, t.turn)
    else if (t.kind === 'acacia') acacia(ctx, t.x, y, t.z, t.s, t.turn, t.i)
    else round(ctx, t.x, y, t.z, t.s, t.turn, t.i)
    if (t.i % 5 === 0) bush(ctx, t.x + 4, y, t.z + 2, 0.8, t.i)
  }
  yield
  for (const h of S.houses) house(ctx, h.kind, h.x, groundAt(h.x, h.z), h.z, h.turn, h.s, h.tone)
  paperLandmark(ctx, L.landmark.kind, L.landmark.x, groundAt(L.landmark.x, L.landmark.z), L.landmark.z)
  for (const t of L.towns.slice(0, 2)) campfire(ctx, t.x + 6, groundAt(t.x + 6, t.z - 6), t.z - 6)
  group.add(new Mesh(own(kit.geometry()), lam({ emissiveIntensity: 0.1 })))
  group.add(new Mesh(own(shade.geometry()), own(new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.26, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide }))))

  yield
  // ---- birds and clouds, the same rigs and cards as Kanto
  const birdEnv = { own, mat: () => lam({ emissiveIntensity: 0.3 }) as Material }
  const birds = Array.from({ length: mobile ? 2 : 6 }, (_, i) => {
    const g = makeBird(birdEnv)
    g.scale.setScalar(5.5 + (i % 3) * 0.8)
    group.add(g)
    return { g, a: (i / 6) * TAU + (i % 2) * 0.35, r: 80 + (i % 4) * 22, h: 52 + (i % 3) * 9, w: 0.1 + (i % 3) * 0.018, ph: i * 1.9 }
  })
  const card = own(paperCloud()), stack = own(paperCloudStack(PAPER_SKY.cloud, PAPER_SKY.cloudShade)), edges = own(new EdgesGeometry(card, 28))
  const line = own(new LineBasicMaterial({ color: '#d5c5a6', transparent: true, opacity: 0.52 })), cloudMat = own(new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }))
  const clouds = Array.from({ length: 9 }, (_, i) => {
    const g = new Mesh(stack, cloudMat)
    g.add(new LineSegments(edges, line))
    g.scale.setScalar(16 + (i % 3) * 5); group.add(g)
    return { g, a: (i / 9) * TAU + 0.4, r: 210 + (i % 3) * 50, y: -30 - (i % 4) * 10 + (i === 3 ? 90 : 0), sp: 0.01 + i * 0.002 }
  })

  const zones: Island['zones'] = {}
  for (const z of L.zones) zones[z.id] = { x: z.x, y: z.kind === 'sea' || z.kind === 'lake' ? 0.3 : groundAt(z.x, z.z) + 0.35, z: z.z, r: z.r, kind: z.kind }
  const towns = L.towns.map((t) => ({ id: t.id, name: t.name, gym: t.gym, x: t.x, y: groundAt(t.x, t.z), z: t.z }))

  return {
    ...base,
    hit: [ocean.hitSurface],
    zones,
    towns,
    layout: { towns: L.towns, zones: L.zones, routes: L.routes, landmark: L.landmark },
    groundAt,
    isLand: (x: number, z: number) => c.heightAt(x, z) > 0.2,
    keepOnLand: c.settle,
    update(dt: number, t: number, focus: number, yaw = 0) {
      base.update(dt, reduced ? 0 : t, focus)
      hideOld()
      const animT = reduced ? 0 : t
      ocean.update(animT)
      for (const b of birds) {
        const a = b.a + animT * b.w
        b.g.position.set(Math.cos(a) * b.r, b.h + (reduced ? 0 : Math.sin(t * 0.3 + b.ph) * 6), Math.sin(a) * b.r)
        b.g.rotation.set(0.28, -(a + Math.PI / 2), 0, 'YXZ')
        b.g.position.y += animateBird(b.g, animT, b.ph).bob * 5
      }
      for (const cl of clouds) {
        const a = cl.a + animT * cl.sp
        cl.g.position.set(Math.cos(a) * cl.r, cl.y, Math.sin(a) * cl.r)
        cl.g.visible = behindIsland(cl.g.position.x, cl.g.position.z, yaw, 60)
      }
    },
    dispose() {
      base.dispose()
      group.removeFromParent()
      for (const d of owned) d.dispose()
    },
  } as Island
}
