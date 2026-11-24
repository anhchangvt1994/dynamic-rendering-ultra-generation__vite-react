// Builds src/pages/BattlePage/data/battle-data.mjs from the PokéAPI cache (.superpowers/pokeapi-build)
// and Pokémon Showdown's data/moves.ts (MIT, pinned commit). Run: node scripts/pokemon-battle/build-battle-data.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fetchShowdown, SHOWDOWN_COMMIT } from './fetch-showdown.mjs'
import { classifySpatial } from './classify.mjs'
import { HANDLED } from '../../src/pages/BattlePage/engine/handled.mjs'

const API = path.resolve('.superpowers/pokeapi-build')
const OUT = path.resolve('src/pages/BattlePage/data/battle-data.mjs')
// Moves whose defining drawback or condition the engine does not play: offering them would be a lie.
const DROPPED_DRAWBACK = new Set(['explosion', 'self-destruct', 'misty-explosion', 'memento', 'steel-beam', 'high-jump-kick', 'jump-kick', 'supercell-slam', 'axe-kick', 'focus-punch', 'beak-blast', 'shell-trap', 'thunderclap', 'upper-hand', 'outrage', 'thrash', 'petal-dance', 'raging-fury', 'belch', 'last-resort', 'final-gambit', 'mind-blown', 'chloroblast', 'rest', 'snore', 'spit-up', 'synchronoise', 'poltergeist', 'steel-roller', 'dream-eater-x'])
// moves whose effect the engine plays by id (Showdown codes them as callbacks the parser cannot read)
const COPY_BOOSTS = new Set(['psych-up'])
const SUPPORTED_VOLATILE = new Set(['confusion', 'leechseed', 'focusenergy', 'protect', 'flinch'])
const SUPPORTED_SIDE = new Set(['tailwind', 'reflect', 'lightscreen', 'auroraveil', 'stealthrock', 'spikes', 'toxicspikes'])
const SUPPORTED_WEATHER = new Set(['raindance', 'sunnyday', 'sandstorm', 'snowscape', 'hail'])
const SUPPORTED_TERRAIN = new Set(['electricterrain', 'grassyterrain', 'mistyterrain', 'psychicterrain'])
const ULTRA_BEASTS = new Set([793, 794, 795, 796, 797, 798, 799, 803, 804, 805, 806])

