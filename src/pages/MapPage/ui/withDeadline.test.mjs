import test from 'node:test'
import assert from 'node:assert/strict'
import { withDeadline } from './withDeadline.mjs'

test('work that never finishes is given up at the deadline', async () => {
  await assert.rejects(withDeadline(new Promise(() => {}), 10), (e) => e.code === 'deadline')
})

test('work that finishes in time keeps its own result or error', async () => {
  assert.equal(await withDeadline(Promise.resolve(41), 1000), 41)
  const boom = Object.assign(Error('boom'), { code: 'worker' })
  await assert.rejects(withDeadline(Promise.reject(boom), 1000), (e) => e === boom)
})
