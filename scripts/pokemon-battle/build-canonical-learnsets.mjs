#!/usr/bin/env node
/**
 * Compiles compact indexed canonical supported learnsets from supabase/seed/pokemon_build_v1.sql
 * so generated NPCs/leaders/wild Pokémon only use moves their species can legally learn.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MOVES } from '../../src/pages/BattlePage/data/battle-data.mjs'

const ROOT = resolve(new URL('../..', import.meta.url).pathname)
const sql = readFileSync(resolve(ROOT, 'supabase/seed/pokemon_build_v1.sql'), 'utf8')
const start = sql.indexOf('insert into public.pokemon_learnset')
const end = sql.indexOf('insert into public.pokemon_machines', start)
const slice = sql.slice(start, end > 0 ? end : undefined)

const bySpecies = {}
const re = /\((\d+),\s*'([^']+)'/g
let m
while ((m = re.exec(slice)) !== null) {
  const sp = Number(m[1]), mv = m[2]
  if (!MOVES[mv] || MOVES[mv].unsupported) continue
  ;(bySpecies[sp] ??= new Set()).add(mv)
}

const moves = [...new Set(Object.values(bySpecies).flatMap((s) => [...s]))].sort()
const idx = Object.fromEntries(moves.map((id, i) => [id, i]))
const learnsets = {}
for (const [sp, set] of Object.entries(bySpecies)) {
  learnsets[sp] = [...set].sort().map((id) => idx[id])
}

writeFileSync(resolve(ROOT, 'src/pages/BattlePage/data/canonicalLearnsets.json'), JSON.stringify({ moves, learnsets }))
console.log(`Compiled ${Object.keys(learnsets).length} species, ${moves.length} unique moves.`)
