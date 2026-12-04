import { R, groundAt, heightAt, slopeAt, walkable } from './kantoTerrain.mjs'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const nearest = (p, list) => {
  let best, min = Infinity
  for (const q of list) { const d = distance(p,q); if (d < min) { min=d; best=q } }
  return best
}

/** Unique 2-unit terrain-fitted tiles: shared intersections never stack coplanar surfaces. */
export function pathTiles(paths) {
  const tiles=new Map()
  for(const p of paths) for(const q of p.points) {
    const x=Math.round(q.x/2)*2,z=Math.round(q.z/2)*2,key=`${x}:${z}`
    if(tiles.has(key)) continue
    const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([dx,dz])=>[x+dx,groundAt(x+dx,z+dz)+0.12,z+dz])
    tiles.set(key,{x,z,corners})
  }
  return [...tiles.values()]
}

/** Terrain-aware pedestrian graph. No shortcut across the river or steep plateau face. */
export function storyLayout(L) {
  const nodes = []
  const grid = new Map()
  for (let x = -R; x <= R; x += 2) for (let z = -R; z <= R; z += 2) {
    if (!walkable(x, z) || slopeAt(x, z) > 0.5) continue
    const p = { x, z, y: groundAt(x, z), key: `${x}:${z}` }
    nodes.push(p); grid.set(p.key, p)
  }
  const scenes = []
  const transitions = []
  const portals = new Map()
  const transition = (kind,a,b) => {
    const start=nearest(a,nodes), end=nearest(b,nodes)
    transitions.push({kind,from:start,to:end})
    portals.set(start.key,end); portals.set(end.key,start)
  }
  const ba=L.bridge.turn+Math.PI/2
  transition('bridge', {x:L.bridge.x-Math.sin(ba)*L.bridge.len/2,z:L.bridge.z-Math.cos(ba)*L.bridge.len/2}, {x:L.bridge.x+Math.sin(ba)*L.bridge.len/2,z:L.bridge.z+Math.cos(ba)*L.bridge.len/2})
  transition('stairs',L.stairs.from,L.stairs.to)
  const blocked = p => L.houses.some(h => distance(p,h)<5*h.s+1) || scenes.some(s => distance(p,s)<12)
  let allowed, safeGrid
  const route = (a, b) => {
    if (!allowed) { allowed=nodes.filter(p=>!blocked(p)); safeGrid=new Set(allowed.map(p=>p.key)) }
    const start = nearest(a, allowed), end = nearest(b, allowed)
    const queue = [start], prev = new Map([[start.key, null]])
    for (let i = 0; i < queue.length && !prev.has(end.key); i++) {
      const p = queue[i]
      for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const n = grid.get(`${p.x + dx}:${p.z + dz}`)
        if (!n || !safeGrid.has(n.key) || prev.has(n.key) || Math.abs(n.y-p.y) > 2 || !walkable((n.x+p.x)/2,(n.z+p.z)/2) || blocked({x:(n.x+p.x)/2,z:(n.z+p.z)/2})) continue
        prev.set(n.key, p); queue.push(n)
      }
      const portal=portals.get(p.key)
      if (portal && !blocked(portal) && !prev.has(portal.key)) { prev.set(portal.key,p); queue.push(portal) }
    }
    if (!prev.has(end.key)) return null
    const out = []
    for (let p = end; p; p = prev.get(p.key)) out.unshift({ x: p.x, z: p.z, y: p.y })
    return out.length > 1 ? out : [out[0], { ...out[0] }]
  }
  for (const [kind, target] of [
    ['harbor', L.dock], ['garden', { x: -45, z: 45 }],
    ['camp', { x: 55, z: -40 }], ['market', L.towns[0]],
  ]) {
    const candidates = nodes.filter(p => heightAt(p.x,p.z) > 1.5 && heightAt(p.x,p.z) < 12 && slopeAt(p.x,p.z) < 0.08
      && L.towns.every(t => distance(p,t) >= 18)
      && L.houses.every(h => distance(p,h) >= 20)
      && scenes.every(s => distance(p,s) >= 32)
      && transitions.every(t => distance(p,t.from)>20 && distance(p,t.to)>20)
      && [-8,8].every(dx => [-8,8].every(dz => walkable(p.x+dx,p.z+dz) && Math.abs(groundAt(p.x+dx,p.z+dz)-p.y) < 1.8)))
    const p = nearest(target, candidates)
    if (p) scenes.push({ kind, x: p.x, z: p.z, y: p.y })
  }
  const paths = [], unconnected=[]
  const link = (a,b,kind='trail',width=2.5) => {
    const points = route(a,b)
    if (!points) { unconnected.push({a,b,kind}); return }
    let run=[]
    for (const p of points) {
      if (run.length && distance(p,run.at(-1))>4.1) { if(run.length>1) paths.push({kind,width,points:run}); run=[] }
      run.push(p)
    }
    if(run.length>1) paths.push({ kind, width, points:run })
  }
  // Relocated towns, not the obsolete base route coordinates.
  L.towns.forEach((t,i) => { if (i) link(t, nearest(t,L.towns.slice(0,i))) })
  for (const h of L.houses) {
    const door = { x: h.x + Math.sin(h.turn)*6*h.s, z: h.z + Math.cos(h.turn)*6*h.s }
    link(door, nearest(h,L.towns), 'door', 1.8)
  }
  for (const s of [...scenes,L.landmark,L.stairs.from,L.stairs.to]) link(s,nearest(s,L.towns))
  return { scenes, paths, transitions, unconnected }
}
