import test from 'node:test'
import assert from 'node:assert/strict'
import { STATUS_IDS } from '../engine/statuses.mjs'
import { VOLATILE_TRACKED } from '../engine/watch.mjs'
import { FIELD_EFFECT_IDS, PERSISTENT_DEF, persistentJobs, persistentState, transitions } from './persistent.mjs'

const locate = (p) => (p ? { x: 140 + (p.side ?? 0) * 300, y: 150, w: 68, h: 68 } : { x: 320, y: 180, w: 68, h: 68 })

test('every major status, every VOLATILE_TRACKED name, and every field effect has start, loop and end', () => {
  const all = [...STATUS_IDS, ...new Set(Object.values(VOLATILE_TRACKED)), ...FIELD_EFFECT_IDS]
  for (const id of all) {
    const def = PERSISTENT_DEF[id]
    assert.ok(def, `missing persistent def: ${id}`)
    assert.ok(def.start && def.loop && def.end, `${id} needs start, loop, end`)
  }
})

test('at most 2 statuses per Pokémon, ordered freeze > sleep > paralysis > burn > poison > confusion > other', () => {
  const display = {
    active: [['a'], ['b']],
    fainted: {},
    statuses: { a: { brn: 4, frz: 3, par: 5, psn: 4 }, b: { slp: 3, psn: 4 } },
    volatiles: { a: { confusion: 3, trap: 4 }, b: { confusion: 2 } },
    boosts: { a: {}, b: {} },
    pos: { a: { side: 0, lane: 1, col: 0 }, b: { side: 1, lane: 1, col: 0 } },
  }
  const st = persistentState(display, { screens: [{}, {}], tailwind: [0, 0], hazards: [{}, {}] })
  assert.deepEqual(st.mons.a.statuses, ['frz', 'par'])
  assert.deepEqual(st.mons.b.statuses, ['slp', 'psn'])
})

test('at most 3 stat icons; the rest is counted in more; ±6 gets crown / chain variant', () => {
  const display = {
    active: [['a'], ['b']],
    fainted: {},
    statuses: { a: {}, b: {} },
    boosts: { a: { atk: 6, def: -6, spa: 2, spd: 1, spe: -1 }, b: {} },
    pos: { a: { side: 0, lane: 1, col: 0 }, b: { side: 1, lane: 1, col: 0 } },
  }
  const st = persistentState(display, { screens: [{}, {}], tailwind: [0, 0], hazards: [{}, {}] })
  assert.equal(st.mons.a.stats.length, 3)
  assert.equal(st.mons.a.more, 2)
  assert.equal(st.mons.a.stats.find((x) => x.stat === 'atk').variant, 'crown')
  assert.equal(st.mons.a.stats.find((x) => x.stat === 'def').variant, 'chain')
})

test('a fainted or switched-out Pokémon keeps none of its persistents; the newcomer starts clean', () => {
  const display = {
    active: [['a2'], ['b']],
    fainted: { a: true },
    statuses: { a: { brn: 3 }, a2: {}, b: {} },
    boosts: { a: { atk: 4 }, a2: {}, b: {} },
    pos: { a: { side: 0, lane: 1, col: 0 }, a2: { side: 0, lane: 1, col: 0 }, b: { side: 1, lane: 1, col: 0 } },
  }
  const st = persistentState(display, { screens: [{}, {}], tailwind: [0, 0], hazards: [{}, {}] })
  assert.equal(st.mons.a, undefined)
  assert.deepEqual(st.mons.a2.statuses, [])
  assert.deepEqual(st.mons.a2.stats, [])
})

