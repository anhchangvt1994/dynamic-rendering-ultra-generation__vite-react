import test from 'node:test'
import assert from 'node:assert/strict'
import { workerCount, nativeThreadEnv } from './simulation-resources.mjs'

test('worker requests are bounded to fourteen, with a game-friendly default of twelve', () => {
  assert.equal(workerCount(undefined), 12)
  assert.equal(workerCount('26'), 14)
  assert.equal(workerCount('12'), 12)
  assert.equal(workerCount('4'), 4)
  assert.equal(workerCount('14.9'), 14)
  for (const value of ['0', '-1', 'NaN', 'Infinity', '']) assert.throws(() => workerCount(value), /positive/)
})
test('native libraries cannot multiply twelve processes into twelve threads each', () => {
  const env = nativeThreadEnv({ PATH: 'preserved', OMP_NUM_THREADS: '32' })
  assert.equal(env.PATH, 'preserved')
  for (const key of ['OMP_NUM_THREADS', 'MKL_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'NUMEXPR_NUM_THREADS']) assert.equal(env[key], '1')
})
