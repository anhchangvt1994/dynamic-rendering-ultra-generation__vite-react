import test from 'node:test'
import assert from 'node:assert/strict'
import * as policy from './renderQuality.mjs'
test('mobile renders at least 2x on dense phone screens so art is not upscaled blur', () => {
  assert.deepEqual(policy.renderQuality(390, 3), { dpr: 2, samples: 0 })
  assert.deepEqual(policy.renderQuality(390, 2), { dpr: 2, samples: 0 })
  assert.deepEqual(policy.renderQuality(390, 1.5), { dpr: 1.5, samples: 0 })
  assert.deepEqual(policy.renderQuality(390, 1), { dpr: 1, samples: 0 })
})
test('desktop preserves existing quality', () => {
  assert.deepEqual(policy.renderQuality(1200, 3), { dpr: 2, samples: 4 })
  assert.deepEqual(policy.renderQuality(1200, 1), { dpr: 1, samples: 4 })
})
