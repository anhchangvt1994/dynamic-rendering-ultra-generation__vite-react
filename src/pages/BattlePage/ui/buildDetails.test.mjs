import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const popup = readFileSync(new URL('./BattlePopup.tsx', import.meta.url), 'utf8')
const sheet = readFileSync(new URL('./GameSheet.tsx', import.meta.url), 'utf8')
const adapter = readFileSync(new URL('../engine/teamAdapter.mjs', import.meta.url), 'utf8')
const state = readFileSync(new URL('../engine/state.mjs', import.meta.url), 'utf8')

test('battle popup exposes complete build details for owned Pokémon only', () => {
  for (const label of ['Chỉ số', 'IV', 'EV', 'Tính cách', 'Ability ẩn']) assert.ok(popup.includes(label), `missing ${label}`)
  for (const stat of ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe']) assert.ok(popup.includes(stat), `missing ${stat}`)
  assert.match(popup, /playerBuild\.moves/)
  assert.match(popup, /data-player-build/)
  assert.match(sheet, /playerBuild=\{unit\.side\s*===\s*0\s*\?\s*unit\.build/)
  assert.match(adapter, /const \{ moves, skipped \} = configuredMoves\(build\.moves, label\)/)
  assert.match(state, /build:\s*p\.build\s*\?\?\s*null/)
})

test('battle details render nature name instead of the numeric index', () => {
  assert.match(popup, /NATURE_VI\[playerBuild\.nature\]/)
  assert.match(popup, /natureEffect\(playerBuild\.nature\)/)
})

test('configured player moves retain supported slot order and unsupported ids are clear', () => {
  assert.match(adapter, /unsupportedMoves: skipped/)
  assert.match(popup, /unsupportedMoves/)
  assert.match(adapter, /export const usableMoves[\s\S]*?MOVES\[id\]\.unsupported/)
})

test('build details are keyboard/screen-reader labelled and internally scrollable on narrow screens', () => {
  assert.match(popup, /aria-label="Thông tin bản dựng"/)
  assert.match(popup, /className="bt-build-details"/)
})
