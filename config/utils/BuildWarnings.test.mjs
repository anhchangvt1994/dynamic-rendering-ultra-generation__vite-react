import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isOptionalRouterApiWarning} from './BuildWarnings.mjs'

test('filters only optional React Router probes against Preact', () => {
  const warning = {code:'IMPORT_IS_UNDEFINED', id:'node_modules/react-router/dist/development/chunk.mjs', message:"Import `use` will always be undefined because there is no matching export in 'node_modules/preact/compat/dist/compat.module.js'"}
  assert.equal(isOptionalRouterApiWarning(warning), true)
  assert.equal(isOptionalRouterApiWarning({...warning,message:warning.message.replace('`use`','`useOptimistic`')}), true)
  assert.equal(isOptionalRouterApiWarning({...warning,id:'src/app.tsx'}), false)
  assert.equal(isOptionalRouterApiWarning({...warning,code:'MISSING_EXPORT'}), false)
  assert.equal(isOptionalRouterApiWarning({...warning,message:warning.message.replace('`use`','`useState`')}), false)
  assert.equal(isOptionalRouterApiWarning({...warning,message:warning.message.replace('preact/compat','other/compat')}), false)
})
