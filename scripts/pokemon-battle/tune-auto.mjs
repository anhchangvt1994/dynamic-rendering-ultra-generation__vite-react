#!/usr/bin/env node
/**
 * Offline self-play evaluator & coordinate-search weight tuner for Auto Battle.
 * Optimizes generalized `AUTO_WEIGHTS` across move choice, movement/positioning, and board evaluation
 * using disjoint training and held-out validation battle suites (1v1 & 2v2 vs npc/gym/elite4).
 */
import { speciesPool, team } from '../../src/pages/BattlePage/ai/aikit.mjs'
import { aiLevel } from '../../src/pages/BattlePage/ai/levels.mjs'
import { chooseCommands } from '../../src/pages/BattlePage/ai/search.mjs'
import { replacementCommands } from '../../src/pages/BattlePage/ai/policy.mjs'
import { AUTO_WEIGHTS } from '../../src/pages/BattlePage/engine/autoWeights.mjs'
import { decideAutoCommands, decideAutoReplacement } from '../../src/pages/BattlePage/engine/auto.mjs'
import { defaultAutoConfig } from '../../src/pages/BattlePage/auto/schema.mjs'
import { selectOpeningFormation } from '../../src/pages/BattlePage/auto/formation.mjs'
import { createBattle } from '../../src/pages/BattlePage/engine/state.mjs'
import { stepMut } from '../../src/pages/BattlePage/engine/turn.mjs'

const POOL = speciesPool({ types: [], level: 50 })
const STRUCTURED = [
  [143, 65, 68, 94],  // Snorlax (tank) + Alakazam (ranged) + Machamp (brawler) + Gengar (disruptor)
  [9, 25, 6, 3],      // Blastoise + Pikachu + Charizard + Venusaur
  [131, 149, 59, 130],// Lapras + Dragonite + Arcanine + Gyarados
]

function buildSuite(offset, count) {
  const cases = []
  const kinds = ['npc', 'gym', 'elite4']
  for (let i = 0; i < count; i++) {
    const g = offset + i
    const mode = i % 4 === 0 ? '1v1' : '2v2'
    const kind = kinds[i % kinds.length]
    const useStruct = i % 3 === 0
    const aSp = useStruct
      ? STRUCTURED[Math.floor(i / 3) % STRUCTURED.length].filter((id) => POOL.includes(id))
      : [0, 1, 2, 3].map((k) => POOL[(g * (7 + k * 6) + k * 5) % POOL.length])
    const finalA = aSp.length >= 4 ? aSp.slice(0, 4) : [0, 1, 2, 3].map((k) => POOL[(g * (7 + k * 6) + k * 5) % POOL.length])
    const bSp = [0, 1, 2, 3].map((k) => POOL[(g * (11 + k * 4) + k * 3 + 1) % POOL.length])
    cases.push({ seed: g, mode, kind, aSp: finalA, bSp })
  }
  return cases
}

function runSuite(cases, weights) {
  let wins = 0, losses = 0, draws = 0, edgeSum = 0
  for (const c of cases) {
    const tA = team(c.aSp, 50, 0, c.seed)
    const tB = team(c.bSp, 50, 1, c.seed + 77)
    const cfg = defaultAutoConfig()
    const form = selectOpeningFormation(tA, tB, c.mode, cfg)
    const s = createBattle({
      seed: c.seed,
      mode: c.mode,
      sides: [{ name: 'Auto', team: tA }, { name: 'Foe', team: tB }],
      terrain: 'grass',
      startCol: 1,
      opening: [{ active: form.activeUids, positions: form.positions }, null],
    })
    const lvl = aiLevel(c.kind)
    const lastSwitched = {}
    for (let turn = 0; turn < 100 && !s.over; turn++) {
      if (s.phase === 'replace') {
        const p0 = s.pending.filter((p) => p.side === 0)
        const p1 = s.pending.filter((p) => p.side === 1)
        const cmds = []
        if (p0.length) decideAutoReplacement(s, p0, cfg, { weights }).forEach((pk) => cmds.push({ replace: { side: 0, uid: pk.uid, pos: pk.pos } }))
        if (p1.length) cmds.push(...replacementCommands({ ...s, pending: p1 }))
        stepMut(s, cmds)
        continue
      }
      const { commands: c0 } = decideAutoCommands(s, cfg, { lastSwitched, weights, maxJoints: 10, maxReplies: 2 })
      const c1 = chooseCommands(s, 1, { ...lvl, seed: c.seed * 977 + turn })
      for (const cmd of c0) if (cmd.switch) {
        const slot = s.sides[0].active.indexOf(cmd.uid)
        if (slot >= 0) lastSwitched[slot] = s.turn + 1
      }
      stepMut(s, [...c0, ...c1])
    }
    const w = s.over?.winner ?? 'draw'
    if (w === 0) wins++; else if (w === 1) losses++; else draws++
    const share = (i) => s.sides[i].team.reduce((t, m) => t + m.hp / m.maxHp, 0) / s.sides[i].team.length
    edgeSum += share(0) - share(1)
  }
  const n = cases.length
  const winRate = (wins + draws * 0.5) / n
  const avgEdge = edgeSum / n
  return { wins, losses, draws, winRate, avgEdge, objective: winRate * 100 + avgEdge * 25 }
}

const trainCases = buildSuite(1, 24)
const valCases = buildSuite(500, 24)

const baseTrain = runSuite(trainCases, AUTO_WEIGHTS)
const baseVal = runSuite(valCases, AUTO_WEIGHTS)
console.log('BASELINE TRAIN:', baseTrain)
console.log('BASELINE VAL  :', baseVal)

if (process.argv.includes('--tune')) {
  const keys = [
    'moveDmgScale', 'moveKoMin', 'moveSetupBase', 'moveHealUrgent', 'moveProtectThreat',
    'posCover', 'posMeleeProgress', 'riskScale', 'evalHp', 'evalAlive', 'evalSwitchPenalty',
  ]
  const best = { ...AUTO_WEIGHTS }
  let bestObj = baseTrain.objective
  for (const k of keys) {
    const orig = best[k]
    for (const mult of [0.75, 1.25, 1.5]) {
      const cand = { ...best, [k]: +(orig * mult).toFixed(2) }
      const r = runSuite(trainCases, cand)
      if (r.objective > bestObj + 0.15) {
        bestObj = r.objective
        best[k] = cand[k]
        console.log(`IMPROVED ${k}: ${orig} -> ${cand[k]}`, r)
      }
    }
  }
  const tunedVal = runSuite(valCases, best)
  console.log('TUNED VAL     :', tunedVal)
  console.log('TUNED WEIGHTS :', JSON.stringify(best, null, 2))
}
