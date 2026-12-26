import assert from 'node:assert/strict'
import { test } from 'node:test'
import { transform } from 'sucrase'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// Transform the real TSX component; no DOM, network or inventory mocks.
const source = readFileSync(new URL('./HeldRewardList.tsx', import.meta.url), 'utf8')
const { code } = transform(source, { transforms: ['typescript', 'jsx', 'imports'], jsxRuntime: 'automatic' })
const module = { exports: {} }
new Function('require', 'module', 'exports', code)(createRequire(import.meta.url), module, module.exports)
const HeldRewardList = module.exports.default

test('real held reward component renders names and quantities, not ordinary gift buttons', () => {
  const html = renderToStaticMarkup(React.createElement(HeldRewardList, { held: { leftovers: 2, unknown: 1 } }))
  assert.match(html, /Leftovers ×2/)
  assert.match(html, /Vật phẩm đính kèm nhận được/)
  assert.doesNotMatch(html, /unknown|<button/)
  assert.equal(renderToStaticMarkup(React.createElement(HeldRewardList, {})), '')
})
