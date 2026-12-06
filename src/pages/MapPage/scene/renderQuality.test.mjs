import test from 'node:test'
import assert from 'node:assert/strict'
import * as policy from './renderQuality.mjs'
test('mobile avoids multisample offscreen resolve and caps pixel cost', () => {
  assert.deepEqual(policy.renderQuality(390, 3), { dpr: 1.25, samples: 0 })
  assert.deepEqual(policy.renderQuality(390, 1), { dpr: 1, samples: 0 })
})
test('desktop preserves existing quality', () => {
  assert.deepEqual(policy.renderQuality(1200, 3), { dpr: 2, samples: 4 })
  assert.deepEqual(policy.renderQuality(1200, 1), { dpr: 1, samples: 4 })
})