/** Showdown's moves.ts → { sdId: { key: rawChunk } } (top-level keys of each move, 2-tab indent). */
export function parseShowdownMoves(text) {
  const moves = {}
  let cur = null
  let key = null
  for (const line of text.split('\n')) {
    const head = /^\t([a-z0-9]+): \{$/.exec(line)
    if (head) {
      cur = moves[head[1]] = {}
      key = null
      continue
    }
    if (!cur) continue
    if (line === '\t},') {
      cur = null
      continue
    }
    const k = /^\t\t([A-Za-z0-9_]+)(?::|\()/.exec(line)
    if (k) {
      key = k[1]
      cur[key] = line.slice(2)
    } else if (key && line.startsWith('\t\t')) cur[key] += '\n' + line.slice(2)
  }
  return moves
}

const str = (c) => (c ? /['"]([^'"]*)['"]/.exec(c)?.[1] : undefined)
const num = (c) => (c ? Number(/(-?\d+)/.exec(c)?.[1]) : undefined)
const pair = (c) => {
  const m = c && /\[\s*(\d+)\s*,\s*(\d+)\s*\]/.exec(c)
  return m ? [Number(m[1]), Number(m[2])] : null
}
const boostsOf = (c) => {
  const body = c && /boosts:\s*\{([^}]*)\}/.exec(c)?.[1]
  if (!body) return null
  return Object.fromEntries([...body.matchAll(/(\w+):\s*(-?\d+)/g)].map((m) => [m[1], Number(m[2])]))
}
const secondaryOf = (chunk) => {
  const one = (t) => {
    const s = { chance: num(/chance:\s*(\d+)/.exec(t)?.[0]) ?? 100 }
    const status = /\bstatus:\s*'(\w+)'/.exec(t)?.[1]
    const volatile = /volatileStatus:\s*'(\w+)'/.exec(t)?.[1]
    const own = /self:\s*\{[\s\S]*?boosts:\s*\{([^}]*)\}/.exec(t)
    if (status) s.status = status
    if (volatile) s.volatile = volatile
    if (own) s.self = boostsOf(`boosts:{${own[1]}}`)
    else {
      const b = boostsOf(t)
      if (b) s.boosts = b
    }
    return s
  }
  if (!chunk || /^secondary: null/.test(chunk)) return []
  if (chunk.startsWith('secondaries')) return [...chunk.slice(chunk.indexOf('[') + 1).matchAll(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g)].map((m) => one(m[0]))
  return [one(chunk)]
}

/** A status move is playable only if every effect it carries is one the engine applies. */
function playableStatus(m) {
  const e = m.effect
  const known = Boolean(e.copyBoosts || e.status || e.boosts || e.weather || e.terrain || e.pseudoWeather || e.sideCondition || e.volatile || m.heal)
  if (!known) return false
  if (e.volatile && !SUPPORTED_VOLATILE.has(e.volatile)) return false
  if (e.sideCondition && !SUPPORTED_SIDE.has(e.sideCondition)) return false
  if (e.weather && !SUPPORTED_WEATHER.has(e.weather)) return false
  if (e.terrain && !SUPPORTED_TERRAIN.has(e.terrain)) return false
  if (e.pseudoWeather && e.pseudoWeather !== 'trickroom') return false
  return true
}

const API_STAT = { attack: 'atk', defense: 'def', 'special-attack': 'spa', 'special-defense': 'spd', speed: 'spe', accuracy: 'acc', evasion: 'eva' }
/** PokéAPI's own description of a move's effect: category, ailment, stat changes and who they land on. */
export function officialOf(api) {
  const meta = api?.meta ?? {}
  const changes = Object.fromEntries((api?.stat_changes ?? []).map((c) => [API_STAT[c.stat.name] ?? c.stat.name, c.change]))
  return {
    category: meta.category?.name ?? 'unique',
    ailment: meta.ailment?.name && meta.ailment.name !== 'none' ? meta.ailment.name : null,
    stats: Object.keys(changes).length ? changes : null,
    statChance: meta.stat_chance ?? 0,
    healing: meta.healing ?? 0,
    drain: meta.drain ?? 0,
    target: api?.target?.name ?? null,
  }
}

export function buildMove(id, sd, apiMove) {
  const flags = [...(/flags:\s*\{([^}]*)\}/.exec(sd.flags)?.[1].matchAll(/(\w+):/g) ?? [])].map((m) => m[1])
  const accRaw = sd.accuracy ? /accuracy:\s*(true|\d+)/.exec(sd.accuracy)?.[1] : '100'
  const acc = accRaw === 'true' ? true : Number(accRaw)
  const cls = str(sd.category).toLowerCase()
  const target = str(sd.target)
  const multi = sd.multihit && (pair(sd.multihit) ?? [num(sd.multihit), num(sd.multihit)])
  const effect = {}
  for (const [k, field] of [['status', 'status'], ['volatile', 'volatileStatus'], ['weather', 'weather'], ['terrain', 'terrain'], ['sideCondition', 'sideCondition'], ['pseudoWeather', 'pseudoWeather']]) {
    const v = str(sd[field])
    if (v && !/^secondar/.test(field)) effect[k] = v.toLowerCase()
  }
  const own = boostsOf(sd.boosts)
  if (own) effect.boosts = own
  // Showdown puts the user's own stat change either in `self.boosts` or, unaffected by Sheer Force's secondary rule, in `selfBoost.boosts`
  const selfBoost = boostsOf(sd.selfBoost) ?? (sd.self && boostsOf(sd.self))
  if (selfBoost) effect.selfBoosts = selfBoost
  const damage = sd.damage ? (/'level'/.test(sd.damage) ? 'level' : num(sd.damage)) : null
  const move = {
    id,
    name: str(sd.name),
    type: str(sd.type).toLowerCase(),
    cls,
    power: num(sd.basePower) || 0,
    acc,
    pp: num(sd.pp) ?? apiMove.pp,
    priority: num(sd.priority) ?? 0,
    target,
    flags,
    secondary: secondaryOf(sd.secondary ?? sd.secondaries),
    crit: num(sd.critRatio) ?? 1,
    willCrit: /true/.test(sd.willCrit ?? ''),
    multihit: multi ?? null,
    recoil: pair(sd.recoil),
    drain: pair(sd.drain),
    heal: pair(sd.heal),
    fixed: damage,
    ohko: Boolean(sd.ohko),
    unsupported: /basePowerCallback|damageCallback|selfSwitch|forceSwitch/.test(Object.keys(sd).join(' ')) || undefined,
    effect,
    // the official classification (PokéAPI meta): what the move does, never guessed from its name
    official: officialOf(apiMove),
  }
  if (COPY_BOOSTS.has(id)) move.effect.copyBoosts = true
  move.spatial = classifySpatial(move)
  if (DROPPED_DRAWBACK.has(id) || /selfdestruct|mindBlownRecoil|hasCrashDamage|beforeMoveCallback|lockedmove/.test(Object.keys(sd).join(' ') + (sd.self ?? ''))) move.unsupported = true
  if (move.cls === 'status' && !playableStatus(move)) move.unsupported = true
  // a move the engine plays by id is playable whatever Showdown codes as a callback
  if (HANDLED.includes(id)) delete move.unsupported
  return move
}

