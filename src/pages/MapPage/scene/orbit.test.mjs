import test from 'node:test'
import assert from 'node:assert/strict'
import { angleBetween, createWheelClassifier, panOnGround, turnDelta, turnedAway, wheelTurn } from './orbit.mjs'

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`)

test('a mouse wheel is told apart from a touchpad scroll, at any display scaling', () => {
  const kind = createWheelClassifier()
  // a notch at 100% and at 125% scaling, then a pause: still a mouse
  assert.equal(kind({ deltaX: 0, deltaY: 100, deltaMode: 0 }, 0), 'mouse')
  assert.equal(kind({ deltaX: 0, deltaY: 125, deltaMode: 0 }, 1000), 'mouse')
  assert.equal(kind({ deltaX: 0, deltaY: 3, deltaMode: 1 }, 2000), 'mouse')
  // a notch spun quickly stays one gesture
  assert.equal(kind({ deltaX: 0, deltaY: 100, deltaMode: 0 }, 3000), 'mouse')
  assert.equal(kind({ deltaX: 0, deltaY: 100, deltaMode: 0 }, 3060), 'mouse')
  // a touchpad scroll: small first step, then even large steps in the stream stay touchpad
  assert.equal(kind({ deltaX: 2.5, deltaY: 6.2, deltaMode: 0 }, 5000), 'touchpad')
  assert.equal(kind({ deltaX: 3, deltaY: 90, deltaMode: 0 }, 5016), 'touchpad')
  assert.equal(kind({ deltaX: 0, deltaY: 120, deltaMode: 0 }, 5032), 'touchpad')
  // a sideways first step is never a wheel
  assert.equal(kind({ deltaX: 40, deltaY: 100, deltaMode: 0 }, 9000), 'touchpad')
})
test('one wheel notch turns the island by a visible but small angle, in both directions', () => {
  const down = wheelTurn({ deltaY: 100, deltaMode: 0 })
  const up = wheelTurn({ deltaY: -100, deltaMode: 0 })
  assert.ok(down > 0.15 && down < 0.6)
  near(up, -down)
  assert.ok(wheelTurn({ deltaY: 3, deltaMode: 1 }) > 0.15)
})
test('dragging on the ground follows the finger whatever the heading', () => {
  const k = 2, s = 1
  assert.deepEqual(panOnGround(10, 0, 0, k, s).map((v) => Math.round(v * 1e6) / 1e6), [-20, 0])
  assert.deepEqual(panOnGround(0, 10, 0, k, s).map((v) => Math.round(v * 1e6) / 1e6), [0, -20])
  // turned a quarter: screen-right is now world -z
  const [x, z] = panOnGround(10, 0, Math.PI / 2, k, s)
  near(x, 0); near(z, 20)
})
test('the twist of two fingers is the change of the angle between them, across the ±π seam', () => {
  near(angleBetween({ x: 0, y: 0 }, { x: 1, y: 0 }), 0)
  near(angleBetween({ x: 0, y: 0 }, { x: 0, y: 1 }), Math.PI / 2)
  near(turnDelta(Math.PI - 0.1, -Math.PI + 0.1), 0.2)
  near(turnDelta(-Math.PI + 0.1, Math.PI - 0.1), -0.2)
})
test('the reset button shows once the island is turned, but not for a full circle', () => {
  assert.equal(turnedAway(0), false)
  assert.equal(turnedAway(0.5), true)
  assert.equal(turnedAway(Math.PI * 2), false)
  assert.equal(turnedAway(-Math.PI * 2 - 0.4), true)
})

import { behindIsland } from './orbit.mjs'
test('clouds stay on the far side of the island from wherever the camera has turned to', () => {
  assert.equal(behindIsland(0, -100, 0, 60), true)
  assert.equal(behindIsland(0, 100, 0, 60), false)
  // camera swung round to the back (yaw π): the old front is now the far side
  assert.equal(behindIsland(0, 100, Math.PI, 60), true)
  assert.equal(behindIsland(0, -100, Math.PI, 60), false)
  // camera a quarter round to +x: the far side is -x
  assert.equal(behindIsland(-100, 0, Math.PI / 2, 60), true)
})

import { readFileSync } from 'node:fs'
test('World turns the island from a wheel, a two-finger twist and Safari gestures, and the camera follows the heading', () => {
  const world = readFileSync(new URL('./World.ts', import.meta.url), 'utf8')
  assert.match(world, /if \(wheelKind\(e, e\.timeStamp\) === 'mouse'\) yawGoal \+= wheelTurn\(e\)/)
  assert.match(world, /turnDelta\(twistBefore, angleBetween\(a, b\)\)/)
  assert.match(world, /addEventListener\('gesturechange'/)
  assert.match(world, /euler\.set\(pitch, yaw, 0\)/)
  assert.match(world, /panOnGround\(dx, dy, yaw,/)
})
