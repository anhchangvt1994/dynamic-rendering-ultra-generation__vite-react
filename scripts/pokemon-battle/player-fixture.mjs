import { readFileSync } from 'node:fs'
import { projectLearnset } from '../../src/pages/MyPokemonPage/build/learnset.mjs'

/** Parse only the committed seed's INSERT format, never execute SQL. Fail closed on format drift. */
function tuples(sql, table, columns, tuplePattern, convert) {
  const blocks = [...sql.matchAll(new RegExp(`insert into public\\.${table}\\s*\\(${columns}\\)\\s*values\\s*([\\s\\S]*?)(?:on conflict|;)`, 'gi'))]
  if (!blocks.length) throw new Error(`Invalid player seed: missing ${table}`)
  return blocks.flatMap(block => {
    const body = block[1]
    const matches = [...body.matchAll(tuplePattern)]
    const rest = body.replace(tuplePattern, '').replace(/[\s,]/g, '')
    if (!matches.length || rest) throw new Error(`Invalid player seed tuples: ${table}`)
    return matches.map(convert)
  })
}

export function parsePlayerSeed(sql) {
  const rows = tuples(sql, 'pokemon_learnset', 'species,\\s*move,\\s*method,\\s*level',
    /\((\d+),\s*'([a-z0-9-]+)',\s*'(level-up|machine|egg|tutor)',\s*(null|\d+)\)/g,
    m => ({ species: Number(m[1]), move: m[2], method: m[3], level: m[4] === 'null' ? null : Number(m[4]) }))
  const machines = tuples(sql, 'pokemon_machines', 'item_id,\\s*move',
    /\('([a-z0-9-]+)',\s*'([a-z0-9-]+)'\)/g,
    m => ({ item_id: m[1], move: m[2] }))
  const grouped = new Map()
  for (const row of rows) {
    if (!grouped.has(row.species)) grouped.set(row.species, [])
    grouped.get(row.species).push(row)
  }
  for (const [species, entries] of grouped) grouped.set(species, projectLearnset(entries, machines))
  return grouped
}

/** Snapshot of the repository seed, NOT a read of the deployed database. No process-global mutable cache. */
export function loadPlayerSeed() {
  return parsePlayerSeed(readFileSync(new URL('../../supabase/seed/pokemon_build_v1.sql', import.meta.url), 'utf8'))
}

/** Opt-in copy: legacy generators and their existing datasets remain unchanged. */
export function attachPlayerLearnsets(team, learnsets) {
  const copy = structuredClone(team)
  for (const member of copy) {
    const rows = learnsets.get(member.species)
    if (!Array.isArray(rows)) throw new Error(`Missing player learnset for species ${member.species}`)
    member.build = { ...member.build, battleLearnset: structuredClone(rows) }
  }
  return copy
}
