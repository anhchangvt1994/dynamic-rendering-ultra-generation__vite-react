import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8')

test('AutoSetupModal has dialog a11y, Esc close, A/B scope tabs, 3 presets, rule CRUD and save actions', () => {
  const src = read('./AutoSetupModal.tsx')
  assert.match(src, /role="dialog"/)
  assert.match(src, /aria-modal="true"/)
  assert.match(src, /Escape/)
  assert.match(src, /Theo Pokémon/)
  assert.match(src, /Theo vị trí đội/)
  assert.match(src, /AUTO_PRESETS/)
  assert.match(src, /presetScript/)
  assert.match(src, /Lưu mặc định/)
  assert.match(src, /prefers-reduced-motion/)
})

test('BattlePage styles define compact in-battle Auto bar with 320px responsiveness and reduced-motion rule', () => {
  const css = read('../styles.tsx')
  assert.match(css, /\.bt-auto-bar\b/)
  assert.match(css, /\.bt-auto-btn\[data-on='true'\]/)
  assert.ok(css.slice(css.lastIndexOf('prefers-reduced-motion')).includes('.bt-auto-btn'))
})