test('transitions extracts start/trigger/end from beats; reduced motion and low quality turn loops into static tint + icon', () => {
  const tr = transitions([
    { at: 0.2, kind: 'status', uid: 'a', status: 'frz' },
    { at: 0.6, kind: 'cure', uid: 'a', status: 'frz' },
    { at: 0.3, kind: 'weather', weather: 'rain' },
    { at: 0.8, kind: 'weather', weather: null },
  ])
  assert.ok(tr.some((x) => x.kind === 'start' && x.what === 'frz'))
  assert.ok(tr.some((x) => x.kind === 'end' && x.what === 'frz'))
  assert.ok(tr.some((x) => x.kind === 'start' && x.what === 'rain'))

  const st = persistentState({
    active: [['a'], ['b']], fainted: {}, statuses: { a: { brn: 4 }, b: {} }, boosts: { a: { atk: 2 }, b: {} },
    pos: { a: { side: 0, lane: 1, col: 0 }, b: { side: 1, lane: 1, col: 0 } },
  }, { weather: 'rain', weatherTurns: 3, terrain: 'grassy', terrainTurns: 4, screens: [{}, {}], tailwind: [0, 0], hazards: [{}, {}] })
  const full = persistentJobs(st, tr, { quality: 'high', reduced: false, locate, positions: { a: { side: 0, lane: 1, col: 0 } } })
  assert.ok(full.some((j) => j.clock === 'wall' && (j.primitive === 'particles' || j.primitive === 'body')))
  const reduced = persistentJobs(st, tr, { quality: 'high', reduced: true, locate, positions: { a: { side: 0, lane: 1, col: 0 } } })
  assert.ok(reduced.filter((j) => j.clock === 'wall').every((j) => j.params.static === true && j.primitive === 'glyph'))
  const low = persistentJobs(st, tr, { quality: 'low', reduced: false, locate, positions: { a: { side: 0, lane: 1, col: 0 } } })
  assert.ok(low.filter((j) => j.clock === 'wall').every((j) => j.params.static === true && j.primitive === 'glyph'))
})

test('Grassy Terrain grows a tuft set-piece on every one of the 18 cells; Trick Room is one arena-wide warped-room set-piece', () => {
  const cellLocate = (p) => (p ? { x: 60 + (p.side ?? 0) * 300 + (p.col ?? 0) * 70, y: 80 + (p.lane ?? 0) * 70, w: 68, h: 68 } : null)
  const grassy = persistentJobs({ mons: {}, field: [{ id: 'grassy' }] }, [], { locate: cellLocate })
  const tufts = grassy.filter((j) => j.primitive === 'vfx' && j.params.kind === 'grassy')
  assert.equal(tufts.length, 18)
  assert.ok(tufts.every((j) => j.layer === 'under' && j.t1 === Infinity && j.params.w >= 68))
  const room = persistentJobs({ mons: {}, field: [{ id: 'trickroom' }] }, [], { locate: cellLocate })
  const big = room.filter((j) => j.primitive === 'vfx' && j.params.kind === 'trickroom')
  assert.equal(big.length, 1)
  assert.ok(big[0].params.w > 300)
  // reduced motion keeps the static icon instead
  const red = persistentJobs({ mons: {}, field: [{ id: 'grassy' }] }, [], { locate: cellLocate, reduced: true })
  assert.ok(red.every((j) => j.primitive === 'glyph'))
})

test('status onset plays a large ink-outlined status ring set-piece on the afflicted Pokémon', () => {
  const jobs = persistentJobs({ mons: {}, field: [] }, [{ t: 0.4, uid: 'a', kind: 'start', what: 'confusion' }], { locate, positions: { a: { side: 0, lane: 1, col: 0 } } })
  const ring = jobs.find((j) => j.primitive === 'vfx' && j.params.kind === 'status')
  assert.ok(ring)
  assert.ok(ring.t1 - ring.t0 >= 0.9)
  assert.equal(ring.params.color, PERSISTENT_DEF.confusion.color)
})

test('burn, freeze, paralysis and poison/toxic loop as body-hugging shaders bound to the afflicted uid', () => {
  const st = persistentState({
    active: [['a'], ['b']], fainted: {}, statuses: { a: { brn: 3 }, b: { frz: 2, tox: 1 } }, boosts: {},
    pos: { a: { side: 0, lane: 1, col: 0 }, b: { side: 1, lane: 1, col: 0 } },
  })
  const jobs = persistentJobs(st, [], { locate })
  const kinds = jobs.filter((j) => j.primitive === 'body').map((j) => `${j.params.uid}:${j.params.kind}`).sort()
  assert.deepEqual(kinds, ['a:burn', 'b:freeze', 'b:toxic'])
  assert.ok(jobs.filter((j) => j.primitive === 'body').every((j) => j.layer === 'over' && j.t1 === Infinity))
  const st2 = persistentState({ active: [['a'], []], fainted: {}, statuses: { a: { par: 2, psn: 1 } }, boosts: {}, pos: { a: { side: 0, lane: 1, col: 0 } } })
  assert.deepEqual(persistentJobs(st2, [], { locate }).filter((j) => j.primitive === 'body').map((j) => j.params.kind).sort(), ['paralysis', 'poison'])
  const reduced = persistentJobs(st, [], { locate, reduced: true })
  assert.ok(reduced.every((j) => j.primitive !== 'body'))
})

