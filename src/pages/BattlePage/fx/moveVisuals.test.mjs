import test from 'node:test'
import assert from 'node:assert/strict'
import { MOVES } from '../data/battle-data.mjs'
import { AUTHORED_IDS, AURA, CASTS, EASES, IMPACTS, PATHS, TYPE_COLOR, buildCatalog, moveVisual, visualFor } from './moveVisuals.mjs'

const ids = Object.keys(MOVES)
const catalog = buildCatalog(ids)

test('every move id has its own signature', () => {
  assert.equal(Object.keys(catalog).length, ids.length)
  assert.equal(new Set(Object.values(catalog).map((v) => v.signature)).size, ids.length)
})

test('every look uses known phases, easing and a hex colour', () => {
  for (const [id, v] of Object.entries(catalog)) {
    assert.ok(CASTS.includes(v.cast), `${id} cast ${v.cast}`)
    assert.ok(PATHS.includes(v.path), `${id} path ${v.path}`)
    assert.ok(IMPACTS.includes(v.impact), `${id} impact ${v.impact}`)
    assert.ok(EASES.includes(v.ease), id)
    assert.match(v.color, /^#[0-9a-f]{6}$/i, id)
    assert.ok(v.n >= 8 && v.rays >= 4 && v.thick > 0 && v.tail > 0, id)
  }
})

test('the same id always gives the same look, and unknown ids still get one', () => {
  assert.deepEqual(visualFor('flamethrower'), visualFor('flamethrower'))
  const unknown = moveVisual('a-move-from-the-future')
  assert.ok(PATHS.includes(unknown.path) && unknown.signature.length > 10)
})

test('hand-made looks exist for the iconic moves and stay what they were drawn as', () => {
  for (const id of AUTHORED_IDS) assert.ok(MOVES[id], `${id} is not a known move`)
  assert.ok(AUTHORED_IDS.length >= 90)
  const f = moveVisual('flamethrower')
  assert.deepEqual([f.cast, f.path, f.impact], ['flare', 'spiral', 'burst'])
  const t = moveVisual('thunderbolt')
  assert.deepEqual([t.cast, t.path, t.impact], ['static', 'bolt', 'burst'])
})

test('motion follows the move: melee rushes, status moves have no path, lines and areas never rush or rain wrongly', () => {
  for (const [id, v] of Object.entries(catalog)) {
    const m = MOVES[id]
    if (m.cls === 'status') assert.equal(v.path, 'none', id)
    else if (m.spatial === 'melee') assert.equal(v.path, 'rush', id)
    else if (m.spatial === 'line' || m.spatial === 'long') assert.ok(!['rush', 'rain'].includes(v.path), id)
  }
})

test('the catalog is not one look in many colours: many different paths and impacts are in use', () => {
  const combos = new Set(Object.values(catalog).map((v) => `${v.cast}/${v.path}/${v.impact}`))
  assert.ok(combos.size >= 60, `only ${combos.size} cast/path/impact combinations`)
  for (const p of PATHS.filter((x) => x !== 'none')) assert.ok(Object.values(catalog).some((v) => v.path === p), p)
  for (const i of IMPACTS) assert.ok(Object.values(catalog).some((v) => v.impact === i), i)
})

test('every type has a colour and the aura looks cover status, boost and heal', () => {
  for (const m of Object.values(MOVES)) assert.ok(TYPE_COLOR[m.type], m.type)
  for (const k of ['heal', 'up', 'down', 'brn', 'psn', 'tox', 'par', 'slp', 'frz', 'confusion']) assert.ok(AURA[k].color && CASTS.includes(AURA[k].cast) && IMPACTS.includes(AURA[k].impact), k)
})

test('the new casts, paths and impacts are really in use, and psychic moves cast a sigil', () => {
  for (const c of ['sigil']) assert.ok(Object.values(catalog).filter((v) => v.cast === c).length >= 12, c)
  for (const p of ['comet', 'helix', 'ribbon']) assert.ok(Object.values(catalog).filter((v) => v.path === p).length >= 12, p)
  for (const i of ['lotus', 'starburst', 'ripple']) assert.ok(Object.values(catalog).filter((v) => v.impact === i).length >= 12, i)
  assert.equal(moveVisual('psychic').cast, 'sigil')
})
