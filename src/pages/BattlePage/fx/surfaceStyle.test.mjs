import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../styles.tsx', import.meta.url), 'utf8')
const field = readFileSync(new URL('../ui/Field.tsx', import.meta.url), 'utf8')
const sheet = readFileSync(new URL('../ui/GameSheet.tsx', import.meta.url), 'utf8')
const SURFACES = ['grass', 'water', 'lava', 'rock', 'sand', 'snow', 'stone', 'floor']

test('every tile carries three decorative layers: terrain, weather and particles', () => {
  for (const layer of ['bt-tex', 'bt-wx', 'bt-fx']) assert.match(field, new RegExp(`className="${layer}"`), `${layer} layer missing in Field.tsx`)
  assert.match(field, /'--n' as string/, 'each tile needs its --n phase so neighbours do not move in lockstep')
})

test('each surface draws its own animated terrain and particles on the tiles', () => {
  for (const surface of SURFACES) {
    assert.ok(css.includes(`.bt-field[data-surface='${surface}'] .bt-tex`), `${surface} needs a terrain layer`)
    assert.ok(css.includes(`.bt-field[data-surface='${surface}'] .bt-tex::before`), `${surface} needs a moving terrain feature`)
    assert.ok(css.includes(`.bt-field[data-surface='${surface}'] .bt-fx b`), `${surface} needs particles`)
  }
})

test('the psychic floor uses square, rounded tile geometry rather than skewed polygons', () => {
  const reset = css.slice(css.lastIndexOf('.bt-field[data-surface] .bt-cell {'))
  const floor = css.slice(css.lastIndexOf(".bt-field[data-surface='floor'] .bt-cell .bt-tex {"), css.lastIndexOf(".bt-field[data-surface='floor'] .bt-tex {"))
  assert.match(reset, /clip-path:\s*none/)
  assert.match(floor, /background:/)
  assert.match(floor, /border-radius/)
  assert.doesNotMatch(floor, /clip-path:\s*polygon/)
  assert.doesNotMatch(floor, /transform:\s*skew/)
})

test('active weather has a field overlay and a per-tile layer, none of them catching clicks', () => {
  for (const weather of ['rain', 'sun', 'sand', 'snow']) {
    assert.ok(css.includes(`[data-weather='${weather}'] .bt-weather::before`) || css.includes(`[data-weather='${weather}'] .bt-weather::after`), `${weather} needs an overlay confined to the field`)
    assert.ok(css.includes(`[data-weather='${weather}'] .bt-wx`), `${weather} needs a tile-level effect`)
  }
  assert.match(css, /\.bt-tex,\s*\.bt-wx,\s*\.bt-fx\s*\{[^}]*pointer-events:\s*none/s)
  assert.match(css, /\.bt-field::before,\s*\.bt-field::after\s*\{[^}]*pointer-events:\s*none/s)
  assert.match(field, /className="bt-weather" aria-hidden="true"/)
})

test('empty (disabled) tiles keep full opacity so the terrain stays visible', () => {
  assert.match(css, /\.bt-field\[data-surface\] \.bt-cell:disabled\s*\{[^}]*opacity:\s*1/s)
})

test('a tile reacts to the battle: occupied, hit and danger states', () => {
  assert.match(css, /\.bt-cell\[data-occ='true'\] \.bt-tex/, 'occupied tiles must change their terrain')
  assert.match(css, /\.bt-cell\[data-hit='true'\]/, 'a struck tile must react')
  assert.match(field, /data-hit=\{/ , 'Field must expose the hit state')
  assert.match(sheet, /<Field[\s\S]*?\sanims=\{anims\}\s[\s\S]*?surface=/, 'GameSheet must pass anims to Field')
  assert.match(css, /\.bt-cell\[data-danger='true'\]::before\s*\{[^}]*content:\s*'!'/s, 'danger is a badge, not diagonal stripes over the terrain')
})

test('motion switches off for people who ask for reduced motion', () => {
  const block = css.slice(css.lastIndexOf('prefers-reduced-motion'))
  for (const layer of ['.bt-tex', '.bt-fx', '.bt-wx']) assert.ok(block.includes(layer), `${layer} must stop moving under reduced motion`)
})
