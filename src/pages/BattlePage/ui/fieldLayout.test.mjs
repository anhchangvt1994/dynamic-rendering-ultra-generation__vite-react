import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { displayTrackOf, phoneRowOf, phoneTrackOf } from './fieldView.mjs'

const css = readFileSync(new URL('../styles.tsx', import.meta.url), 'utf8')
const field = readFileSync(new URL('./Field.tsx', import.meta.url), 'utf8')
const sheet = readFileSync(new URL('./GameSheet.tsx', import.meta.url), 'utf8')

test('desktop allocates side gutters, both courts, and a center net track', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(displayTrackOf), [1, 2, 3, 5, 6, 7])
  assert.match(css, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s+repeat\(3,\s*var\(--cell\)\)\s+56px\s+repeat\(3,\s*var\(--cell\)\)\s+minmax\(0,\s*1fr\)/)
})

test('mobile arena and both rosters remain within the BattleStyle parent', () => {
  const mobile = css.slice(css.indexOf('@media (max-width: 899px)', css.indexOf('/* ───────── roster cards')))
  assert.match(mobile, /&&&\s*\{\s*grid-template-rows:\s*minmax\(0,\s*1fr\)/)
  assert.match(mobile, /\.bt-field-wrap\s*\{[^}]*grid-row:\s*1[^}]*height:\s*100%/s)
  assert.match(mobile, /\.bt-field\s*\{[^}]*grid-template-rows:\s*minmax\(40px,\s*auto\)\s+repeat\(3,\s*minmax\(0,\s*1fr\)\)\s+24px\s+repeat\(3,\s*minmax\(0,\s*1fr\)\)\s+minmax\(40px,\s*auto\)/s)
  // phones rotate the board: a lane is a column, so both courts share it and a straight shot runs vertically
  assert.deepEqual([0, 1, 2].map((col) => phoneRowOf(1, col)), [4, 3, 2])
  assert.deepEqual([0, 1, 2].map((col) => phoneRowOf(0, col)), [6, 7, 8])
  assert.deepEqual([0, 1, 2].map(phoneTrackOf), [1, 2, 3])
})

test('cell buttons stay square and use fixed desktop/phone grid cells', () => {
  assert.match(css, /\.bt-cell\s*\{[^}]*grid-column:\s*var\(--dc\)[^}]*grid-row:\s*var\(--dr\)[^}]*aspect-ratio:\s*1/s)
  const mobileCell = css.slice(css.indexOf('.bt-cell {', css.indexOf('@media (max-width: 899px)', css.indexOf('/* ───────── roster cards'))))
  assert.match(mobileCell, /grid-column:\s*var\(--mc\)[^}]*grid-row:\s*var\(--mr\)[^}]*width:\s*var\(--cell\)[^}]*height:\s*var\(--cell\)[^}]*aspect-ratio:\s*1/s)
})

test('S3 GPU canvases mount in Field and stay absolute, under/over sprites', () => {
  const stage = readFileSync(new URL('./FxStage.tsx', import.meta.url), 'utf8')
  assert.match(field, /<FxStage \{\.\.\.fx\} \/>/)
  assert.match(stage, /className="bt-fx-under"/)
  assert.match(stage, /className="bt-fx-over"/)
  assert.match(css, /\.bt-fx-under,\s*\.bt-fx-over\s*\{[^}]*position:\s*absolute/s)
  assert.match(css, /\.bt-fx-under\s*\{[^}]*z-index:\s*8/s)
  assert.match(css, /\.bt-cell\s*\{[^}]*z-index:\s*1/s)
  assert.match(css, /\.bt-fx-over\s*\{[^}]*z-index:\s*22/s)
})

test('children such as roster and close button stay inside the board grid', () => {
  const start = field.indexOf('<div className="bt-field"')
  const end = field.indexOf('</div>\n    </div>\n  )\n}', start)
  assert.ok(field.slice(start, end).includes('{children}'))
  assert.doesNotMatch(field, /bt-field-overlays/)
})
test('fieldEffects lists weather, terrain, trick room, screens and tailwind with turns left', async () => {
  const { fieldEffects } = await import('./fieldView.mjs')
  const { duel } = await import('../engine/testkit.mjs')
  const s = duel()
  Object.assign(s.field, { weather: 'rain', weatherTurns: 3, terrain: 'grassy', terrainTurns: 4, trickRoom: 2 })
  s.field.screens[0].reflect = 5
  s.field.tailwind[1] = 3
  const ids = fieldEffects(s).map((f) => `${f.id}:${f.turns}${f.side != null ? `:${f.side}` : ''}`)
  assert.deepEqual(ids.sort(), ['grassy:4', 'rain:3', 'reflect:5:0', 'tailwind:3:1', 'trickroom:2'].sort())
  for (const f of fieldEffects(s)) assert.ok(f.label && f.icon)
  assert.match(field, /bt-fieldfx/)
})

// --- deferred minors (UI) ---
const bars = readFileSync(new URL('./CellBars.tsx', import.meta.url), 'utf8')
const detail = readFileSync(new URL('./CellDetail.tsx', import.meta.url), 'utf8')
const logUi = readFileSync(new URL('./BattleLog.tsx', import.meta.url), 'utf8')
test('cell badges sit in one row container, never stacked on the same spot', () => {
  assert.match(bars, /className="bt-cb-badges"/)
  assert.match(css, /\.bt-cb-badges\s*\{[^}]*display:\s*flex/s)
})
test('a 100% stuck cell names the status ("🔒 Ngủ")', async () => {
  assert.match(bars, /STUCK_LABEL/)
})
test('the detail strip names every extra foe hit, one per line', () => {
  assert.match(detail, /p\.others\.map/)
  assert.match(css, /\.bt-cd-others/)
})
test('the log only follows new entries while the reader is at the bottom', () => {
  assert.match(logUi, /atBottom/)
})
test('with the order panel open, tapping a living ally opens its orders instead of walking into it', () => {
  assert.match(sheet, /cell\.uid !== unit\.uid[^\n]*openFor\(cell\.uid\)/)
})

test('the field-effect strip shows a turn ring and pulses on the last turn', () => {
  assert.match(field, /className="bt-fx-ring"/)
  assert.match(field, /data-last=\{f\.turns === 1/)
  assert.match(css, /\.bt-fieldfx li\[data-last='true'\][^{]*\{[^}]*animation/s)
  assert.ok(css.slice(css.lastIndexOf('prefers-reduced-motion')).includes("bt-fieldfx li[data-last='true']"))
})
