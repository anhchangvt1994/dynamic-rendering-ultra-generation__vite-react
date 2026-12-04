import { Kit, box, cyl, cone, gable, blob, mat } from './kit'
import { groundAt } from './kantoTerrain.mjs'
import { pathTiles } from './storyLayout.mjs'
import { BufferGeometry, Float32BufferAttribute } from 'three'

type Scene = { kind: string; x: number; z: number; y: number }
/** Curated, grounded little stories, batched into the island's existing geometry. */
export function storyProps(k: Kit, scenes: Scene[]) {
  const palette = ['#ff797c', '#67cee0', '#ffd56a', '#ae96e6']
  for (const s of scenes) {
    const put = (geo: any, colour: string, x: number, y: number, z: number, scale: [number, number, number], rot = 0) =>
      k.add(geo, colour, mat({ p: [s.x+x, groundAt(s.x+x,s.z+z)+y, s.z+z], s: scale, r: [0,rot,0] }))
    const pole = (x: number,z: number,h: number) => put(cyl(0.25,0.3,h,6),'#f8eacb',x,h/2,z,[1,1,1])
    const flower = (x: number,z: number,i: number) => {
      put(cyl(0.1,0.12,1.3,5),'#3ba87a',x,0.65,z,[1,1,1])
      put(blob(0,0.1,i),palette[i%4],x,1.45,z,[0.8,0.5,0.8])
      put(blob(0,0.1,1),'#fff0ae',x,1.75,z,[0.3,0.2,0.3])
    }
    if (s.kind === 'garden') {
      for (let row=0;row<3;row++) {
        put(box(),'#ad7852',0,0.35,(row-1)*5,[16,0.7,3])
        for (let i=0;i<8;i++) flower(-7+i*2,(row-1)*5,(i+row)%4)
      }
      for (const x of [-10,10]) {
        for (let i=0;i<5;i++) put(box(),'#fff3d5',x,1.3,-8+i*4,[0.5,2.6,0.5])
        put(box(),'#fff3d5',x,1.4,0,[0.35,0.4,17])
      }
    } else if (s.kind === 'camp') {
      for (const [i,x] of [-6,6].entries()) {
        put(gable(),palette[i],x,0,0,[8,5,9])
        put(gable(),'#fff5df',x,0.02,4.55,[3,3.8,0.15])
        pole(x-4,5,1.3); pole(x+4,5,1.3)
      }
      put(box(),'#d9a465',0,2.2,10,[8,0.6,3.5])
      for (const z of [7.3,12.7]) put(box(),'#f2c386',0,1,z,[9,0.5,1.4])
      for (const x of [-3,3]) put(box(),'#93664b',x,1,10,[0.6,2,2.5])
      put(cyl(2.5,2.8,0.5,8),'#e4c6a3',0,0.3,-7,[1,1,1])
      put(box(),'#85563b',0,0.9,-7,[3.8,0.8,0.8],0.6)
      put(box(),'#a46c44',0,1,-7,[3.8,0.8,0.8],-0.6)
    } else if (s.kind === 'market') {
      for (let i=0;i<3;i++) {
        const x=(i-1)*8
        pole(x-2.6,0,4.3); pole(x+2.6,0,4.3)
        put(box(),'#fff1d1',x,2,0,[6,0.7,3.6])
        put(gable(),palette[i],x,4.4,0,[7.4,1.7,5])
        for (let p=0;p<4;p++) put(blob(0,0.1,p),['#ffb95b','#f8787d','#7bcd76'][i],x-2+p*1.3,2.8,0,[0.5,0.6,0.5])
      }
      pole(0,9,6)
      put(cone(8),'#ffd66b',0,5.6,9,[5,1.8,5])
      put(cyl(2.7,2.7,0.5,12),'#f8e5b8',0,2,9,[1,1,1])
    } else {
      for (let i=0;i<5;i++) {
        const x=-7+i*3.5, z=(i%2)*4
        put(box(),i%2?'#e7b575':'#bf8658',x,1.1,z,[2.5,2.2,2.5])
        put(box(),'#f9dca4',x,1.1,z+1.28,[2.5,0.22,0.2])
      }
      pole(-8,-5,5)
      put(box(),'#65cadd',-8,4.3,-5,[6,2,0.5])
      for (let i=0;i<3;i++) {
        put(blob(0,0.1,i),palette[i],3+i*3,0.9,-5,[1.2,0.8,1.2])
        put(blob(0,0.1,i),'#fff3d5',3+i*3,1.25,-5,[1.25,0.2,1.25])
      }
    }
  }
}

export function storyPaths(k: Kit, paths: { width: number; points: {x:number;y:number;z:number}[] }[]) {
  const vertices: number[]=[]
  for (const tile of pathTiles(paths)) {
    const [a,b,c,d]=tile.corners
    vertices.push(...a,...b,...c,...a,...c,...d)
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3))
  geo.computeVertexNormals()
  k.add(geo,'#f7e4b9',mat({}))
  geo.dispose()
}
