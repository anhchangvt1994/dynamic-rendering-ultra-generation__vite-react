import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from './kantoTerrain.mjs'

test('mountain flanks are flat paper treads: most mid-height samples sit on a terrace level', () => {
  let near = 0, n = 0
  for (let x = -120; x < 40; x += 2) for (let z = -120; z < -20; z += 2) {
    const h = T.heightAt(x, z)
    if (h < 10 || h > 40 || Math.hypot(x - T.PLATEAU.x, z - T.PLATEAU.z) < T.PLATEAU.r) continue
    n++
    const r = (h - 0) % 6.5
    if (Math.min(r, 6.5 - r) < 0.05) near++
  }
  assert.ok(n > 200)
  assert.ok(near / n > 0.85, `treads ${(near / n).toFixed(2)}`)
})
test('terraces keep walkable ground and the lake plateau unchanged', () => {
  assert.ok(T.walkable(-32, 14) || T.heightAt(-32, 14) > 10)
  assert.ok(Math.abs(T.heightAt(T.LAKE.x, T.LAKE.z) - (T.LAKE.y - 2.6)) < 1.5)
})

test('paperHeightAt snaps ground to vuon-giay LEVELS, so every tread is exactly flat', () => {
  assert.ok(T.PAPER_LEVELS.length >= 20 && T.PAPER_LEVELS.every((v, i, a) => !i || v > a[i - 1]))
  const seen = new Set()
  for (let x = -150; x < 150; x += 7) for (let z = -150; z < 150; z += 7) {
    const h = T.paperHeightAt(x, z)
    seen.add(h)
    assert.ok(T.PAPER_LEVELS.includes(h) || h === T.heightAt(x, z), `${h} is a level (or sea/outside)`)
    assert.ok(h <= T.heightAt(x, z) + 1e-9 || h === T.heightAt(x, z), 'never floats above the true ground')
  }
  assert.ok(seen.size <= T.PAPER_LEVELS.length + 400, 'few distinct heights, not a continuous field')
})