test('Wrap, Fire Spin, Whirlpool, Sand Tomb, Infestation, Magma Storm each have their own binding look', () => {
  const ids = ['wrap', 'firespin', 'whirlpool', 'sandtomb', 'infestation', 'magmastorm']
  const looks = new Set()
  for (const id of ids) {
    assert.ok(PERSISTENT_DEF[id], id)
    looks.add(`${PERSISTENT_DEF[id].frame}|${PERSISTENT_DEF[id].color}`)
    const st = persistentState({ active: [['a'], []], fainted: {}, statuses: {}, volatiles: { a: { trap: 4, trapBy: id } }, boosts: {}, pos: {} })
    assert.deepEqual(st.mons.a.statuses, ['trap:' + id].map((x) => x.replace('trap:', '')), id)
  }
  assert.equal(looks.size, ids.length, 'all six looks are distinct')
  const generic = persistentState({ active: [['a'], []], fainted: {}, statuses: {}, volatiles: { a: { trap: 3 } }, boosts: {}, pos: {} })
  assert.deepEqual(generic.mons.a.statuses, ['trap'])
})

test('Stealth Rock, Spikes ×1–3, Toxic Spikes ×1–2, Sticky Web lie on the foe tiles and vanish when cleared', () => {
  const cellLocate = (p) => (p ? { x: 60 + (p.side ?? 0) * 300 + (p.col ?? 0) * 70, y: 80 + (p.lane ?? 0) * 70, w: 68, h: 68 } : null)
  const field = (hazards) => persistentState({ active: [[], []], fainted: {}, statuses: {}, boosts: {} }, { screens: [{}, {}], tailwind: [0, 0], hazards })
  const jobsOf = (hazards) => persistentJobs(field(hazards), [], { locate: cellLocate }).filter((j) => j.params.hazard)
  const rock = jobsOf([{}, { stealthrock: 1 }])
  assert.equal(rock.length, 9)
  assert.ok(rock.every((j) => j.params.at.x > 300 && j.layer === 'under'), 'on the foe side only')
  assert.ok(jobsOf([{}, { spikes: 3 }]).length > jobsOf([{}, { spikes: 1 }]).length, 'more layers show more spikes')
  assert.ok(jobsOf([{}, { toxicspikes: 2 }]).length > jobsOf([{}, { toxicspikes: 1 }]).length)
  assert.equal(jobsOf([{}, { stickyweb: 1 }]).length, 9)
  assert.equal(jobsOf([{}, {}]).length, 0, 'cleared hazards vanish')
  assert.ok(jobsOf([{ spikes: 1 }, {}]).every((j) => j.params.at.x < 300), 'own-side hazards sit on our tiles')
})

test('arena ambience becomes low-intensity jobs and weather stays stronger', async () => {
  const { ambientFor } = await import('../arena/ambient.mjs')
  const { ARENAS } = await import('../arena/arenas.mjs')
  for (const a of Object.values(ARENAS)) {
    const list = ambientFor(a)
    assert.ok(Array.isArray(list))
    assert.ok(list.every((j) => j.primitive && j.params.alpha <= 0.5 && j.params.count <= 10), a.name)
  }
  assert.deepEqual(ambientFor(ARENAS.gym), [])
  const jobs = persistentJobs({ mons: {}, field: [] }, [], { locate, arena: ARENAS.snow })
  assert.ok(jobs.some((j) => j.params.ambient))
  assert.ok(persistentJobs({ mons: {}, field: [] }, [], { locate, arena: ARENAS.snow, reduced: true }).every((j) => !j.params.ambient))
})

test('reduced motion: transition bursts are static icons, never spinning, flying or bursting', () => {
  const trans = [{ t: 0.4, uid: 'a', kind: 'start', what: 'brn' }, { t: 1, uid: 'a', kind: 'end', what: 'frz' }, { t: 1.5, field: true, kind: 'end', what: 'hail' }]
  const jobs = persistentJobs({ mons: {}, field: [] }, trans, { locate, reduced: true, positions: { a: { side: 0, lane: 1, col: 0 } } })
  assert.ok(jobs.length > 0)
  assert.ok(jobs.every((j) => j.primitive === 'glyph' && j.params.static === true && (j.params.spin ?? 0) === 0))
})
