import { BufferGeometry, Color, Float32BufferAttribute } from 'three'

/** One painted lake surface; a smooth, slightly off-centre depth wash replaces the hard inner disc. */
export function lakeSurface(radius, shallow, deep) {
  const positions = [0, 0, 0], colours = [], indices = [], rings = 16, segments = 64
  const a = new Color(deep), b = new Color(shallow), colour = new Color()
  colours.push(a.r, a.g, a.b)
  for (let ring = 1; ring <= rings; ring++) for (let i = 0; i < segments; i++) {
    const u = ring / rings, angle = i / segments * Math.PI * 2, x = Math.cos(angle) * u, z = Math.sin(angle) * u
    positions.push(x * radius, 0, z * radius)
    const wash = Math.min(1, Math.max(0, u + Math.sin(angle * 3 + 0.7) * u * (1 - u) * 0.18))
    colour.copy(a).lerp(b, wash * wash * (3 - 2 * wash))
    colours.push(colour.r, colour.g, colour.b)
    const current = 1 + (ring - 1) * segments + i, next = 1 + (ring - 1) * segments + (i + 1) % segments
    if (ring === 1) indices.push(0, next, current)
    else {
      const inner = current - segments, innerNext = next - segments
      indices.push(inner, next, current, inner, innerNext, next)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new Float32BufferAttribute(colours, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
