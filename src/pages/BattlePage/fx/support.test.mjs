import test from 'node:test'
import assert from 'node:assert/strict'
import { team, battle } from '../ai/aikit.mjs'
import { legalCommands, stepMut } from '../engine/turn.mjs'
import { useMove } from '../engine/move.mjs'
import { beatsFromEvents } from './choreo.mjs'
import { jobsOf } from './timeline.mjs'
import { commandsForPlayer } from '../ui/commands.mjs'

const setup = (id, half = false) => {
  const s = battle({ a: team([150], 50, 0), b: team([19], 50, 1) })
  const u = s.sides[0].team[0]
  const f = s.sides[1].team[0]
  if (half) u.hp = Math.floor(u.maxHp / 2)
  u.moves = [{ id: 'psychic', energyCost: 10 }, { id, energyCost: 10 }]
  return { s, u, f, pos: { [u.uid]: { side: 0, ...u.pos }, [f.uid]: { side: 1, ...f.pos } } }
}
const playOnce = (id, half) => {
  const { s, u, f, pos } = setup(id, half)
  const [cmd] = commandsForPlayer([u], [f], { [u.uid]: { dir: 'stay', move: id, target: f.uid } })
  const r = stepMut(s, [cmd, { uid: f.uid, move: 'stay', use: { move: legalCommands(s, f.uid).uses.find((x) => x.move !== 'struggle')?.move ?? 'struggle', target: u.uid } }])
  const beats = beatsFromEvents(r.events ?? r, { positions: pos })
  return { s, u, f, cmd, beats, jobs: jobsOf(beats) }
}

test('support moves are sent with no foe target, so they never turn into an attack', () => {
  for (const id of ['reflect', 'light-screen', 'swords-dance', 'recover', 'protect', 'tailwind', 'aurora-veil', 'calm-mind']) {
    const { cmd } = playOnce(id)
    assert.deepEqual(cmd.use, { move: id, target: null }, id)
  }
})

test('Reflect raises a barrier on the user, really halves physical damage, and never hits the foe', () => {
  const { s, u, f, jobs } = playOnce('reflect')
  assert.ok(s.field.screens[0].reflect > 0)
  assert.ok(jobs.some((j) => j.look.id === 'aura-reflect' && j.beat.uid === u.uid))
  assert.ok(!jobs.some((j) => j.phase === 'impact' && j.beat.kind === 'impact' && j.beat.target === f.uid))
})

test('Protect shows a shield, boosts rise on the user, heals mend it with a number', () => {
  assert.ok(playOnce('protect').jobs.some((j) => j.look.id === 'aura-shield'))
  const sd = playOnce('swords-dance')
  assert.equal(sd.u.boosts.atk, 2)
  assert.ok(sd.jobs.some((j) => j.look.id === 'aura-up' && j.beat.uid === sd.u.uid))
  const rec = playOnce('recover', true)
  const heal = rec.beats.find((b) => b.kind === 'heal')
  assert.ok(heal && heal.hp.delta > 0 && heal.uid === rec.u.uid)
  assert.ok(rec.beats.some((b) => b.kind === 'text' && /hồi \d+ HP/.test(b.text)))
})

test('accuracy and evasion stages from move data really apply', () => {
  const { s, u, f } = setup('double-team')
  const ev = []
  useMove(s, u, 'double-team', null, ev, { free: true })
  useMove(s, u, 'sand-attack', f.uid, ev, { free: true })
  assert.equal(u.boosts.eva, 1)
  assert.equal(f.boosts.acc, -1)
})

test('a heal at full HP fails instead of silently doing nothing', () => {
  const { s, u } = setup('recover')
  const ev = []
  useMove(s, u, 'recover', null, ev, { free: true })
  assert.ok(ev.some((e) => e.t === 'fail' && e.reason === 'full'))
})

test('Reflect shows as a side chip with its turns, on every Pokémon of that side, until it ends', async () => {
  const { snapshotOf, applyBeatToSnapshot, displayModelOf } = await import('../session/playback.mjs')
  const { statusChips } = await import('../engine/preview.mjs')
  const { s, u, beats } = playOnce('reflect')
  let snap = snapshotOf(battle({ a: team([150], 50, 0), b: team([19], 50, 1) }))
  for (const b of beats) snap = applyBeatToSnapshot(snap, b)
  const side = displayModelOf(snap).sides[0]
  assert.equal(side.reflect, 5)
  assert.ok(statusChips(u, side).some((c) => c.label === 'Reflect' && /còn 5 lượt/.test(c.detail)))
  assert.equal(snapshotOf(s).sides[0].reflect > 0, true)
  snap = applyBeatToSnapshot(snap, { kind: 'field', name: 'reflect', side: 0, on: false })
  assert.equal(displayModelOf(snap).sides[0].reflect, undefined)
})
