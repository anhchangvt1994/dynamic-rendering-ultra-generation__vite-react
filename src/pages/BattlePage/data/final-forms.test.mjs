import test from 'node:test'
import assert from 'node:assert/strict'
import { SPECIES } from './battle-data.mjs'
import { FINAL_FORMS, isFinalForm } from './final-forms.mjs'

test('final forms: lines end, single-stage species count', () => {
  for (const id of [6, 149, 132, 3, 9]) assert.ok(isFinalForm(id), `#${id}`)
  for (const id of [4, 133, 25, 1, 147]) assert.ok(!isFinalForm(id), `#${id}`)
  assert.ok(FINAL_FORMS.every((id) => SPECIES[id]))
})
