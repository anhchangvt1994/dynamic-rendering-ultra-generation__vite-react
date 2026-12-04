import * as T from './hoennTerrain.mjs'
import { hashSeed, makeRng } from '../../rng.mjs'
import { characterZones } from './clearance.mjs'
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const ANCHOR={littleroot:[-70,62],rustboro:[-96,8],petalburg:[-18,56],mauville:[30,22],fortree:[58,-34],lavaridge:[-52,13],dewford:[-102,82],mossdeep:[104,-64],sootopolis:[20,-86],league:[160,30]}
const DRY_FOOTPRINT=[[-4,-3],[-4,3],[4,-3],[4,3]]
const dryFootprint=(x,z)=>DRY_FOOTPRINT.every(([dx,dz])=>T.walkable(x+dx,z+dz))
const D=(id,L)=>L.towns.find(t=>t.id===id)
export function layoutHoenn(base){
 const rng=makeRng(hashSeed('hoenn','district-layout-v4'))
 const towns=base.towns.map(t=>({...t,...T.settle(...(ANCHOR[t.id]??[-20,40]))}))
 const dew=D('dewford',{towns}),fort=D('fortree',{towns}),moss=D('mossdeep',{towns}),lava=D('lavaridge',{towns}),soot=D('sootopolis',{towns})
 const zones=[]
 for(const z of base.zones){let p
  if(z.kind==='lake')p=z.id==='lake-1'?{x:T.CRATER_LAKE.x,z:T.CRATER_LAKE.z}:T.LAKES[0]
  else if(z.kind==='sea')p=T.settle(...[[70,112],[-20,128],[188,-10],[-170,20]][zones.filter(q=>q.kind==='sea').length%4],true)
  else{for(let i=0;i<3000&&!p;i++){const x=rng()*330-190,zz=rng()*250-140;if(!T.walkable(x,zz)||T.landmassOf(x,zz)!==0)continue;const h=T.heightAt(x,zz);if(z.kind==='mountain'?h<16:h>18)continue;const q={x,z:zz};if(towns.some(t=>dist(t,q)<22)||zones.some(v=>v.kind!=='sea'&&dist(v,q)<v.r+z.r+3))continue;p=q}p??=T.settle(-10,40)}
  zones.push({...z,x:p.x,z:p.z})
 }
 const stages=characterZones({towns,zones},'hoenn').map(s=>({...s,r:Math.max(s.r,16)+8}))
 const sample=(c,n,r0,r1,ok,make)=>{const out=[];for(let i=0;i<n*220&&out.length<n;i++){const a=i*2.399,r=r0+((i*7)%13)/13*(r1-r0),p={x:c.x+Math.cos(a)*r,z:c.z+Math.sin(a)*r};if(ok(p)&&out.every(q=>dist(q,p)>9))out.push(make(p,out.length))}return out}
 // Stylistic districts are deliberate anchor groups, not generic scatter.
 const stiltRings=Array.from({length:12},(_,i)=>{const a=i*Math.PI/6,r=12+i%3*3;const p={x:dew.x+Math.cos(a)*r,z:dew.z+Math.sin(a)*r};return T.landmassOf(p.x,p.z)===3?{...p,turn:a}:null}).filter(Boolean)
 const stilts=stiltRings.slice(0,4)
 const treehouses=sample(fort,4,42,68,p=>T.walkable(p.x,p.z)&&T.heightAt(p.x,p.z)<18&&stages.filter(s=>['grass','route','mountain','cave'].includes(s.kind)).every(s=>dist(p,s)>s.r+15)&&towns.filter(t=>t.id!=='fortree').every(t=>dist(p,t)>32),(p,i)=>({...p,y:T.groundAt(p.x,p.z),turn:Math.atan2(fort.x-p.x,fort.z-p.z),lift:8+(i%3)*3}))
 const spaceport=T.settle(moss.x+8,moss.z+8)
 const springCenters=[{x:-28,z:30},{x:-16,z:33},{x:-24,z:42}]
 const springs=springCenters.map((p,i)=>({...p,y:T.groundAt(p.x,p.z),i}))
 const houses=[]
 for(const [ti,t] of towns.entries()){
  if(['dewford','fortree','sootopolis'].includes(t.id))continue
  const count=['rustboro','mauville','petalburg','littleroot','lavaridge'].includes(t.id)?2:1
  for(let j=0;j<count;j++)for(let q=0;q<160;q++){
   const a=j/count*Math.PI*2+q*.13+ti*.4,r=15+(q%5)*1.4,p={x:t.x+Math.cos(a)*r,z:t.z+Math.sin(a)*r}
   if(!T.walkable(p.x,p.z)||!dryFootprint(p.x,p.z)||Math.abs(T.heightAt(p.x,p.z)-T.heightAt(t.x,t.z))>5||houses.some(h=>dist(h,p)<12)||stages.some(s=>s.kind!=='town'&&dist(s,p)<s.r*.55)||stages.some(s=>(s.kind==='gym'||s.kind==='npc')&&Math.abs(p.x-s.x)<16&&p.z>s.z-5&&p.z<s.z+25)||dist(p,spaceport)<18)continue
   houses.push({...p,turn:Math.atan2(t.x-p.x,t.z-p.z),kind:(ti+j)%3===0?'thatch':(ti+j)%2?'tudor':'manor',town:t.id});break
  }
 }
 // Sootopolis is a crescent village on the *continuous walkable inner crater rim*, with the lake visible at its centre.
 const craterHouses=[]
 for(const a of [3.3,3.5,3.7,3.9,4.1,4.3,4.5,4.7,4.9,5.1,5.3,5.5,5.7,5.9]){
  for(const r of [T.CRATER_LAKE.r+10,T.CRATER_LAKE.r+12,T.CRATER_LAKE.r+14]){
   const x=T.CRATER_LAKE.x+Math.cos(a)*r,z=T.CRATER_LAKE.z+Math.sin(a)*r
   if(!T.walkable(x,z)||!dryFootprint(x,z)||houses.some(h=>dist(h,{x,z})<12)||craterHouses.some(h=>dist(h,{x,z})<12))continue
   craterHouses.push({x,z,turn:Math.atan2(soot.x-x,soot.z-z),kind:craterHouses.length%3?'manor':'thatch'});break
  }
 }
 const props=[]
 const vegetation=[]
 for(const [cx,cz,count,spread] of [[-158,-44,9,8],[-170,-16,9,8],[-138,-16,9,8],[-2,-8,9,8],[-170,16,9,8],[-34,-76,8,8],[114,12,8,8],[26,-24,7,7]]){
  const cluster=[]
  for(let i=0;i<count;i++){
   const a=i*2.399,rad=2+(i%4)/4*spread,p={x:cx+Math.cos(a)*rad,z:cz+Math.sin(a)*rad}
   if(vegetation.some(q=>dist(q,p)<28)||T.landmassOf(p.x,p.z)!==0||!T.walkable(p.x,p.z)||T.heightAt(p.x,p.z)>14||stages.some(s=>dist(s,p)<s.r+6)||houses.some(h=>dist(h,p)<12)||cluster.some(q=>dist(q,p)<1.6))continue
   cluster.push({x:p.x,z:p.z,y:T.groundAt(p.x,p.z),s:0.85+(i%3)*0.12,turn:a,kind:['palm','round','bush','palm'][i%4]})
  }
  if(cluster.length>=2)vegetation.push(...cluster)
 }
 props.push(...vegetation)
 const clusteredProps=props
 const gardens=[]
 for(const [gx,gz,turn] of [[-42,68,0.15],[62,18,0.4],[-84,48,-0.25],[-106,46,0.3]]){
  const gp=T.settle(gx,gz);if(T.walkable(gp.x,gp.z)&&stages.every(q=>dist(q,gp)>Math.min(q.r,10)+2)&&houses.every(h=>dist(h,gp)>10)&&gardens.length<3)gardens.push({x:gp.x,z:gp.z,y:T.groundAt(gp.x,gp.z),turn})
 }
 const nodes=new Map()
 for(let x=-210;x<=210;x+=2)for(let z=-190;z<=180;z+=2)if(T.walkable(x,z)&&[...houses,...craterHouses].every(h=>dist(h,{x,z})>7))nodes.set(`${x}:${z}`,{x,z,y:T.groundAt(x,z),key:`${x}:${z}`})
 const nearest=p=>{let best,min=Infinity;for(const q of nodes.values()){if(T.landmassOf(q.x,q.z)!==T.landmassOf(p.x,p.z))continue;const d=dist(p,q);if(d<min){min=d;best=q}}return best}
 const paths=[],ferries=[],unconnected=[]
 const link=(a,b)=>{const s=nearest(a),e=nearest(b);if(!s||!e){unconnected.push(a.id??'anchor');return}const q=[s],prev=new Map([[s.key,null]]);for(let i=0;i<q.length&&!prev.has(e.key);i++){const p=q[i];for(const[dx,dz]of[[2,0],[-2,0],[0,2],[0,-2]]){const n=nodes.get(`${p.x+dx}:${p.z+dz}`);if(!n||prev.has(n.key)||Math.abs(n.y-p.y)>2.4||!T.walkable((p.x+n.x)/2,(p.z+n.z)/2))continue;prev.set(n.key,p);q.push(n)}}if(!prev.has(e.key)){unconnected.push(a.id??'anchor');return}const pts=[];for(let p=e;p;p=prev.get(p.key))pts.unshift({x:p.x,z:p.z,y:p.y});paths.push({points:pts})}
 const linked=new Set()
 for(const t of towns){const others=towns.filter(q=>q!==t),same=others.filter(q=>T.landmassOf(q.x,q.z)===T.landmassOf(t.x,t.z)&&!linked.has([q.id,t.id].sort().join('|'))).sort((a,b)=>dist(t,a)-dist(t,b));if(same.length){link(t,same[0]);linked.add([t.id,same[0].id].sort().join('|'))}else{const to=others.sort((a,b)=>dist(t,a)-dist(t,b))[0];ferries.push({id:t.id,from:{x:to.x,z:to.z},to:{x:t.x,z:t.z}})}}
 const boardwalks=[0,1,2].map(i=>({x:dew.x+(i-1)*8,z:dew.z+10,y:1.2,turn:i*.2}))
 const terraces=[0,1,2].map(i=>({x:lava.x+T.VOLCANO.r*(.42+i*.1),z:lava.z+8+i*9,y:T.groundAt(lava.x+T.VOLCANO.r*(.42+i*.1),lava.z+8+i*9)}))
 const harborVillage=[...stilts,...stiltRings.slice(4,8).map((p)=>({...p,y:T.groundAt(p.x,p.z)}))]
 const market={...D('mauville',{towns}),tables:Array.from({length:5},(_,i)=>({x:D('mauville',{towns}).x+(i-2)*7,z:D('mauville',{towns}).z+12,y:T.groundAt(D('mauville',{towns}).x+(i-2)*7,D('mauville',{towns}).z+12)}))}
 const summitShrines=[0,1,2,3].map(i=>{const a=i*Math.PI/2,x=T.VOLCANO.x+Math.cos(a)*T.VOLCANO.r*.42,z=T.VOLCANO.z+Math.sin(a)*T.VOLCANO.r*.42;return{x,z,y:T.groundAt(x,z),turn:a}})
 const districts={volcano:{...T.VOLCANO,id:'lavaridge',terraces},harbor:{id:'dewford',x:dew.x,z:dew.z,boardwalks},canopy:{id:'fortree',x:fort.x,z:fort.z,walks:treehouses},observatory:{id:'mossdeep',x:spaceport.x,z:spaceport.z},craterCity:{id:'sootopolis',x:soot.x,z:soot.z,houses:craterHouses,terraces:craterHouses.map(h=>({x:h.x,z:h.z,y:T.groundAt(h.x,h.z)}))},skyPillar:{x:T.PILLAR.x,z:T.PILLAR.z}}
 const harborPoint={x:dew.x+16,z:dew.z+12}
 const southCampPos=T.settle(-58,42)
 const southCamp={...southCampPos,y:T.groundAt(southCampPos.x,southCampPos.z)}
 return{towns,zones,houses,craterHouses,stilts,treehouses,spaceport,springs,gardens,harborPoint,southCamp,paths,ferries,unconnected,boardwalks,terraces,districts,market,summitShrines,harborVillage,routes:base.routes,landmark:{kind:'volcano',...T.VOLCANO},pillar:T.PILLAR,props:clusteredProps}
}
