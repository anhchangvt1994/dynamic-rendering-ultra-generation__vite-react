import { BufferGeometry, Color, Float32BufferAttribute } from 'three'
import { characterZones } from './clearance.mjs'
import * as T from './kantoTerrain.mjs'

/** Small paper tufts near the river, never on a character stage or a trail. */
export function bankGrass(L, story) {
  const stages = characterZones(L), out = []
  for (let gx = -150; gx <= 150; gx += 2.4) for (let gz = -140; gz <= 150; gz += 2.4) {
    const hash = n => { const v = Math.sin(gx * 12.9898 + gz * 78.233 + n * 37.19) * 43758.5453; return v - Math.floor(v) }
    const x = gx + (hash(1) - 0.5) * 2.1, z = gz + (hash(2) - 0.5) * 2.1
    const patch = (Math.sin(x * 0.18 + Math.sin(z * 0.11)) + Math.cos(z * 0.23)) / 2
    if (hash(3) > 0.5 + patch * 0.35) continue
    const river = T.riverAt(x, z)
    if (river.d < river.w + 3 || river.d > river.w + 18 || !T.walkable(x, z) || T.slopeAt(x, z) > 0.5) continue
    if (stages.some(s => Math.hypot(x - s.x, z - s.z) <= s.r + 1)) continue
    if (L.houses.some(h => Math.hypot(x - h.x, z - h.z) <= 14 * h.s + 2)) continue
    if (story.scenes.some(s => Math.hypot(x - s.x, z - s.z) <= 18)) continue
    if (story.paths.some(path => path.points.some(q => Math.hypot(x - q.x, z - q.z) <= path.width + 3))) continue
    out.push({ x, z, y: T.groundAt(x, z), turn: hash(4) * Math.PI * 2, height: 0.9 + hash(5) * 1.8, blades: 3 + Math.floor(hash(6) * 3) })
    if (out.length === 500) return out
  }
  return out
}

/** A ribbon at sea level; longitudinal UVs use actual distance so foam flows at constant speed. */
export function streamRibbon() {
  const positions = [], uvs = [], indices = []
  let distance = 0
  const points = []
  for (let segment = 0; segment < T.RIVER.pts.length - 1; segment++) {
    const a = T.RIVER.pts[segment], b = T.RIVER.pts[segment + 1], length = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(length / 2)
    for (let j = 0; j < n; j++) points.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n])
  }
  points.push(T.RIVER.pts.at(-1))
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i], before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)]
    const dx = after[0] - before[0], dz = after[1] - before[1], length = Math.hypot(dx, dz), w = T.riverAt(x, z).w * 0.92
    if (i) distance += Math.hypot(x - before[0], z - before[1])
    for (const side of [-1, 1]) { positions.push(x - dz / length * w * side, T.SEA + 0.4, z + dx / length * w * side); uvs.push((side + 1) / 2, distance) }
    if (i < points.length - 1) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

/** One palette for the whole flow: river = mid-depth water, fall = the same water lightened a little, foam only on top. */
export function waterTones(shallow, deep, foam) {
  const river = new Color(deep).lerp(new Color(shallow), 0.35)
  const fall = river.clone().lerp(new Color(foam), 0.22)
  return { river: '#' + river.getHexString(), fall: '#' + fall.getHexString(), foam }
}

/** Dense low tufts over open grassland (dao-giay/vuon-giay carpet the meadow); stays off stages, trails, houses, water and slopes. */
export function meadowGrass(L, story, cap = 1000) {
  const stages = characterZones(L), out = []
  for (let gx = -160; gx <= 160; gx += 4.2) for (let gz = -150; gz <= 160; gz += 4.2) {
    const hash = n => { const v = Math.sin(gx * 15.731 + gz * 41.317 + n * 29.77) * 43758.5453; return v - Math.floor(v) }
    const x = gx + (hash(1) - 0.5) * 3.8, z = gz + (hash(2) - 0.5) * 3.8
    if (!T.walkable(x, z) || T.slopeAt(x, z) > 0.4 || T.heightAt(x, z) >= 14 || T.heightAt(x, z) < 1.2) continue
    const river = T.riverAt(x, z)
    if (river.d < river.w + 4 || T.pondDist(x, z) < T.POND.r + 4) continue
    if (stages.some(q => Math.hypot(x - q.x, z - q.z) <= q.r + 1)) continue
    if (L.houses.some(h => Math.hypot(x - h.x, z - h.z) <= 14 * h.s + 2)) continue
    if (story.scenes.some(q => Math.hypot(x - q.x, z - q.z) <= 18)) continue
    if (story.paths.some(path => path.points.some(q => Math.hypot(x - q.x, z - q.z) <= path.width + 3))) continue
    out.push({ x, z, y: T.groundAt(x, z), turn: hash(4) * Math.PI * 2, height: 0.8 + hash(5) * 1.6, blades: 3 + Math.floor(hash(6) * 3) })
    if (out.length === cap) return out
  }
  return out
}
