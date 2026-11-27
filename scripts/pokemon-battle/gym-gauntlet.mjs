#!/usr/bin/env node
/**
 * Plays the Auto Battle player team against every gym / elite4 / champion / kahuna encounter exactly as the game builds
 * them (buildEncounter + aiLevel), and writes per-battle diagnostics so weak spots of Auto can be read from data.
 * Usage: node gym-gauntlet.mjs [--level 60] [--species 143,65,68] [--shard k/n] [--out file.json] [--kind gym,elite4]
 */
import { writeFileSync } from 'node:fs'
import { GYMS } from '../../src/pages/MapPage/data/gyms.mjs'
import { buildEncounter } from '../../src/pages/BattlePage/encounter.mjs'
import { generateNpcTeam } from '../../src/pages/BattlePage/engine/npcTeams.mjs'
import { aiLevel } from '../../src/pages/BattlePage/ai/levels.mjs'
import { chooseCommands } from '../../src/pages/BattlePage/ai/search.mjs'
import { commandsForSide, replacementCommands } from '../../src/pages/BattlePage/ai/policy.mjs'
import { decideAutoCommands, decideAutoReplacement } from '../../src/pages/BattlePage/engine/auto.mjs'
import { defaultAutoConfig } from '../../src/pages/BattlePage/auto/schema.mjs'
import { selectOpeningFormation } from '../../src/pages/BattlePage/auto/formation.mjs'
import { createBattle } from '../../src/pages/BattlePage/engine/state.mjs'
import { stepMut } from '../../src/pages/BattlePage/engine/turn.mjs'
import { START_COL } from '../../src/pages/BattlePage/engine/constants.mjs'

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def }
const LEVEL = Number(arg('level', 60))
const SPECIES = arg('species', '143,65,68').split(',').map(Number)
const [SHARD, SHARDS] = arg('shard', '0/1').split('/').map(Number)
const KINDS = new Set(arg('kind', 'gym,kahuna,elite4,champion').split(','))
const POLICY = arg('policy', 'auto')
const OUT = arg('out', `/tmp/gauntlet-${SHARD}.json`)

const playerTeam = generateNpcTeam({ seed: 7, species: SPECIES, playerLevel: LEVEL, count: SPECIES.length, side: 0, prefix: 'p', item: false })
const cfg = defaultAutoConfig()
const targets = GYMS.filter((g, i) => KINDS.has(g.kind) && i % SHARDS === SHARD)

function playOne(gym) {
  const enc = buildEncounter({
    pick: { kind: 'gym', id: gym.id },
    playerTeam: structuredClone(playerTeam),
    playerLevel: LEVEL,
    seed: 11,
    mapContext: { gyms: GYMS, npcs: [], zoneKind: 'grass', regionId: gym.region },
  })
  if (enc.blocked) return { id: gym.id, kind: gym.kind, blocked: enc.blocked }
  const form = selectOpeningFormation(enc.sides[0].team, enc.sides[1].team, enc.mode, cfg, { startCol: START_COL })
  const s = createBattle({
    seed: 11, mode: enc.mode, sides: enc.sides, terrain: enc.arena, startCol: START_COL,
    opening: form?.activeUids?.length ? [{ active: form.activeUids, positions: form.positions }, null] : null,
  })
  const lvl = aiLevel(enc.ai)
  const lastSwitched = {}
  const stat = { moves: {}, miss: {}, switches: 0, faintsMine: [], faintsFoe: [], dmgDealt: 0, dmgTaken: 0, immune: 0, protectUses: 0, turns: 0 }
  const mine = new Set(s.sides[0].team.map((c) => c.uid))
  const note = (events) => {
    for (const e of events) {
      if (e.t === 'move' && mine.has(e.uid)) {
        stat.moves[e.move] = (stat.moves[e.move] ?? 0) + 1
        if (/protect|detect|shield|bunker|obstruct|silk|bulwark|endure/.test(e.move)) stat.protectUses++
      }
      if (e.t === 'damage') {
        if (mine.has(e.uid)) stat.dmgTaken += e.amount ?? 0
        else stat.dmgDealt += e.amount ?? 0
      }
      if (e.t === 'miss' && mine.has(e.uid)) stat.miss[e.reason] = (stat.miss[e.reason] ?? 0) + 1
      if (e.t === 'immune' && !mine.has(e.uid)) stat.immune++
      if (e.t === 'faint') (mine.has(e.uid) ? stat.faintsMine : stat.faintsFoe).push([e.uid, stat.turns])
    }
  }
  for (let turn = 0; turn < 150 && !s.over; turn++) {
    stat.turns = turn
    if (s.phase === 'replace') {
      const p0 = s.pending.filter((p) => p.side === 0)
      const p1 = s.pending.filter((p) => p.side === 1)
      const cmds = []
      if (p0.length && POLICY === 'auto') decideAutoReplacement(s, p0, cfg).forEach((pk) => cmds.push({ replace: { side: 0, uid: pk.uid, pos: pk.pos } }))
      else if (p0.length) cmds.push(...replacementCommands({ ...s, pending: p0 }))
      if (p1.length) cmds.push(...replacementCommands({ ...s, pending: p1 }))
      note(stepMut(s, cmds))
      continue
    }
    const c0 = POLICY === 'auto' ? decideAutoCommands(s, cfg, { lastSwitched }).commands
      : POLICY === 'search' ? chooseCommands(s, 0, { ...lvl, seed: 5 * 977 + turn })
      : commandsForSide(s, 0)
    const c1 = chooseCommands(s, 1, { ...lvl, seed: 11 * 977 + turn })
    for (const c of c0) if (c.switch) {
      stat.switches++
      const slot = s.sides[0].active.indexOf(c.uid)
      if (slot >= 0) lastSwitched[slot] = s.turn + 1
    }
    note(stepMut(s, [...c0, ...c1]))
  }
  const share = (i) => s.sides[i].team.reduce((t, m) => t + m.hp / m.maxHp, 0) / s.sides[i].team.length
  return {
    id: gym.id, kind: gym.kind, leader: gym.leader, type: gym.type, mode: enc.mode,
    foes: enc.sides[1].team.map((c) => ({ species: c.species, level: c.level })),
    winner: s.over?.winner ?? 'timeout', edge: +(share(0) - share(1)).toFixed(3), ...stat,
  }
}

const results = []
for (const gym of targets) {
  const t0 = Date.now()
  try { results.push(playOne(gym)) } catch (e) { results.push({ id: gym.id, kind: gym.kind, error: String(e?.message ?? e) }) }
  const r = results[results.length - 1]
  console.log(`[${SHARD}] ${gym.id} ${r.winner ?? r.error ?? r.blocked} turns=${r.turns} ${(Date.now() - t0) / 1000}s`)
}
writeFileSync(OUT, JSON.stringify({ level: LEVEL, species: SPECIES, results }, null, 1))
