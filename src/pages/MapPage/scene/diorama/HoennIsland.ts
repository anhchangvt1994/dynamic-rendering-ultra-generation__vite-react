import { BufferGeometry, Float32BufferAttribute, Color, DoubleSide, Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, CircleGeometry, BackSide, FrontSide } from 'three'
import type { Island } from '../Island'
import * as T from './hoennTerrain.mjs'
import { layoutHoenn } from './hoennLayout.mjs'
import { Kit, ball, box, cyl, blob, mat } from './kit'
import { house, palm, round, bush, boat, dock } from './builders'
import { skyPillar, basalt } from './hoennLandmarks'
import { stiltHouse, treeHouse, spaceCentre, hotSpring, craterRim, tropicalGarden, boardwalkStrip } from './hoennDistricts'
import { oceanLife } from './oceanLife'
import { hoennReefSites } from './hoennReef.mjs'
import { HOENN } from './artBible.mjs'
import { paperMaterial } from './paper.mjs'
import { paperTone } from './paperTone.mjs'
import { beachedBoat, fishingNet, campfire, raft } from './beachProps'
import { createWeather } from '../Weather'

type Layout = NonNullable<Island['layout']>
/** The whole diorama is drawn this much larger than the data, so the island fills the frame like Kanto's. */
const SCALE = 1.2
/** the ocean's bounding box is centred on the island origin so it frames like Kanto's */
const OX = -17 * SCALE, OZ = 26 * SCALE

