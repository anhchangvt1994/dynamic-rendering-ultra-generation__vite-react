import { chip, healTo } from './effects.mjs'
import { runHook } from './hooks.mjs'
import { effectiveSpeed } from './order.mjs'
import { isGrounded } from './conditions.mjs'
import { allActive } from './state.mjs'

const SAND_PROOF = ['rock', 'ground', 'steel']

const ordered = (state) => allActive(state).sort((a, b) => effectiveSpeed(state, b) - effectiveSpeed(state, a) || (a.uid < b.uid ? -1 : 1))

function countdown(state, key, events, name, side) {
  const holder = side == null ? state.field : state.field
  const v = side == null ? holder[key] : holder[key][side]
  if (!(v > 0)) return
  const next = v - 1
  if (side == null) holder[key] = next
  else holder[key][side] = next
  if (next === 0) events.push({ t: 'field', name, side, on: false })
}

/** The end-of-turn effects, in Showdown's residual order. */
export function endOfTurn(state, events) {
  const f = state.field
  const each = (fn) => ordered(state).forEach((c) => !c.fainted && fn(c))

  if (f.weather === 'sand') each((c) => !c.types.some((t) => SAND_PROOF.includes(t)) && chip(state, c, c.maxHp / 16, events, 'sand'))
  if (f.terrain === 'grassy') each((c) => isGrounded(state, c) && healTo(state, c, Math.floor(c.maxHp / 16), events, { cause: 'grassy' }))
  each((c) => {
    if (c.item === 'leftovers') healTo(state, c, Math.floor(c.maxHp / 16), events, { cause: 'leftovers' })
    else if (c.item === 'blacksludge') {
      if (c.types.includes('poison')) healTo(state, c, Math.floor(c.maxHp / 16), events, { cause: 'blacksludge' })
      else chip(state, c, c.maxHp / 8, events, 'blacksludge')
    }
  })
  each((c) => {
    const seeder = c.volatile.leechSeed && allActive(state).find((m) => m.uid === c.volatile.leechSeed)
    if (!seeder) return
    const d = chip(state, c, c.maxHp / 8, events, 'leechseed')
    if (d > 0) healTo(state, seeder, d, events, { cause: 'leechseed' })
  })
  each((c) => {
    if (c.status === 'psn') chip(state, c, c.maxHp / 8, events, 'poison')
    else if (c.status === 'tox') {
      chip(state, c, Math.max(1, Math.floor(c.maxHp / 16)) * Math.min(15, c.statusTurns), events, 'toxic')
      c.statusTurns = Math.min(15, c.statusTurns + 1)
    }
  })
  each((c) => c.status === 'brn' && chip(state, c, c.maxHp / 16, events, 'burn'))
  // (trap runs after burn)
  each((c) => {
    if (!(c.volatile.trap > 0)) return
    chip(state, c, c.maxHp / 8, events, 'trap')
    if (--c.volatile.trap <= 0) delete c.volatile.trap
  })

  each((c) => runHook(state, 'onResidual', { c, events }, [[c, 'self']]))

  // field timers
  if (f.weatherTurns > 0 && --f.weatherTurns === 0) {
    events.push({ t: 'weatherEnd', weather: f.weather })
    f.weather = null
  }
  for (const side of [0, 1]) {
    countdown(state, 'tailwind', events, 'tailwind', side)
    for (const k of Object.keys(f.screens[side])) {
      if (!(f.screens[side][k] > 0)) continue
      if (--f.screens[side][k] === 0) events.push({ t: 'field', name: k, side, on: false })
    }
  }
  countdown(state, 'trickRoom', events, 'trickroom')
  if (f.terrainTurns > 0 && --f.terrainTurns === 0) {
    events.push({ t: 'terrainEnd', terrain: f.terrain })
    f.terrain = null
  }
}
