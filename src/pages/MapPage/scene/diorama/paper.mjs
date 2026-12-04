import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Shape } from 'three'

const geometry = (pos) => {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** Star-pleated origami cone: alternating ridge (1.06r) and valley (0.72r, lifted) points. Ported from dao-giay's spruce. */
export function paperPleatedCone(radius, height, pleats = 7) {
  const n = pleats * 2, pos = [], baseY = -height / 2, ring = []
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, ridge = i % 2 === 0, r = radius * (ridge ? 1.06 : 0.72); ring.push([Math.cos(a) * r, baseY + (ridge ? 0 : 0.065 * height), Math.sin(a) * r]) }
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; pos.push(0, height / 2, 0, ...b, ...a, 0, baseY + 0.03, 0, ...a, ...b) }
  return geometry(pos)
}

/** Cream zigzag hem that follows the cone's pleats, so the cut edge reads as card. */
export function paperPleatedRim(radius, height, pleats = 7, thick = 0.048) {
  const n = pleats * 2, pos = [], baseY = -height / 2, top = [], bot = []
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, ridge = i % 2 === 0, r = radius * (ridge ? 1.088 : 0.742), y = baseY + (ridge ? 0 : 0.065 * height)
    top.push([Math.cos(a) * r, y + 0.008, Math.sin(a) * r]); bot.push([Math.cos(a) * r * 1.015, y - thick, Math.sin(a) * r * 1.015])
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; pos.push(...top[i], ...bot[j], ...top[j], ...top[i], ...bot[i], ...bot[j], 0, baseY - thick + 0.02, 0, ...bot[i], ...bot[j]) }
  return geometry(pos)
}

/** Cliff colour by terrace tread (6.5 high): cream and kraft plies alternate, like dao-giay's laminated edge. */
export const cliffBand = (h) => (Math.floor(h / 6.5 - 0.01) % 2 === 0 ? '#e8dcc0' : '#bfa57c')

/** Arched door slab (dao-giay archGeometry): width x height, semicircular head, base on y = 0, centred on x. */
export function paperArch(width, height, depth) {
  const r = width / 2, s = new Shape()
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, height - r); s.absarc(0, height - r, r, 0, Math.PI, false); s.closePath()
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 })
  g.translate(0, 0, -depth / 2)
  return g
}

/** One die-cut cloud card: flat base, five scalloped arcs on top. Ported from dao-giay. */
export function paperCloud() {
  const s = new Shape()
  s.moveTo(-2.15, -0.45); s.lineTo(2.15, -0.45)
  const P = Math.PI
  s.absarc(1.75, -0.02, 0.62, -P * 0.32, P * 0.56, false)
  s.absarc(0.92, 0.34, 0.78, 0, P * 0.82, false)
  s.absarc(-0.08, 0.56, 0.94, 0.08, P * 0.88, false)
  s.absarc(-1.12, 0.24, 0.74, 0.12, P * 0.94, false)
  s.absarc(-1.85, -0.04, 0.56, P * 0.2, P * 1.25, false)
  s.closePath()
  const g = new ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 8 })
  g.center()
  return g
}

/** Three cloud cards (white front, shaded middle, white back) baked into one vertex-coloured geometry: one draw per cloud. */
export function paperCloudStack(white, shade) {
  const card = paperCloud().toNonIndexed(), src = card.attributes.position, pos = [], col = []
  const sheets = [[0, 0, 0, 1, 1, 1, white], [0.24, -0.08, -0.22, 0.94, 0.9, 0.9, shade], [-0.26, -0.14, -0.44, 0.84, 0.82, 0.85, white]]
  for (const [dx, dy, dz, sx, sy, sz, hex] of sheets) {
    const k = new Color(hex)
    for (let i = 0; i < src.count; i++) { pos.push(src.getX(i) * sx + dx, src.getY(i) * sy + dy, src.getZ(i) * sz + dz); col.push(k.r, k.g, k.b) }
  }
  card.dispose()
  const g = geometry(pos)
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  return g
}

/** Thick scalloped die-cut disc: the petal ruffles of dao-giay's broadleaf trees. */
export function paperScallopDisc(radius, lobes = 7, thickness = 0.13) {
  const shape = new Shape(), steps = lobes * 10
  for (let i = 0; i <= steps; i++) { const a = i / steps * Math.PI * 2, r = radius * (0.84 + 0.16 * Math.abs(Math.sin(a * lobes * 0.5))); i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r) }
  shape.closePath()
  const g = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 4 })
  g.translate(0, 0, -thickness / 2)
  return g
}

export const PLIES = ['#f4ebd6', '#cab289', '#f2e6cc', '#b89a70', '#e8d9bc']

