import test from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Color, Matrix4, Vector3 } from 'three'
import { Kit } from './kit.ts'

// Retain the original Three.js transform as a reference for the allocation-free path.
for (const mode of ['flat', 'gradient', 'paint', 'vertex']) {
  test(`Kit preserves transformed positions and ${mode} colours`, () => {
    const geo = new BoxGeometry(1, 2, 3).toNonIndexed()
    if (mode === 'vertex') geo.setAttribute('color', geo.attributes.normal.clone())
    const matrix = new Matrix4().makeRotationY(0.7)
    matrix.scale(new Vector3(2, 3, 0.5)).setPosition(4, -2, 8)
    const options = mode === 'gradient' ? { top: '#f0e0d0' } : mode === 'paint' ? { paint: (x, y) => x > y ? '#bbaa33' : '#225588' } : {}
    const kit = new Kit()
    kit.add(geo, '#458972', matrix, options)
    const actual = kit.geometry()
    const expected = geo.clone().applyMatrix4(matrix).attributes.position
    assert.deepEqual([...actual.attributes.position.array], [...expected.array])
    const ys = Array.from({ length: expected.count }, (_, i) => expected.getY(i))
    const lo = Math.min(...ys), hi = Math.max(...ys)
    const colours = []
    for (let f = 0; f < expected.count / 3; f++) {
      let h = Math.imul(f ^ 0x9e3779b9, 2246822519)
      h = Math.imul(h ^ (h >>> 15), 3266489917)
      const k = (((h ^ (h >>> 13)) >>> 0) / 4294967296 - 0.5) * 0.05
      const base = new Color(options.paint ? options.paint(
        (expected.getX(f * 3) + expected.getX(f * 3 + 1) + expected.getX(f * 3 + 2)) / 3,
        (expected.getY(f * 3) + expected.getY(f * 3 + 1) + expected.getY(f * 3 + 2)) / 3,
      ) : '#458972')
      for (let v = 0; v < 3; v++) {
        const i = f * 3 + v
        const c = base.clone()
        if (geo.attributes.color) c.multiply(new Color().fromBufferAttribute(geo.attributes.color, i))
        if (options.top) c.lerp(new Color(options.top), (expected.getY(i) - lo) / Math.max(1e-3, hi - lo))
        c.offsetHSL(0, k * 0.5, k)
        colours.push(c.r, c.g, c.b)
      }
    }
    assert.deepEqual([...actual.attributes.color.array], [...new Float32Array(colours)])
    actual.dispose()
    geo.dispose()
  })
}

test('Kit transforms vertices without per-vertex Vector3 dispatch', () => {
  const geo = new BoxGeometry().toNonIndexed()
  let calls = 0
  const apply = Vector3.prototype.applyMatrix4
  Vector3.prototype.applyMatrix4 = function (m) { calls++; return apply.call(this, m) }
  try {
    new Kit().add(geo, '#ffffff', new Matrix4())
    assert.equal(calls, 0)
  } finally {
    Vector3.prototype.applyMatrix4 = apply
    geo.dispose()
  }
})
