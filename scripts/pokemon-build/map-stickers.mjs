import sharp from 'sharp'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

export function stickerEntries(text){
 const ids=[...text.matchAll(/^\d+\. `([^`]+)\.png`/gm)].map(m=>m[1])
 return ids.map((id,i)=>({id,sheet:Math.floor(i/23),row:Math.floor((i%23)/6),col:i%23%6}))
}
export function removeGreen(input){
 const out=Uint8Array.from(input)
 for(let i=0;i<out.length;i+=4){
  const r=out[i],g=out[i+1],b=out[i+2]
  // Key only the vivid chroma green, not muted olive/forest/cyan costume colours.
  if(g>150 && g>r*1.65+12 && g>b*1.65+12){
   const strength=Math.max(0,Math.min(1,(g-Math.max(r,b)-65)/65))
   out[i+3]=Math.round(out[i+3]*(1-strength))
   out[i+1]=Math.min(g,Math.max(r,b)+25)
  }
 }
 return out
}
export async function buildStickers(source, dest){
 mkdirSync(dest,{recursive:true})
 const entries=stickerEntries(readFileSync(new URL('../../docs/map-character-prompts.md',import.meta.url),'utf8'))
 if(entries.length!==138)throw Error('Expected exactly 138 prompt entries')
 const files=readdirSync(source).filter(f=>f.endsWith('.png')).sort((a,b)=>Number(a.match(/-(\d+)\.png$/)?.[1])-Number(b.match(/-(\d+)\.png$/)?.[1]))
 if(files.length!==6)throw Error('Expected six sheets')
 const manifest=[];const previews=[]
 for(const e of entries){
  const file=join(source,files[e.sheet]);const meta=await sharp(file).metadata()
  const x0=Math.round(e.col*meta.width/6),x1=Math.round((e.col+1)*meta.width/6)
  const y0=Math.round(e.row*meta.height/4),y1=Math.round((e.row+1)*meta.height/4)
  const {data,info}=await sharp(file).extract({left:x0,top:y0,width:x1-x0,height:y1-y0}).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  const keyed=removeGreen(data)
  // Remove small fragments from the neighbouring row crossing a cell boundary. Keep detached props/effects inside the cell.
  const seen=new Uint8Array(info.width*info.height),components=[]
  for(let p=0;p<seen.length;p++){
   if(seen[p] || keyed[p*4+3]<=30)continue
   const queue=[p];seen[p]=1;let edge=false
   for(let q=0;q<queue.length;q++){
    const at=queue[q],x=at%info.width,y=Math.floor(at/info.width)
    if(y<=2 || y>=info.height-3)edge=true
    for(const next of [x>0?at-1:-1,x<info.width-1?at+1:-1,y>0?at-info.width:-1,y<info.height-1?at+info.width:-1]){
     if(next>=0&&!seen[next]&&keyed[next*4+3]>30){seen[next]=1;queue.push(next)}
    }
   }
   components.push({pixels:queue,edge})
  }
  const largest=Math.max(...components.map(c=>c.pixels.length))
  for(const c of components)if(c.edge&&c.pixels.length<largest*0.12)for(const p of c.pixels)keyed[p*4+3]=0
  let minX=info.width,minY=info.height,maxX=0,maxY=0
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++)if(keyed[(y*info.width+x)*4+3]>30){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
  const crop={left:minX,top:minY,width:maxX-minX+1,height:maxY-minY+1}
  const buf=await sharp(keyed,{raw:info}).extract(crop).resize({width:384,height:480,fit:'inside',withoutEnlargement:true}).extend({top:4,bottom:2,left:4,right:4,background:{r:0,g:0,b:0,alpha:0}}).webp({quality:94,alphaQuality:100}).toBuffer()
  writeFileSync(join(dest,e.id+'.webp'),buf)
  manifest.push({...e,file:e.id+'.webp',crop,source:files[e.sheet]})
  previews.push(await sharp(buf).resize(112,140,{fit:'contain',background:'#dce8ef'}).png().toBuffer())
 }
 writeFileSync(join(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
 const sheet=await sharp({create:{width:12*112,height:12*140,channels:4,background:'#dce8ef'}}).composite(previews.map((input,i)=>({input,left:i%12*112,top:Math.floor(i/12)*140}))).png().toBuffer()
 writeFileSync(join(dest,'contact-sheet.png'),sheet)
 console.log(`Built ${manifest.length} stickers into ${dest}`)
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 await buildStickers(resolve(process.argv[2]),resolve(process.argv[3]??'src/assets/static/assets/map-characters'))
}
