import test from 'node:test'
import assert from 'node:assert/strict'
import { scheduleSpread } from './spreadScheduler.mjs'

const makeQueue = () => {
  const queue = []
  return { queue, schedule: (work) => queue.push(work) }
}
const drain = async (queue) => {
  while (queue.length) queue.shift()()
  await Promise.resolve()
  while (queue.length) queue.shift()()
}

test('returns before spread work and completes in separate scheduled chunks', async () => {
  const { queue, schedule } = makeQueue()
  const points = Array.from({ length: 10 }, (_, i) => ({ x: i % 3, z: i % 5, r: 2 }))
  const pending = scheduleSpread(points, { iterations: 12, yieldEvery: 2, schedule })
  assert.equal(queue.length, 1)
  queue.shift()()
  assert.equal(queue.length, 1)
  await drain(queue)
  const result = await pending
  assert.equal(result.length, points.length)
  for (let i = 0; i < result.length; i++)
    for (let j = i + 1; j < result.length; j++)
      assert.ok(Math.hypot(result[i].x - result[j].x, result[i].z - result[j].z) >= 3.9)
})

test('does not mutate caller-owned points', async () => {
  const { queue, schedule } = makeQueue()
  const points = [{ x: 0, z: 0, r: 5 }, { x: 0, z: 0, r: 5 }]
  const before = structuredClone(points)
  const pending = scheduleSpread(points, { iterations: 3, schedule })
  await drain(queue)
  await pending
  assert.deepEqual(points, before)
})
