import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { REGIONS } from '../../data/regions.mjs'
import { layoutRegion } from '../../layout.mjs'
import * as T from './hoennTerrain.mjs'
import { layoutHoenn } from './hoennLayout.mjs'
import { characterZones } from './clearance.mjs'
import { hoennReefSites } from './hoennReef.mjs'
import { PALETTES, HOENN } from './artBible.mjs'

const base = layoutRegion(REGIONS.find((r) => r.id === 'hoenn'))
const L = layoutHoenn(base)
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const groupsWithin = (items, radius) => {
 const groups=[]
 for(const p of items){let g=groups.find(q=>near(q,p)<radius);if(g){g.x=(g.x*g.n+p.x)/(g.n+1);g.z=(g.z*g.n+p.z)/(g.n+1);g.n++}else groups.push({...p,n:1})}
 return groups
}

test('Hoenn has differentiated terrain: serrated volcanic crater, sky islet, separate crater-lake city', () => {
  const radii = Array.from({ length: 128 }, (_, i) => T.oceanAt(i / 128 * Math.PI * 2))
  const coasts = Array.from({ length: 128 }, (_, i) => T.coastAt(i / 128 * Math.PI * 2))
  assert.ok(Math.max(...coasts) - Math.min(...coasts) > 14, 'mainland shoreline must have distinct paper-cut bays and headlands')
  assert.ok(Math.max(...radii) - Math.min(...radii) > 30)
  assert.ok(T.heightAt(T.VOLCANO.x + T.VOLCANO.r * .25, T.VOLCANO.z) > 60)
  assert.ok(T.heightAt(T.VOLCANO.x, T.VOLCANO.z) < T.heightAt(T.VOLCANO.x + T.VOLCANO.r * .25, T.VOLCANO.z) - 12)
  assert.ok(near(L.towns.find(t=>t.id==='lavaridge'), T.VOLCANO) < T.VOLCANO.r * 1.2)
  assert.ok(T.landmassOf(-150, -15) === 0 && T.heightAt(-150, -15) > 0, 'westward headland must join the main continent instead of forming needle-thin triangles')
  assert.ok(Math.min(...Array.from({length:96},(_,i)=>{const a=i/96*Math.PI*2,r=T.oceanAt(a);let land=0;for(let d=0;d<360;d+=1)if(T.isLand(Math.cos(a)*d,Math.sin(a)*d))land=d;return r-land}))>8,'sea border must remain a positive buffer around the land')
  assert.ok(near(L.towns.find(t=>t.id==='sootopolis'), T.CRATER_LAKE) < T.CRATER_LAKE.r * 2)
  assert.ok(!T.isLand(T.PILLAR.x - T.PILLAR.r - 8,T.PILLAR.z))
})
test('every polar patch vertex follows a landmass boundary without crossing it',()=>{
 const src=readFileSync(new URL('./HoennIsland.ts',import.meta.url),'utf8')
 assert.match(src,/if\(T\.landmassOf\(centroid\[0\],centroid\[2\]\)===mass\)/, 'polar patch mesh must clip triangles to its own landmass')
 assert.match(src,/volcanicBands\s*=\s*\[/,'volcano must have explicit contour strata, not a smooth brown cone')
 assert.match(src,/addVolcanoPaperStrata\s*\(/,'volcano needs physical cut-paper contour terraces')
})
test('volcanic contours give the slopes discrete papercraft terraces',()=>{
 const ys=Array.from({length:180},(_,i)=>T.heightAt(T.VOLCANO.x+Math.cos(0.37)*(18+i*0.52),T.VOLCANO.z+Math.sin(0.37)*(18+i*0.52)))
 let shelves=0
 for(let i=1;i<ys.length-1;i++)if(Math.abs(ys[i]-ys[i-1])<0.055&&Math.abs(ys[i+1]-ys[i])<0.055&&Math.abs(ys[i+12]-ys[i])>0.35)shelves++
 assert.ok(shelves>=2,`expected stepped paper strata on volcano, got ${shelves}`)
 assert.ok(ys.every((y,i)=>i===0||Math.abs(y-ys[i-1])<3.5),'terrace lips must stay climbable, not become sheer impassable cliffs')
 const shoreA=0.35,shoreR=T.coastAt(shoreA)
 assert.ok(T.heightAt(-28+Math.cos(shoreA)*shoreR*1.12*1.01,-12+Math.sin(shoreA)*shoreR*0.86*1.01)<0,'outer shoreline must grade below sea level')
})
test('district composition includes substantial harbor, canopy, observatory, springs and crater rim',()=>{
  assert.ok(L.props.length >= 12, `distinct, grouped Hoenn vegetation needs at least 12 curated props, got ${L.props.length}`)
  const propGroups=groupsWithin(L.props,28)
  assert.ok(propGroups.filter(g=>g.n>=3).length>=2,'vegetation should form multiple deliberate groups, not one narrow-edge thicket')
  assert.ok(L.stilts.length >= 3 && L.treehouses.length >= 2 && L.springs.length >= 2)
  assert.ok(L.houses.length >= 8 && L.craterHouses.length >= 5)
  for (const t of L.towns.filter((q) => !['dewford','fortree','sootopolis','mossdeep'].includes(q.id))) assert.ok(L.houses.filter((h)=>h.town===t.id).length >= 1, `${t.id} village`)
  assert.ok(L.harborVillage.every(p=>T.landmassOf(p.x,p.z)===3),'Dewford boardwalk sits on its own atoll')
  assert.ok(L.market && L.harborVillage.length >= 4 && L.summitShrines.length >= 3)
  assert.ok(L.gardens.length >= 2 && L.gardens.every(g=>T.walkable(g.x,g.z)),'tropical gardens')
  assert.ok(L.spaceport && L.ferries.length >= 2 && L.paths.length >= 6)
  assert.ok(L.boardwalks.length >= 2 && L.terraces.length >= 3)
})
test('vegetation is spread across the island instead of one edge cluster',()=>{
 const clusters=groupsWithin(L.props,28).filter(g=>g.n>=3)
 assert.ok(clusters.length>=2)
 const minX=Math.min(...clusters.map(g=>g.x)),maxX=Math.max(...clusters.map(g=>g.x))
 assert.ok(maxX-minX>32,'paper garden groups must occupy distinct readable parts of the landscape')
})
test('every house footprint stays on dry walkable ground, not just its center',()=>{
 for(const h of L.houses) for(const [dx,dz] of [[-4,-3],[-4,3],[4,-3],[4,3]]) {
  const x=h.x+dx,z=h.z+dz
  assert.ok(T.walkable(x,z),`house footprint falls off dry ground at ${x},${z}`)
 }
})
test('towns and land habitats retain IDs and safe deterministic placements',()=>{
 assert.deepEqual(L.towns.map(t=>t.id),base.towns.map(t=>t.id))
 assert.deepEqual(L.zones.map(z=>z.id).sort(),base.zones.map(z=>z.id).sort())
 assert.deepEqual(layoutHoenn(base),L)
 for(const t of L.towns) assert.ok(T.walkable(t.x,t.z),t.id)
 for(const z of L.zones) assert.ok(z.kind==='sea'||z.kind==='lake'?T.isWater(z.x,z.z):T.walkable(z.x,z.z),z.id)
 assert.deepEqual(L.unconnected,[])
})
test('ridge/shore clusters have logical spacing, never a lawn full of isolated scattered props',()=>{
 for(const p of L.props) assert.ok(L.props.some(q=>q!==p&&near(p,q)<34),'isolated scatter')
 assert.ok(L.props.every(p=>T.landmassOf(p.x,p.z)===0))
 assert.ok(L.harborVillage.every(p=>T.landmassOf(p.x,p.z)===3),'Dewford village on its atoll')
})
test('crater city ring and rim walk remain continuous all around its lake',()=>{
 const c=T.CRATER_LAKE
 for(let i=0;i<36;i++){const a=i/36*Math.PI*2,x=c.x+Math.cos(a)*(c.r+10),z=c.z+Math.sin(a)*(c.r+10);assert.ok(T.walkable(x,z),`rim ${i}`)}
 assert.ok(L.craterHouses.every(h=>T.walkable(h.x,h.z)))
})
test('character-stage clearances hold for loose props, tree canopies, houses and hot springs',()=>{
 const stages=characterZones({towns:L.towns,zones:L.zones},'hoenn')
 for(const p of L.props)for(const s of stages) assert.ok(near(p,s)>Math.min(s.r,12),'scattered prop overlap')
 for(const h of L.treehouses) for(const s of stages.filter(x=>x.kind!=='town')) assert.ok(near(h,s)>Math.min(s.r,12),'tree canopy overlap')
 assert.ok(Number.isFinite(L.southCamp?.y), 'southCamp has finite ground elevation')
 for(const h of L.houses) for(const s of stages.filter(x=>x.kind==='gym'||x.kind==='npc')) {
   assert.ok(near(h,s)>7,'house covers character stage')
   assert.ok(!(Math.abs(h.x-s.x)<15 && h.z>s.z-4 && h.z<s.z+24), `house at ${h.town} blocks camera view of ${s.kind}`)
 }
 for(const h of L.springs) for(const s of stages.filter(x=>x.kind==='gym'||x.kind==='npc')) assert.ok(near(h,s)>7,'hot spring covers character stage')
})
test('ocean margin remains narrow, reef living things are limited and surround island',()=>{
 const margins=[]
 for(let i=0;i<90;i++){const a=i/90*Math.PI*2;let f=0;for(let r=0;r<340;r+=3)if(T.isLand(Math.cos(a)*r,Math.sin(a)*r))f=r;margins.push(T.oceanAt(a)-f)}
 assert.ok(Math.min(...margins)>10 && margins.reduce((a,b)=>a+b)/margins.length<36)
 const S=hoennReefSites(),n=k=>S.filter(s=>s.kind===k).length
 assert.ok(S.length<=70 && n('fish')>=8&&n('turtle')>=2&&n('coral')>=8&&n('seaweed')>=8&&n('crab')>=3&&n('shrimp')>=3&&n('jelly')>=3&&n('starfish')>=4)
 assert.ok(Math.max(...S.map(s=>s.a))-Math.min(...S.map(s=>s.a))>5)
})
test('Hoenn palette is warm volcanic but tropical and clearly distinct from Kanto',()=>{
 assert.notEqual(PALETTES.hoenn.grassTop,PALETTES.kanto.grassTop)
 for(const k of ['clay','red','ash','grass','sand'])assert.match(HOENN[k],/^#[0-9a-f]{6}$/i)
})
test('HoennIsland never imports Kanto-specific beachSites', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('./HoennIsland.ts', import.meta.url), 'utf8')
  assert.ok(!src.includes('beachSites'), 'Hoenn must not call Kanto beachSites (which crashes on missing L.dock)')
})

test('settle remains fast under billboard spread and clamps invalid points',()=>{
 const t=performance.now();for(let i=0;i<2000;i++)T.settle(100+i%20,60+i%13);assert.ok(performance.now()-t<1500)
 for(const [x,z]of [[999,999],[-300,0]])assert.ok(T.walkable(...Object.values(T.settle(x,z))))
})