export function createHoennIsland(base: Island, layout: Layout, opts: { reduced?: boolean } = {}): Island {
  const L = layoutHoenn(layout), root = new Group(), world = new Group(), old = [...base.inner.children]
  world.scale.setScalar(SCALE); world.position.set(OX, 0, OZ); root.add(world)
  const owned: { dispose(): void }[] = []
  const own = <X extends { dispose(): void }>(x: X) => { owned.push(x); return x }
  const lam = (o: Record<string, unknown> = {}) => own(paperMaterial(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, emissive: '#ffe8c8', emissiveIntensity: 0.08, ...o })))
  const basic = (o: Record<string, unknown>) => own(new MeshBasicMaterial(o))
  const mesh = (tri: number[][][], paint: (x: number, y: number, z: number) => string, material: any = lam()) => {
    const pos: number[] = [], col: number[] = []
    for (const t of tri) { const c = t.reduce((a, p) => a.map((v, i) => v + p[i] / 3), [0, 0, 0]); const k = new Color(paperTone(paint(c[0], c[1], c[2]))); for (const p of t) { pos.push(...p); col.push(k.r, k.g, k.b) } }
    const g = own(new BufferGeometry()); g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3)); g.computeVertexNormals()
    const m = new Mesh(g, material); world.add(m); return m
  }
  const ang = (x: number, z: number, cx: number, cz: number) => Math.atan2(z - cz, x - cx)

  // ---- land: polar patches that hug each shoreline
  const tris: number[][][] = []
  const appendLandPatch=(cx:number,cz:number,rx:number,rz:number,radius:(a:number)=>number,mass:number,rings=56,segs=160)=>{
    const point=(r:number,i:number)=>{const a=i/segs*Math.PI*2,rr=radius(a)*r/rings,x=cx+Math.cos(a)*rr*rx,z=cz+Math.sin(a)*rr*rz;return [x,T.heightAt(x,z),z]}
    const append=(tri:number[][])=>{const centroid=tri.reduce((p,q)=>[p[0]+q[0]/3,p[1]+q[1]/3,p[2]+q[2]/3],[0,0,0]);if(T.landmassOf(centroid[0],centroid[2])===mass)tris.push(tri)}
    for(let r=0;r<rings;r++)for(let i=0;i<segs;i++){const a=point(r,i),b=point(r+1,i),c=point(r,i+1),d=point(r+1,i+1);if(r)append([a,c,b]);append([b,c,d])}
  }
  const patch = (cx: number, cz: number, rx: number, rz: number, rad: (a: number) => number, rings = 56, segs = 160) => {
    const p = (r: number, i: number) => { const a = (i % segs) / segs * Math.PI * 2, rr = rad(a) * r / rings, x = cx + Math.cos(a) * rr * rx, z = cz + Math.sin(a) * rr * rz; return [x, T.heightAt(x, z), z] }
    for (let r = 0; r < rings; r++) for (let i = 0; i < segs; i++) { const a = p(r, i), b = p(r + 1, i), c = p(r, i + 1), d = p(r + 1, i + 1); if (r) tris.push([a, c, b]); tris.push([b, c, d]) }
  }
  appendLandPatch(-28,-12,1.12,0.86,(a)=>T.coastAt(a-Math.atan2(-12,-28)),0,72,192)
  appendLandPatch(T.PILLAR.x,T.PILLAR.z,1,1,()=>T.PILLAR.r*0.995,1,14,72)
  appendLandPatch(T.MOSSDEEP.x,T.MOSSDEEP.z,1,1,()=>T.MOSSDEEP.r*0.995,2,14,72)
  appendLandPatch(T.DEWFORD.x,T.DEWFORD.z,1,1,()=>T.DEWFORD.r*0.995,3,14,72)
  appendLandPatch(T.CRATER_LAKE.x,T.CRATER_LAKE.z,1,1,()=>T.CRATER_LAKE.rim*0.995,4,22,96)
  const flute = (x: number, z: number) => Math.sin(ang(x, z, T.VOLCANO.x, T.VOLCANO.z) * 7) > 0
  const volcanicBands = [11,17,24,32,41,51,62,73].map((h,i)=>({height:h,color:i%2?'#bd6c49':'#d18b5f'}))
  const addVolcanoPaperStrata=(kit:Kit)=>{
    for(const h of [11,17,24,32,41,51,62,73]){
      const t=Math.pow(Math.max(0,(h-2.5)/82),1/0.92),r=T.VOLCANO.r*(1-t)
      if(r<14)continue
      const upper=r-0.42
      const points=Array.from({length:193},(_,i)=>{const a=i/192*Math.PI*2,flute=1+0.055*Math.sin(a*7)+0.028*Math.cos(a*11),rr=upper/flute;return [T.VOLCANO.x+Math.cos(a)*rr,T.heightAt(T.VOLCANO.x+Math.cos(a)*rr,T.VOLCANO.z+Math.sin(a)*rr)+0.18,T.VOLCANO.z+Math.sin(a)*rr] as [number,number,number]})
      for(let i=0;i<192;i++){
        const a=points[i],b=points[i+1],c=[b[0],b[1]-0.62,b[2]] as [number,number,number],d=[a[0],a[1]-0.62,a[2]] as [number,number,number]
        kit.add(box(),i%2?'#c77a55':'#dfa275',mat({p:[(a[0]+b[0])/2,(a[1]+b[1]+c[1]+d[1])/4,(a[2]+b[2])/2],s:[Math.hypot(b[0]-a[0],b[2]-a[2]),0.58,0.72],r:[0,-Math.atan2(b[0]-a[0],b[2]-a[2]),0]}),{top:'#edc39b',tint:0.02})
      }
    }
  }
  mesh(tris, (x, y, z) => {
    const m = T.landmassOf(x, z)
    if (m === 4) { const d = Math.hypot(x - T.CRATER_LAKE.x, z - T.CRATER_LAKE.z); return d < T.CRATER_LAKE.r ? HOENN.spring : y > 16 ? '#c98a60' : y > 5 ? '#4ee07c' : HOENN.sand }
    if (m > 0) return y > 8 ? '#ffb070' : y > 4.5 ? '#43dd78' : HOENN.sand
    const d = Math.hypot(x - T.VOLCANO.x, z - T.VOLCANO.z)
    const aa = ang(x, z, T.VOLCANO.x, T.VOLCANO.z)
    if (d < 10) return '#3e2530'
    if (d < 19) return '#8f3e35'
    if (y > 28 && d < T.VOLCANO.r * 0.63 && Math.sin(aa * 5 + 0.45) > -0.1) return '#e85a32'
    if (y > 18 && Math.sin(aa * 5 + 0.45) > -0.1) return '#e99456'
    for (const band of volcanicBands) if (Math.abs(y-band.height)<0.42) return band.color
    const g = Math.min(1, Math.max(0, (y - 14) / 70)), ridge = flute(x, z) ? -0.05 : 0.05
    const treeLine = 19 + 4 * Math.sin(aa * 4 + 0.5)
    if (y > 14) return y < treeLine ? '#28cf64' : new Color('#ffb070').lerp(new Color('#c9442f'), Math.min(1, Math.max(0, g + ridge))).getStyle()
    const inl = Math.hypot((x + 28) / 1.12, (z + 12) / 0.86) / T.coastAt(ang(x, z, -28, -12))
    if (inl > 0.97 || y < 3.6) return HOENN.sand
    return Math.sin(x * 0.05) * Math.cos(z * 0.06) > -0.2 ? HOENN.grass : '#8cf06a'
  }, lam())

  // ---- clear sea block: surface, one wall gradient, sand seabed
  const R = (a: number) => T.oceanAt(a)
  const seaTris: number[][][] = []
  for (let r = 0; r < 26; r++) for (let i = 0; i < 160; i++) {
    const p = (j: number, u: number) => { const a = j / 160 * Math.PI * 2; return [Math.cos(a) * R(a) * u, 0, Math.sin(a) * R(a) * u] }
    const a = p(i, r / 26), b = p(i + 1, r / 26), c = p(i, (r + 1) / 26), d = p(i + 1, (r + 1) / 26)
    if (r) seaTris.push([a, b, c]); seaTris.push([b, d, c])
  }
  mesh(seaTris, (x, _y, z) => { const u = Math.hypot(x, z) / R(Math.atan2(z, x)); return new Color('#46f0c8').lerp(new Color('#0a7be8'), Math.min(1, Math.max(0, (u - 0.5) / 0.4))).getStyle() }, basic({ vertexColors: true }))
  const wp: number[] = [], wc: number[] = [], wi: number[] = [], ROWS = 6, SEG = 160
  for (let row = 0; row <= ROWS; row++) for (let i = 0; i < SEG; i++) { const a = i / SEG * Math.PI * 2, c = new Color(HOENN.sea).lerp(new Color(HOENN.seaDeep), row / ROWS); wp.push(Math.cos(a) * R(a), -row / ROWS * T.DEPTH, Math.sin(a) * R(a)); wc.push(c.r, c.g, c.b) }
  for (let row = 0; row < ROWS; row++) for (let i = 0; i < SEG; i++) { const n = (i + 1) % SEG, p = row * SEG, q = (row + 1) * SEG; wi.push(p + i, q + i, p + n, p + n, q + i, q + n) }
  const wg = own(new BufferGeometry()); wg.setAttribute('position', new Float32BufferAttribute(wp, 3)); wg.setAttribute('color', new Float32BufferAttribute(wc, 3)); wg.setIndex(wi)
  for (const [side, op, ord] of [[BackSide, 0.78, 2], [FrontSide, 0.34, 4]] as const) { const m = new Mesh(wg, basic({ vertexColors: true, transparent: true, opacity: op, side, depthWrite: false })); m.renderOrder = ord; world.add(m) }
  mesh(seaTris.map((t) => t.map((p) => [p[0], -T.DEPTH + 0.5, p[2]])), () => '#3fc4d4', basic({ color: '#3fc4d4', side: DoubleSide }))
  // islet and mainland roots reach down to the seabed so nothing floats
  const roots = new Kit()
  for (const i of [T.PILLAR, T.MOSSDEEP, T.DEWFORD, { x: T.CRATER_LAKE.x, z: T.CRATER_LAKE.z, r: T.CRATER_LAKE.rim }]) roots.add(cyl(i.r, i.r * 0.55, T.DEPTH - 2, 14), '#c47a52', mat({ p: [i.x, -T.DEPTH / 2 - 1, i.z] }), { top: '#f2b98a' })
  roots.add(cyl(128, 70, T.DEPTH - 2, 28), '#bf6f48', mat({ p: [-28, -T.DEPTH / 2 - 1, -12], s: [1.12, 1, 0.86] }), { top: '#f2b98a' })
  world.add(new Mesh(own(roots.geometry()), lam()))

  // ---- landmarks and districts
  const k = new Kit(), shade = new Kit(), ctx = { kit: k, shade }
  addVolcanoPaperStrata(k)
  const cells = new Map<string, number[][]>()
  for (const path of L.paths) for (const p of path.points) { const x = Math.round(p.x / 2) * 2, z = Math.round(p.z / 2) * 2, key = `${x}:${z}`; if (cells.has(key)) continue; const c = (dx: number, dz: number) => [x + dx, T.groundAt(x + dx, z + dz) + 0.14, z + dz]; cells.set(key, [c(-1, -1), c(-1, 1), c(1, 1), c(1, -1)]) }
  const pathTris: number[][][] = []
  for (const [a, b, c, d] of cells.values()) pathTris.push([a, b, c], [a, c, d])
  if (pathTris.length) mesh(pathTris, () => '#fff0c0', lam())
  basalt(k); skyPillar(k); craterRim(k); spaceCentre(k, L.spaceport.x, L.spaceport.z)
  // Hoenn-native harbor props & volcanic trail camp
  const harborLand = T.settle(T.DEWFORD.x - 10, T.DEWFORD.z + 6)
  beachedBoat(ctx, harborLand.x, T.groundAt(harborLand.x, harborLand.z), harborLand.z, 0.7)
  const netSpot = T.settle(T.DEWFORD.x + 12, T.DEWFORD.z - 6)
  fishingNet(ctx, netSpot.x, T.groundAt(netSpot.x, netSpot.z), netSpot.z, 0.3)
  raft(ctx, T.DEWFORD.x - 26, 0.35, T.DEWFORD.z + 24, 0.5)
  campfire(ctx, L.southCamp.x, L.southCamp.y, L.southCamp.z)
  boardwalkStrip(k, L.stilts)
  L.gardens.forEach((g: any) => tropicalGarden(k, g.x, g.y, g.z, g.turn))
  // Vibrant Mauville market stalls + striped umbrella + plaza rug
  for (let i = 0; i < L.market.tables.length; i++) {
    const q = L.market.tables[i]
    if (i % 2 === 1) continue
    k.add(box(), i === 2 ? '#ff5442' : '#ffcb38', mat({ p: [q.x, q.y + 3.2, q.z], s: [6.4, 0.4, 4.2] }), { top: i === 2 ? '#ff9a88' : '#ffe88e' })
    k.add(box(), '#a6653d', mat({ p: [q.x, q.y + 1.4, q.z], s: [5.4, 0.6, 2.8] }), { top: '#deb07e' })
    for (const dx of [-2.4, 2.4]) k.add(cyl(0.18, 0.22, 3.2, 5), '#f0c780', mat({ p: [q.x + dx, q.y + 1.6, q.z] }))
  }
  L.houses.forEach((h: any, i: number) => house(ctx, h.kind, h.x, T.groundAt(h.x, h.z), h.z, h.turn, ['rustboro','mauville','petalburg','littleroot','lavaridge'].includes(h.town) ? 1.12 : 0.92, i % 4))
  L.treehouses.forEach((h: any, i: number) => treeHouse(k, h.x, h.y, h.z, h.lift, h.turn, i))
  L.craterHouses.forEach((h: any, i: number) => house(ctx, h.kind, h.x, T.groundAt(h.x,h.z), h.z, h.turn, 0.72, i+1))
  L.stilts.forEach((s: any, i: number) => stiltHouse(k, s.x, s.z, s.turn, i))
  L.springs.forEach((s: any, i: number) => hotSpring(k, s.x, s.y, s.z, i))
  L.props.forEach((p: any, i: number) => {
    if (p.kind === 'round') round(ctx, p.x, p.y, p.z, p.s * 0.85, p.turn + i, i)
    else if (p.kind === 'bush') bush(ctx, p.x, p.y, p.z, p.s * 0.95, i)
    else palm(ctx, p.x, p.y, p.z, p.s * 0.68, p.turn + i)
  })
  L.ferries.forEach((f: any, i: number) => {
    const mx = (f.from.x + f.to.x) / 2, mz = (f.from.z + f.to.z) / 2
    boat(ctx, i % 2 ? 'sail' : 'row', mx, 0.4, mz, Math.atan2(f.to.x - f.from.x, f.to.z - f.from.z))
    const end = T.settle(f.to.x, f.to.z, true); dock(ctx, end.x, 0.6, end.z, 0.4)
  })
  world.add(new Mesh(own(k.geometry()), lam()))

  // ---- Hoenn's own reef, all around the island
  const reef = oceanLife({ sites: hoennReefSites(), radius: R, own, lam: lam as any, reduced: !!opts.reduced })
  world.add(reef.root)

  // ---- sea stacks with a palm and foam, and two sails, so the open water is not empty
  const stacks = new Kit()
  for (const [a0, u] of [[0.35, 0.78], [1.5, 0.8], [2.35, 0.8], [3.9, 0.8], [5.2, 0.82]] as const) {
    const x = Math.cos(a0) * R(a0) * u, z = Math.sin(a0) * R(a0) * u
    if (T.isLand(x, z)) continue
    stacks.add(blob(0, 0.3, 3), '#e0663f', mat({ p: [x, 1.4, z], s: [4.6, 3.6, 4] }), { top: '#ffb070' })
    stacks.add(blob(0, 0.3, 4), '#c24a30', mat({ p: [x + 3, 0.8, z + 1.5], s: [2.4, 2, 2.2] }), { top: '#ff9a62' })
    palm({ kit: stacks, shade: new Kit() }, x, 3.6, z, 0.55, a0)
    const ring = new Mesh(own(new CircleGeometry(7.5, 20)), basic({ color: '#ffffff', transparent: true, opacity: 0.7, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.14, z); world.add(ring)
  }
  boat({ kit: stacks, shade: new Kit() }, 'sail', Math.cos(0.9) * R(0.9) * 0.7, 0.4, Math.sin(0.9) * R(0.9) * 0.7, 0.4)
  boat({ kit: stacks, shade: new Kit() }, 'row', Math.cos(4.4) * R(4.4) * 0.72, 0.4, Math.sin(4.4) * R(4.4) * 0.72, 1.9)
  world.add(new Mesh(own(stacks.geometry()), lam()))

  // ---- life: steam, waves, rain, lava
  const lavaMat = basic({ color: '#ff6b1a' })
  const lava = new Mesh(own(new CircleGeometry(11, 40)), lavaMat); lava.rotation.x = -Math.PI / 2; lava.position.set(T.VOLCANO.x, T.heightAt(T.VOLCANO.x, T.VOLCANO.z) + 0.6, T.VOLCANO.z); world.add(lava)
  const marketGlow = new Mesh(own(new CircleGeometry(34, 28)), basic({color:'#ffd56b',transparent:true,opacity:0.12,depthWrite:false,side:DoubleSide}));marketGlow.rotation.x=-Math.PI/2;marketGlow.position.set(L.market.x,T.groundAt(L.market.x,L.market.z)+0.22,L.market.z);world.add(marketGlow)
  for(const p of L.springs){const haze=new Mesh(own(ball(8,6).clone()),basic({color:'#e1fff4',transparent:true,opacity:0.17,depthWrite:false}));haze.position.set(p.x,p.y+5,p.z);haze.scale.set(2.5,4,2.5);world.add(haze)}
  const steam = Array.from({ length: 3 }, () => { const m = new Mesh(own(ball(8, 6).clone()), basic({ color: '#ffe6d0', transparent: true, opacity: 0.23, depthWrite: false })); world.add(m); return m })
  const waveMat = basic({ color: '#e8fffb', transparent: true, opacity: 0.55, depthWrite: false })
  const waves = Array.from({ length: 34 }, (_, i) => { const a = i / 34 * Math.PI * 2, r = R(a) - 6 - (i % 3) * 3; const m = new Mesh(own(new CircleGeometry(1, 6)), waveMat); m.rotation.x = -Math.PI / 2; m.position.set(Math.cos(a) * r, 0.2, Math.sin(a) * r); m.scale.set(2.8, 0.8, 1); world.add(m); return m })
  const wxTime = { value: 0 }, wxAmount = { value: 0 }, wxScale = { value: 1 }
  const rain = createWeather(['rain'], { T: 240, time: wxTime, amt: wxAmount, k: wxScale, kl: wxScale, lm: new Group(), seed: 351 })
  world.add(rain.group)
  const hide = () => old.forEach((o) => { o.visible = false }); hide(); base.inner.add(root)

  const zones: Island['zones'] = {}
  for (const z of L.zones) zones[z.id] = { ...z, x: z.x * SCALE + OX, z: z.z * SCALE + OZ, r: z.r * SCALE, y: (z.kind === 'sea' || z.kind === 'lake' ? 0.2 : T.groundAt(z.x, z.z)) * SCALE }
  const towns = L.towns.map((t: any) => ({ ...t, x: t.x * SCALE + OX, z: t.z * SCALE + OZ, y: T.groundAt(t.x, t.z) * SCALE }))
  void waves
  return {
    ...base, zones, towns, layout: { ...(L as any), towns: towns, zones: Object.values(zones) } as Layout,
    groundAt: (x: number, z: number) => T.groundAt((x - OX) / SCALE, (z - OZ) / SCALE) * SCALE,
    isLand: (x: number, z: number) => T.isLand((x - OX) / SCALE, (z - OZ) / SCALE),
    keepOnLand: (x: number, z: number, water = false) => { const p = T.settle((x - OX) / SCALE, (z - OZ) / SCALE, water); return { x: p.x * SCALE + OX, z: p.z * SCALE + OZ } },
    update(dt, t, focus) {
      base.update(dt, opts.reduced ? 0 : t, focus); hide()
      const time = opts.reduced ? 0 : t
      wxTime.value = time; wxScale.value = base.root.scale.x * SCALE; wxAmount.value = opts.reduced ? 0 : Math.max(0, Math.sin(time / 30) - 0.35) * focus
      rain.group.visible = wxAmount.value > 0.01; rain.update(dt, time); reef.update(time)
      steam.forEach((m, i) => { const u = (time * 0.14 + i / 6) % 1; m.visible = focus > 0.03 && !opts.reduced; m.position.set(T.VOLCANO.x + Math.sin(i * 2) * u * 5, 84 + u * 16, T.VOLCANO.z); m.scale.setScalar(1.6 + u * 2.6); (m.material as MeshBasicMaterial).opacity = (1 - u) * 0.34 })
      lavaMat.color.setHSL(0.045 + (opts.reduced ? 0 : Math.sin(time * 1.5) * 0.01), 1, 0.55); waveMat.opacity = opts.reduced ? 0.55 : 0.4 + Math.sin(time) * 0.15
    },
    dispose() { rain.dispose(); root.removeFromParent(); for (const d of owned) d.dispose(); base.dispose() },
  }
}
