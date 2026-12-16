import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { analyze, TYPES } from '../../BattlePage/insights/analyze.mjs'
import { moveAdvice } from '../../BattlePage/insights/moves.mjs'
import * as copy from '../../BattlePage/insights/copy.mjs'

// Lightweight hook driver: executes the real component's handlers/effects without a DOM.
// This checks async ownership, not React scheduling, layout or browser interaction.
function harness({ initialMembers = [], loadLearnset, realAdvice = false, holdItem } = {}) {
  let slots = [], cursor = 0, effects = [], tree
  let resolve, reject
  const pending = new Promise((yes, no) => { resolve = yes; reject = no })
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
  const react = {
    useState(initial) {
      const i = cursor++
      if (!(i in slots)) slots[i] = initial
      return [slots[i], (value) => { slots[i] = typeof value === 'function' ? value(slots[i]) : value }]
    },
    useRef(initial) {
      const i = cursor++
      return slots[i] ??= { current: initial }
    },
    useId: () => 'panel',
    useMemo: (fn) => fn(),
    useEffect(fn, deps) {
      const i = cursor++
      if (!same(slots[i]?.deps, deps)) {
        effects.push(() => { slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() } })
      }
    },
  }
  const jsx = (type, props) => ({ type, props })
  const modules = {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'styled-components': { default: { section: () => 'section' } },
    'app/supabase/client': { getSupabase: async () => ({}) },
    'pages/BagPage/individuals/individualStore': { refreshIndividuals() {} },
    'pages/BagPage/heldClient.mjs': { holdItem: holdItem ?? (() => pending) },
    'pages/BagPage/heldStore': { useHeldStore: () => ({ held: {} }), refreshHeld() {} },
    'pages/BattlePage/heldItems.mjs': { HELD_TEXT: {} },
    'pages/BattlePage/insights/analyze.mjs': realAdvice ? { TYPES, analyze } : { TYPES: [], analyze: () => ({ size: 1, findings: [], defence: {}, offence: {} }) },
    'pages/BattlePage/insights/suggest.mjs': { suggest: () => [{ id: 'equip', apply: { type: 'equip', uid: 'a', itemId: 'leftovers' }, undo: { type: 'equip', uid: 'a', itemId: null } }] },
    'pages/BattlePage/insights/moves.mjs': realAdvice ? { moveAdvice } : { moveAdvice: () => [] },
    'pages/MyPokemonPage/build/useLearnset': { loadLearnset: loadLearnset ?? (async () => ({})) },
    'pages/MyPokemonPage/paths.mjs': { myPokemonPath: (id) => `/pokemon/${id}` },
    'pages/BattlePage/insights/copy.mjs': { ...copy, suggestionText: () => ({ title: 'Equip A' }) },
  }
  const source = fs.readFileSync(new URL('./TeamInsights.tsx', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } })
  const exports = {}
  new Function('require', 'exports', outputText)((id) => {
    assert.ok(id in modules, `Unexpected dependency: ${id}`)
    return { __esModule: true, ...modules[id] }
  }, exports)
  let scope = 'A', members = initialMembers
  function render(next = scope, nextMembers = members) {
    scope = next
    members = nextMembers
    cursor = 0
    tree = exports.default({ scope, members, candidates: [], slots: 6, roles: {}, nameOfUid: (id) => id, onTeam() {}, onRoles() {} })
    for (const effect of effects.splice(0)) effect()
    return tree
  }
  function nodes(node = tree) {
    if (!node || typeof node !== 'object') return []
    if (Array.isArray(node)) return node.flatMap(nodes)
    return [node, ...(node.props?.children === undefined ? [] : nodes(node.props.children))]
  }
  function button(label) { return nodes().find((n) => n.type === 'button' && n.props.children === label) }
  render()
  nodes().find((n) => n.props?.className === 'ti-toggle').props.onClick()
  render()
  return { render, button, resolve, reject, nodes }
}

for (const outcome of ['resolve', 'reject']) {
  test(`pending equip ${outcome} after switching team cannot restore old undo/error`, async () => {
    const h = harness()
    const running = h.button('Áp dụng').props.onClick()
    await Promise.resolve()
    h.render('B')
    h.render('B')
    if (outcome === 'resolve') h.resolve()
    else h.reject(new Error('old team error'))
    await running
    h.render('B')
    assert.equal(h.button('Hoàn tác'), undefined)
    assert.equal(h.nodes().find((n) => n.props?.role === 'alert'), undefined)
  })
}

test('switching A → B → A still invalidates the original pending completion', async () => {
  const h = harness()
  const running = h.button('Áp dụng').props.onClick()
  h.render('B')
  h.render('A')
  h.resolve()
  await running
  h.render('A')
  assert.equal(h.button('Hoàn tác'), undefined)
})

for (const outcome of ['resolve', 'reject']) {
  test(`pending undo ${outcome} after a team switch does not publish the old team's error`, async () => {
    let settle, fail, calls = 0
    const pendingUndo = new Promise((resolve, reject) => { settle = resolve; fail = reject })
    const h = harness({ holdItem: () => ++calls === 1 ? Promise.resolve() : pendingUndo })
    await h.button('Áp dụng').props.onClick()
    h.render()
    const running = h.button('Hoàn tác').props.onClick()
    await Promise.resolve()
    h.render('B')
    if (outcome === 'resolve') settle()
    else fail(new Error('old undo failed'))
    await running
    h.render('B')
    assert.equal(calls, 2)
    assert.equal(h.button('Hoàn tác'), undefined)
    assert.equal(h.nodes().find((n) => n.props?.role === 'alert'), undefined)
  })
}

const flush = () => new Promise((resolve) => setImmediate(resolve))
const member = (species) => ({ uid: 'same-individual', species, level: 30, moves: ['thunderbolt'] })
const ice = {
  learnset: [{ move: 'ice-beam', method: 'level-up', level: 10 }],
  moves: { 'ice-beam': { type: 'ice', power: 90, damageClass: 'special' } },
}

test('late learnset from the old species cannot overwrite the current species, even with the same UID', async () => {
  let oldResolve, currentResolve
  const old = new Promise((resolve) => { oldResolve = resolve })
  const current = new Promise((resolve) => { currentResolve = resolve })
  const h = harness({ initialMembers: [member(25)], realAdvice: true, loadLearnset: (species) => species === 25 ? old : current })
  h.render('B', [member(26)])
  currentResolve({ learnset: [], moves: {} })
  await flush()
  h.render()
  oldResolve(ice)
  await flush()
  h.render()
  assert.equal(h.nodes().filter((n) => n.type === 'a').length, 0)
})

test('the current species learnset still produces real advisory links', async () => {
  const h = harness({ initialMembers: [member(25)], realAdvice: true, loadLearnset: async () => ice })
  await flush()
  h.render()
  assert.equal(h.nodes().filter((n) => n.type === 'a').length, 1)
})

test('pending equip on the same team still exposes undo after success', async () => {
  const h = harness()
  const running = h.button('Áp dụng').props.onClick()
  h.resolve()
  await running
  h.render('A')
  assert.ok(h.button('Hoàn tác'))
})
