import test from 'node:test'
import assert from 'node:assert/strict'
import { STAT_STYLE } from './stats.mjs'
import { boostJobs, healJobs, numbersOf, swapJobs, tickJobs } from './statFx.mjs'

const locate = (p) => (p ? { x: 140 + (p.side ?? 0) * 300, y: 150, w: 68, h: 68 } : { x: 140, y: 150, w: 68, h: 68 })
const ctx = { locate, positions: { a: { side: 0, lane: 1, col: 0 }, b: { side: 1, lane: 1, col: 0 } } }

test('a +2 attack boost gives 2 rising chevrons in the attack colour and a stamped sword icon', () => {
  const jobs = boostJobs({ at: 0.2, dur: 0.6, kind: 'boost', uid: 'a', stat: 'atk', stages: 2, factor: 2, source: { kind: 'move', id: 'swords-dance' } }, ctx)
  const chev = jobs.find((j) => j.params.frame === 'chevron')
  const stamp = jobs.find((j) => j.params.frame === 'stat-atk')
  assert.ok(chev && chev.params.count === 2 && chev.params.color === STAT_STYLE.atk.color && chev.params.gravity < 0)
  assert.ok(stamp && stamp.params.color === STAT_STYLE.atk.color)
})

test('a −1 defence drop gives a falling broken chevron and a crack', () => {
  const jobs = boostJobs({ at: 0.2, dur: 0.6, kind: 'boost', uid: 'b', stat: 'def', stages: -1, factor: 0.67, source: { kind: 'move', id: 'leer' } }, ctx)
  const chev = jobs.find((j) => j.params.frame === 'chevron')
  const crack = jobs.find((j) => j.params.frame === 'crack')
  assert.ok(chev && chev.params.gravity > 0 && chev.params.broken === true)
  assert.ok(crack && crack.params.color === STAT_STYLE.def.color)
})

test('Power Swap: icons fly from one Pokémon to the other; Haze: icons vanish in smoke', () => {
  const swap = swapJobs([
    { at: 0.2, dur: 0.6, act: 1, kind: 'boost', uid: 'a', stat: 'atk', stages: 2, source: { kind: 'move', id: 'power-swap' } },
    { at: 0.2, dur: 0.6, act: 1, kind: 'boost', uid: 'b', stat: 'atk', stages: -2, source: { kind: 'move', id: 'power-swap' } },
  ], ctx)
  assert.ok(swap.some((j) => j.primitive === 'ribbon' && j.params.from.x !== j.params.to.x))
  const haze = swapJobs([
    { at: 0.2, dur: 0.6, act: 2, kind: 'boost', uid: 'a', stat: 'atk', stages: -2, source: { kind: 'move', id: 'haze' } },
  ], ctx)
  assert.ok(haze.some((j) => j.primitive === 'flipbook' && j.params.frame === 'smoke-puff'))
})

test('Grassy Terrain heal uses leaves, Aqua Ring droplets, Leftovers crumbs, berries berries, drain ribbon; HP tweens over 300 ms', () => {
  for (const [source, expectFrame] of [
    [{ kind: 'terrain', id: 'grassy' }, 'leaf'],
    [{ kind: 'volatile', id: 'aquaring' }, 'droplet'],
    [{ kind: 'move', id: 'wish' }, 'star'],
    [{ kind: 'item', id: 'leftovers' }, 'crumb'],
    [{ kind: 'item', id: 'sitrusberry' }, 'berry'],
    [{ kind: 'move', id: 'recover' }, 'glint'],
  ]) {
    const jobs = healJobs({ at: 0.5, dur: 0.6, kind: 'heal', uid: 'a', hp: { uid: 'a', delta: 24 }, source }, ctx)
    assert.ok(jobs.some((j) => j.params.frame === expectFrame), JSON.stringify(source))
    assert.ok(jobs.some((j) => j.hpTweenMs === 300))
  }
  const drain = healJobs({ at: 0.5, dur: 0.6, kind: 'heal', uid: 'a', fromUid: 'b', hp: { uid: 'a', delta: 24 }, cause: 'drain', source: { kind: 'move', id: 'giga-drain' } }, ctx)
  assert.ok(drain.some((j) => j.primitive === 'ribbon'))
})

test('tickJobs maps indirect damage sources (burn, poison, sand, stealthrock, recoil)', () => {
  assert.ok(tickJobs({ at: 0, dur: 0.4, kind: 'tick', uid: 'a', cause: 'burn', source: { kind: 'status', id: 'brn' } }, ctx).some((j) => j.params.frame === 'flame'))
  assert.ok(tickJobs({ at: 0, dur: 0.4, kind: 'tick', uid: 'a', cause: 'poison', source: { kind: 'status', id: 'psn' } }, ctx).some((j) => j.params.frame === 'bubble-p'))
  assert.ok(tickJobs({ at: 0, dur: 0.4, kind: 'tick', uid: 'a', cause: 'sand', source: { kind: 'weather', id: 'sand' } }, ctx).some((j) => j.params.frame === 'dust'))
  assert.ok(tickJobs({ at: 0, dur: 0.4, kind: 'tick', uid: 'a', cause: 'stealthrock', source: { kind: 'side', id: 'stealthrock' } }, ctx).some((j) => j.primitive === 'shards'))
})

test('three numbers on one Pokémon within 0.3 s are stacked 18 px apart; indirect damage is one size smaller with source', () => {
  const nums = numbersOf([
    { at: 0.1, kind: 'impact', target: 'a', hp: { uid: 'a', delta: -45 }, pct: 45 },
    { at: 0.2, kind: 'tick', uid: 'a', hp: { uid: 'a', delta: -45 }, pct: 45, cause: 'burn', source: { kind: 'status', id: 'brn' } },
    { at: 0.25, kind: 'heal', uid: 'a', hp: { uid: 'a', delta: 12 }, pct: 12, source: { kind: 'terrain', id: 'grassy' } },
  ])
  assert.deepEqual(nums.map((n) => n.offsetY), [0, -18, -36])
  assert.equal(nums[0].size, 'lg')
  assert.equal(nums[1].size, 'md', 'indirect 45% steps down one size from lg to md')
  assert.match(nums[1].source, /Bỏng/)
  assert.match(nums[2].source, /Grassy Terrain/)
})
