import { Kit,box,cyl,cone,blob,mat } from './kit'
import * as T from './hoennTerrain.mjs'
/** Weathered Sky Pillar: seven open stone tiers with pillars, broad stair foot and a teal cap. */
export function skyPillar(k:Kit){
 const {x,z}=T.PILLAR,y=T.groundAt(x,z)
 k.add(cyl(14,18,3,8),'#d5bc94',mat({p:[x,y+1.5,z]}),{top:'#ffe6b0'})
 for(let l=0;l<7;l++){
  const w=12-l*0.6,yy=y+4+l*7
  k.add(cyl(w+1,w+1,1.4,8),'#d6ad78',mat({p:[x,yy,z]}),{top:'#ffe4ab'})
  for(let i=0;i<8;i++){const a=i*Math.PI/4;k.add(box(),'#ecd4a6',mat({p:[x+Math.cos(a)*(w-1.2),yy+3,z+Math.sin(a)*(w-1.2)],s:[1.4,5.5,1.4],r:[0,-a,0]}),{top:'#fff0c8'})}
 }
 // Broken crown rather than a pagoda roof: crenels, turquoise inlays, glowing emerald shrine crystal & spiral stair.
 k.add(cyl(9,10,2.5,8),'#e2bd82',mat({p:[x,y+54,z]}),{top:'#fff0be'})
 for(let i=0;i<12;i++){const a=i*Math.PI/6;if(i===2||i===3)continue;k.add(box(),'#dfc18e',mat({p:[x+Math.cos(a)*9,y+57+(i%3),z+Math.sin(a)*9],s:[2.6,5+(i%3)*2,2.3],r:[0,-a,0]}),{top:'#fff0be'})}
 k.add(cyl(4.2,5.2,1.2,6),'#d6ad78',mat({p:[x,y+56,z]}),{top:'#ffe4ab'})
 k.add(cone(6),'#26e8a6',mat({p:[x,y+60,z],s:[2.6,6.5,2.6]}),{top:'#baffdf'})
 for(let i=0;i<44;i++){const a=i*0.23,r=14.2-i*0.065;k.add(box(),'#bb9165',mat({p:[x+Math.cos(a)*r,y+2+i*1.13,z+Math.sin(a)*r],s:[4.5,0.7,2.4],r:[0,-a,0]}),{top:'#edcb95'})}
 for(let l=0;l<6;l++){const yy=y+8+l*7;k.add(box(),'#1ecfa4',mat({p:[x,yy,z+12-l*0.6],s:[3.6,1.2,0.5]}),{top:'#89f5cf'})}
 // mossy jade vines & carved stone archway at the foot
 for(const dx of [-18,18]){
  k.add(cyl(1.7,2.2,11,8),'#d5b17a',mat({p:[x+dx,y+5.5,z+12]}),{top:'#fff0be'})
  k.add(blob(0,0.2,dx),'#2ed96a',mat({p:[x+dx,y+2.5,z+13.8],s:[2.4,2.8,1.2]}),{top:'#9af57a'})
 }
 k.add(box(),'#e6c590',mat({p:[x,y+12,z+12],s:[38,2.5,4]}),{top:'#fff2c8'})
 k.add(box(),'#26e8a6',mat({p:[x,y+12,z+14.2],s:[8,1.2,0.4]}),{top:'#baffdf'})
 for(let i=0;i<4;i++)k.add(blob(0,0.14,i),'#c7a57a',mat({p:[x-16+i*10,y+1,z+22+(i%2)*3],s:[3,1.6,2.4]}),{top:'#fff0be'})
 for(let i=0;i<7;i++)k.add(box(),'#f0c78c',mat({p:[x,y+0.5+i*0.5,z+20-i*1.5],s:[9,1,3]}))
}
export function basalt(k:Kit){
 for(let i=0;i<10;i++){
  const a=i*0.62+0.4,r=28+(i%3)*9,x=T.VOLCANO.x+Math.cos(a)*r,z=T.VOLCANO.z+Math.sin(a)*r
  const y=T.heightAt(x,z)
  k.add(cyl(2.4,3.4,7+(i%3)*3.5,6),i%2?'#8c4138':'#5c353c',mat({p:[x,y+2.5,z],r:[0,a,0]}),{top:'#ff9a6a'})
 }
}
