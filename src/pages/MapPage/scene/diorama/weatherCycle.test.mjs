import test from 'node:test'
import assert from 'node:assert/strict'
import { PHASE, weatherAt } from './weatherCycle.mjs'

const sum = (w) => w.sun + w.rain + w.snow
test('weather weights always sum to 1, start sunny and are deterministic', () => {
  assert.equal(weatherAt(0, 7).sun, 1)
  for (let t = 0; t < PHASE * 30; t += 3.7) {
    const w = weatherAt(t, 7)
    assert.ok(Math.abs(sum(w) - 1) < 1e-9, `t=${t}`)
    assert.deepEqual(w, weatherAt(t, 7))
    assert.ok(w.dark >= 0 && w.dark <= 0.6)
  }
})
test('rain, snow and sun all come round, and changes cross-fade smoothly', () => {
  const seen = { sun: 0, rain: 0, snow: 0 }
  let prev = weatherAt(0, 7)
  for (let t = 0; t < PHASE * 60; t += 0.25) {
    const w = weatherAt(t, 7)
    for (const k of ['sun', 'rain', 'snow']) { if (w[k] > 0.99) seen[k]++; assert.ok(Math.abs(w[k] - prev[k]) < 0.06, `${k} jumps at ${t}`) }
    prev = w
  }
  assert.ok(seen.sun > 0 && seen.rain > 0 && seen.snow > 0, JSON.stringify(seen))
})
test('reduced motion keeps the sun out and the lights off', () => {
  for (const t of [0, 100, 5000]) assert.deepEqual(weatherAt(t, 7, true), { sun: 1, rain: 0, snow: 0, dark: 0 })
})
