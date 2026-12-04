// Hoenn: volcano mainland (NW), Sootopolis crater-lake islet (N), Mossdeep space islet (NE), Sky Pillar islet (E), Dewford atoll (SW).
export const SEA=0, DEPTH=24
export const VOLCANO={x:-58,z:-20,r:52}
export const PILLAR={x:160,z:30,r:24}
export const CRATER_LAKE={x:20,z:-106,r:19,rim:43}
export const MOSSDEEP={x:104,z:-64,r:24}
export const DEWFORD={x:-102,z:82,r:24}
export const LAKES=[{x:-6,z:12,r:13}]
const ISLETS=[PILLAR,MOSSDEEP,DEWFORD,{x:CRATER_LAKE.x,z:CRATER_LAKE.z,r:CRATER_LAKE.rim}]
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
const sm=u=>{u=clamp(u,0,1);return u*u*(3-2*u)}
const step=(v,lo,hi)=>{const t=clamp((v-lo)/(hi-lo),0,1);return t*t*(3-2*t)}
const terrace=(v,levels,width)=>levels.reduce((sum,y)=>sum+step(v,y-width/2,y+width/2),0)
export const coastAt=a=>122+18*Math.sin(2*a+0.35)+12*Math.sin(3*a-0.9)+7*Math.sin(5*a+0.55)
const CX=-28,CZ=-12
const coastRadiusAt=(x,z)=>coastAt(Math.atan2(z-CZ,x-CX))
export const coastDistance=(x,z)=>coastRadiusAt(x,z)-Math.hypot((x-CX)/1.12,(z-CZ)/0.86)
const mainlandShape=(x,z)=>coastDistance(x,z)>0
const mainland=(x,z)=>mainlandShape(x,z)&&Math.hypot(x-CRATER_LAKE.x,z-CRATER_LAKE.z)>CRATER_LAKE.rim+6
const wob=(x,z,r)=>r*(1+0.035*Math.sin(Math.atan2(z,x)*5+x*0.01))
const inIslet=(x,z,i)=>Math.hypot(x-i.x,z-i.z)<wob(x-i.x,z-i.z,i.r)
export function landmassOf(x,z){if(Math.hypot(x-CRATER_LAKE.x,z-CRATER_LAKE.z)<CRATER_LAKE.rim)return 4;if(mainland(x,z))return 0;for(let i=0;i<ISLETS.length;i++)if(inIslet(x,z,ISLETS[i]))return i+1;return -1}
export const isLand=(x,z)=>landmassOf(x,z)>=0
export function heightAt(x,z){
 const m=landmassOf(x,z)
 if(m<0)return -4
 if(m===1)return 3+7*sm(1-Math.hypot(x-PILLAR.x,z-PILLAR.z)/PILLAR.r)
 if(m===2)return 3+9*sm(1-Math.hypot(x-MOSSDEEP.x,z-MOSSDEEP.z)/MOSSDEEP.r)
 if(m===3)return 2.6+3*sm(1-Math.hypot(x-DEWFORD.x,z-DEWFORD.z)/DEWFORD.r)
 if(m===4){const d=Math.hypot(x-CRATER_LAKE.x,z-CRATER_LAKE.z);if(d<CRATER_LAKE.r-1)return -2.2;if(d<CRATER_LAKE.r+17)return -2.2+7.8*sm((d-CRATER_LAKE.r+1)/18);if(d<CRATER_LAKE.rim-2)return 5.6;return 5.6*(1-sm((d-(CRATER_LAKE.rim-2))/2))}
 const d=Math.hypot(x-VOLCANO.x,z-VOLCANO.z)/VOLCANO.r,ang=Math.atan2(z-VOLCANO.z,x-VOLCANO.x)
 const flute=1+0.055*Math.sin(ang*7)+0.028*Math.cos(ang*11)
 const cone=82*Math.max(0,1-d*flute)**0.92,crater=47*Math.exp(-((d/0.2)**4))
 const shoreline=step(coastDistance(x,z),-5,15)
 const coastBlend=step(coastDistance(x,z),0,18)
 const volcanicCone=2.5+cone-crater
 const centralRidge=6*Math.exp(-(((x-8)/42)**4+((z-43)/35)**4))
 const headland=4*Math.exp(-(((x+100)/36)**4+((z-3)/27)**4))
 const broadLand=2.5+centralRidge+headland
 const h=2.5+(volcanicCone-2.5)*shoreline+(broadLand-2.5)*shoreline
 const stepped=terrace(h,[8,14,21,29,38,48,58,68],2.4)
 const rimTerraces=terrace(h,[5.5,6.8],0.9)
 let result=h+(stepped*2.1+rimTerraces*0.55)*shoreline
 if(coastDistance(x,z)<0)result=-5+8*coastBlend
 for(const l of LAKES){const ld=Math.hypot(x-l.x,z-l.z);if(ld<l.r+5)result=-1.5+(result+1.5)*sm((ld-l.r+4)/9)}
 return result
}
export const groundAt=(x,z)=>Math.max(SEA+0.15,heightAt(x,z))
export const isWater=(x,z)=>!isLand(x,z)||heightAt(x,z)<0
export const slopeAt=(x,z)=>Math.hypot(heightAt(x+1,z)-heightAt(x-1,z),heightAt(x,z+1)-heightAt(x,z-1))/2
export const walkable=(x,z)=>isLand(x,z)&&heightAt(x,z)>0.4&&Math.hypot(x-VOLCANO.x,z-VOLCANO.z)>VOLCANO.r*0.22&&slopeAt(x,z)<0.8
// ocean outline: sampled once, the farthest land at each angle plus a 16..26 shore margin, smoothed
const N=180,RAW=[]
for(let i=0;i<N;i++){const a=i/N*Math.PI*2;let far=0;for(let r=0;r<330;r+=2)if(isLand(Math.cos(a)*r,Math.sin(a)*r))far=r;RAW.push(far+23+6*Math.sin(a*4+1))}
const SMOOTH=RAW.map((_,i)=>{let s=0,w=0;for(let k=-6;k<=6;k++){const f=1-Math.abs(k)/8;s+=Math.max(RAW[(i+k+N)%N],RAW[i])*0+RAW[(i+k+N)%N]*f;w+=f}return Math.max(s/w,RAW[i]-1)})
export function oceanAt(a){const u=((a%(Math.PI*2))+Math.PI*2)%(Math.PI*2)/(Math.PI*2)*N,i=Math.floor(u)%N,f=u-Math.floor(u);return SMOOTH[i]*(1-f)+SMOOTH[(i+1)%N]*f}
const cache=[null,null]
export function settle(x,z,water=false){
 const ok=water?(a,b)=>isWater(a,b)&&Math.hypot(a,b)<oceanAt(Math.atan2(b,a))-4:walkable
 if(ok(x,z))return{x,z}
 const k=water?1:0
 if(!cache[k]){const c=[];for(let a=-230;a<=230;a+=4)for(let b=-210;b<=210;b+=4)if(ok(a,b))c.push({x:a,z:b});cache[k]=c}
 let best=null,min=Infinity
 for(const p of cache[k]){const d=(p.x-x)**2+(p.z-z)**2;if(d<min){best=p;min=d}}
 return best??{x:0,z:0}
}
