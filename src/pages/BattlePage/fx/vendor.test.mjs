import test from 'node:test'
import assert from 'node:assert/strict'
import { EFFECT_IDS, EFFECTS } from './registry.mjs'
import { clearFrame, composite, createFrame, createFx, loadEffect, render } from './pixel.mjs'

const dark = ['#102', '#215', '#43a', '#8cf', '#cff', '#fff']

function frameBytes(mod, opts, t = 0.4, steps = 24) {
  const [w, h] = mod.meta.size
  const frame = createFrame(w, h)
  const fx = createFx(mod, { x: mod.meta.origin[0], y: mod.meta.origin[1], seed: 7, ...opts })
  const buf = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < steps; i++) fx.update(t / steps)
  clearFrame(frame)
  fx.draw(frame, 'back')
  fx.draw(frame, 'front')
  composite(frame, buf, 0)
  return buf
}

test('there are over a hundred effects and every one loads with usable metadata', async () => {
  assert.ok(EFFECT_IDS.length >= 100)
  for (const id of EFFECT_IDS) {
    const m = await loadEffect(id)
    assert.ok(m.meta.size[0] > 0 && m.meta.size[1] > 0, id)
    assert.ok(m.meta.duration > 0, id)
    assert.ok(Array.isArray(m.meta.origin), id)
  }
})
test('the effects the battle relies on are present', () => {
  for (const id of ['fire/flamethrower', 'water/water-jet', 'ice/ice-lance', 'lightning/chain-lightning', 'impacts/hit-spark', 'impacts/crit-hit', 'status/burning', 'weather/rain', 'weather/snow', 'arcane/arcane-orb', 'nature/quake'])
    assert.ok(id in EFFECTS, id)
})
test('the same seed draws the same pixels', async () => {
  for (const id of ['fire/fire-breath', 'lightning/chain-lightning', 'impacts/hit-spark', 'water/water-jet', 'status/burning']) {
    const m = await loadEffect(id)
    assert.deepEqual(frameBytes(m, {}), frameBytes(m, {}), id)
  }
})
test('a palette recolours the output', async () => {
  const m = await loadEffect('fire/fire-breath')
  assert.notDeepEqual(frameBytes(m, {}), frameBytes(m, { palette: dark }))
})
test('the render helper draws a frame and 30 frames of fire-breath cost well under 150 ms', async () => {
  const m = await loadEffect('fire/fire-breath')
  const t0 = performance.now()
  const r = render(m, { seed: 1, steps: 30, step: 1 / 60 })
  assert.ok(performance.now() - t0 < 150)
  assert.equal(r.width, m.meta.size[0])
  assert.ok(r.data.some((v, i) => i % 4 === 3 && v > 0), 'something is visible')
})