/** Stepped cardstock contour rings across the meadow (dao-giay's buildPapercraftContourTerraces): cream/kraft risers, green lips. `unit` scales its 8.4-unit island. */
export function paperTerraces(radiusAt, heightAt, skip, unit) {
  const pos = [], col = [], segs = 96
  const cream = new Color('#f2e7ce'), kraft = new Color('#dcc8a2'), lipGreen = new Color('#95c955')
  const quad = (a, b, c, d, k) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) col.push(k.r, k.g, k.b) }
  ;[0.995, 0.87, 0.72, 0.55].forEach((frac, ti) => {
    const outer = ti === 0, riser = (outer ? 0.18 : 0.105) * unit, lip = (outer ? 0.12 : 0.085) * unit, wall = ti % 2 === 0 ? cream : kraft
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs * Math.PI * 2, t1 = (i + 1) / segs * Math.PI * 2, r0 = radiusAt(t0) * frac, r1 = radiusAt(t1) * frac
      const x0 = Math.cos(t0) * r0, z0 = Math.sin(t0) * r0, x1 = Math.cos(t1) * r1, z1 = Math.sin(t1) * r1
      if (skip((x0 + x1) / 2, (z0 + z1) / 2)) continue
      const lift = (outer ? 0.035 : 0.028) * unit, y0 = heightAt(x0, z0) + lift, y1 = heightAt(x1, z1) + lift
      quad([x0, y0, z0], [x1, y1, z1], [x1, y1 - riser, z1], [x0, y0 - riser, z0], wall)
      quad([Math.cos(t0) * (r0 - lip), y0, Math.sin(t0) * (r0 - lip)], [Math.cos(t1) * (r1 - lip), y1, Math.sin(t1) * (r1 - lip)], [x1, y1, z1], [x0, y0, z0], outer ? cream : lipGreen)
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** Five laminated edges hug the existing coast without changing the walkable surface. */
export function paperStrata(radiusAt, heightAt) {
  const pos = [], colors = [], plies = ['#f1e5cc', '#bd9c72', '#ebd8b5', '#a9855f', '#dfc49c']
  const quad = (a, b, c, d, color) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let j = 0; j < 6; j++) colors.push(color.r, color.g, color.b) }
  for (let layer = 0; layer < plies.length; layer++) {
    const color = new Color(plies[layer])
    const point = (i, inset, drop) => {
      const a = (i % 96) / 96 * Math.PI * 2, r = radiusAt(a) - inset
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      return [x, heightAt(Math.cos(a) * radiusAt(a), Math.sin(a) * radiusAt(a)) + 0.06 - layer * 0.8 - drop, z]
    }
    for (let i = 0; i < 96; i++) {
      const inset = layer * 0.22
      quad(point(i, inset, 0), point(i + 1, inset, 0), point(i + 1, inset, 0.74), point(i, inset, 0.74), color)
      quad(point(i, inset + 0.5, 0), point(i + 1, inset + 0.5, 0), point(i + 1, inset, 0), point(i, inset, 0), color)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

const patched = new WeakSet()

/** Object-space fibers stay attached to the paper when an island floats or rotates. */
export function paperMaterial(material) {
  if (patched.has(material) || !(material.isMeshLambertMaterial || material.isMeshToonMaterial || material.isMeshStandardMaterial) || material.transparent || (material.emissiveIntensity > 0.35 && material.emissive?.getHex() !== 0)) return material
  patched.add(material)
  if (material.isMeshStandardMaterial) { material.roughness = 1; material.metalness = 0 }
  const previous = material.onBeforeCompile
  const cacheKey = material.customProgramCacheKey()
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaperPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaperPosition = transformed;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaperPosition;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 paperNormal = cross(dFdx(vPaperPosition), dFdy(vPaperPosition));
        vec3 paperWeights = abs(paperNormal / max(length(paperNormal), 0.00001));
        paperWeights /= max(dot(paperWeights, vec3(1.0)), 0.001);
        vec3 paperWave = sin(vPaperPosition * 13.0) * sin(vPaperPosition.yzx * 19.0);
        float paperFiber = dot(paperWave, paperWeights) * 0.025;
        diffuseColor.rgb *= vec3(1.015, 1.0, 0.965) * (1.0 + paperFiber);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.055, 0.045, 0.03);`)
  }
  material.customProgramCacheKey = () => `${cacheKey}:paper-v1`
  material.needsUpdate = true
  return material
}

/** Rounded paper crown with narrow cream seams between overlapping scalloped layers. */
export function paperCanopy() {
  const pos = [], col = [], rings = 12, segments = 16
  const point = (r, i) => {
    if (r === 0) return [0, 1, 0]
    if (r === rings) return [0, -1, 0]
    const v = r / rings * Math.PI, a = (i % segments) / segments * Math.PI * 2
    const radius = Math.sin(v) * (1 + 0.045 * Math.cos(a * 5))
    return [Math.cos(a) * radius, Math.cos(v) + 0.035 * Math.sin(a * 5) * Math.sin(v), Math.sin(a) * radius]
  }
  const tri = (a, b, c, tint) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(...tint) }
  for (let r = 0; r < rings; r++) for (let i = 0; i < segments; i++) {
    const a = point(r, i), b = point(r, i + 1), c = point(r + 1, i), d = point(r + 1, i + 1)
    const tint = r === 4 || r === 8 ? [1, 0.96, 0.8] : [0.91 + (i % 3) * 0.04, 0.94 + (i % 2) * 0.04, 0.88]
    if (r) tri(a, b, c, tint)
    if (r < rings - 1) tri(b, d, c, tint)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}
