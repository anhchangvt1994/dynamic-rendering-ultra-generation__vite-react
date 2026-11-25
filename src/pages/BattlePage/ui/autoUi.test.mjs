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

test('Map InfoCard wires pre-battle Auto/speed controls and AutoSetupModal into battleUrl', () => {
  const card = read('../../MapPage/ui/InfoCard.tsx')
  assert.match(card, /AutoSetupModal/)
  assert.match(card, /readCachedAutoConfig/)
  assert.match(card, /loadAutoConfig/)
  assert.match(card, /battleUrl\(\{[^}]*auto:\s*autoOn[^}]*speed/)
})

test('GameSheet runs deterministic Auto turns/replacements, cleans up timers, pauses on manual click, and passes timeScale', () => {
  const gs = read('./GameSheet.tsx')
  assert.match(gs, /decideAutoCommands/)
  assert.match(gs, /decideAutoReplacement/)
  assert.match(gs, /useBattle\([^\n]*\{\s*timeScale:\s*speed\s*\}/)
  assert.match(gs, /timeScale:\s*speed/)
  assert.match(gs, /clearTimeout/)
  assert.match(gs, /Đã tạm dừng Auto/)
  assert.match(gs, /AutoSetupModal/)
})

test('AutoSetupModal focus/Escape effect runs once on mount (uses ref for onClose) and traps Tab', () => {
  const src = read('./AutoSetupModal.tsx')
  assert.match(src, /onCloseRef/)
  assert.match(src, /\}, \[\]\)/)
  assert.match(src, /e\.key === 'Tab'/)
})