export async function build() {
  const sdMoves = parseShowdownMoves(await fetchShowdown('moves.ts'))
  const moves = {}
  const skipped = []
  for (const file of fs.readdirSync(path.join(API, 'move')).sort()) {
    const api = JSON.parse(fs.readFileSync(path.join(API, 'move', file), 'utf8'))
    const id = api.name
    // PokéAPI and Showdown spell a few ids differently
    const sd = sdMoves[id.replace(/-/g, '')] ?? sdMoves[{ 'vice-grip': 'visegrip' }[id]]
    if (!sd) { skipped.push(id); continue }
    // a move Gen 9 dropped is still on the Pokémon's own move list: it stays playable (only fan-made CAP/Custom moves go)
    if (/^(CAP|Custom)$/.test(sd.isNonstandard ?? '')) { skipped.push(id); continue }
    if (!sd.name || !sd.type || !sd.category) { skipped.push(id); continue }
    moves[id] = buildMove(id, sd, api)
  }
  const species = {}
  for (let id = 1; id <= 1025; id++) {
    const p = JSON.parse(fs.readFileSync(path.join(API, 'pokemon', `${id}.json`), 'utf8'))
    const s = JSON.parse(fs.readFileSync(path.join(API, 'pokemon-species', `${id}.json`), 'utf8'))
    species[id] = {
      types: p.types.sort((a, b) => a.slot - b.slot).map((t) => t.type.name),
      weight: p.weight,
      sd: s.name.replace(/[^a-z0-9]/g, ''),
      base: ['hp', 'attack', 'defense', 'special-attack', 'special-defense', 'speed'].map((n) => p.stats.find((x) => x.stat.name === n).base_stat),
      abilities: p.abilities.filter((a) => !a.is_hidden).sort((a, b) => a.slot - b.slot).map((a) => a.ability.name.replace(/-/g, '')),
      legendary: Boolean(s.is_legendary || s.is_mythical || ULTRA_BEASTS.has(id)),
    }
  }
  const header = `// Generated by scripts/pokemon-battle/build-battle-data.mjs — do not edit by hand.\n// Move data derived from Pokémon Showdown (MIT, commit ${SHOWDOWN_COMMIT.slice(0, 7)}) and PokéAPI.\n`
  fs.writeFileSync(OUT, `${header}export const MOVES = ${JSON.stringify(moves)}\nexport const SPECIES = ${JSON.stringify(species)}\n`)
  return { moves: Object.keys(moves).length, skipped }
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const r = await build()
  console.log(`moves ${r.moves}, skipped ${r.skipped.length}`)
}
