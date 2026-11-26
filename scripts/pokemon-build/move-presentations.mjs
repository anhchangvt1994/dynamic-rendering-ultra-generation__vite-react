import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MOVES } from '../../src/pages/BattlePage/data/battle-data.mjs'
import { translateShortDesc } from './move-shortdesc-vi.mjs'

const PROTECT_MOVES = new Set([
  'protect', 'detect', 'endure', 'spiky-shield', 'baneful-bunker', 'king-s-shield',
  'obstruct', 'silk-trap', 'burning-bulwark', 'wide-guard', 'quick-guard', 'crafty-shield',
  'mat-block', 'safeguard', 'mist', 'reflect', 'light-screen', 'aurora-veil',
])
const FIELD_MOVES = new Set([
  'rain-dance', 'sunny-day', 'sandstorm', 'hail', 'snowscape',
  'electric-terrain', 'grassy-terrain', 'misty-terrain', 'psychic-terrain',
  'trick-room', 'gravity', 'magic-room', 'wonder-room', 'tailwind',
  'stealth-rock', 'spikes', 'toxic-spikes', 'sticky-web', 'mud-sport', 'water-sport', 'ion-deluge',
])
const HEAL_MOVES = new Set([
  'recover', 'roost', 'slack-off', 'soft-boiled', 'milk-drink', 'heal-order', 'moonlight',
  'morning-sun', 'synthesis', 'shore-up', 'rest', 'wish', 'life-dew', 'jungle-healing',
  'lunar-blessing', 'floral-healing', 'heal-pulse', 'purify', 'strength-sap', 'aqua-ring',
  'ingrain', 'leech-seed', 'swallow', 'revival-blessing',
])

function loadShowdownText(file = '.superpowers/showdown/text/moves.ts') {
  if (!fs.existsSync(file)) return {}
  const txt = fs.readFileSync(file, 'utf8')
  const out = {}
  const re = /^\t([a-z0-9]+):\s*\{([\s\S]*?)^\t\},/gm
  let m
  while ((m = re.exec(txt))) {
    const sd = /shortDesc:\s*"([^"]*)"/.exec(m[2])?.[1] ?? /shortDesc:\s*'([^']*)'/.exec(m[2])?.[1] ?? ''
    if (sd) out[m[1]] = sd
  }
  return out
}

const SD_TEXT = loadShowdownText()
const sdKeyOf = (id) => ({ 'vice-grip': 'visegrip' }[id] ?? id.replace(/-/g, ''))

export function buildPresentation(raw) {
  const m = MOVES[raw.name]
  const meta = raw.meta ?? {}
  const cls = raw.damage_class?.name ?? null
  const effects = new Set()
  if (cls && cls !== 'status') effects.add('damage')
  for (const s of raw.stat_changes ?? []) {
    if (s.change > 0) effects.add('buff')
    if (s.change < 0) effects.add('debuff')
  }
  if (meta.flinch_chance > 0 || (meta.ailment?.name && meta.ailment.name !== 'none')) effects.add('status')
  if (/sleep|asleep|burn|paralyz|poison|confus|flinch|infatuat|trap/i.test(SD_TEXT[sdKeyOf(raw.name)] ?? '')) effects.add('status')
  if (meta.healing > 0 || meta.drain > 0 || HEAL_MOVES.has(raw.name)) effects.add('heal')
  if (['field-effect', 'whole-field-effect'].includes(meta.category?.name) || FIELD_MOVES.has(raw.name) || m?.effect?.weather || m?.effect?.terrain || m?.effect?.pseudoWeather || m?.effect?.sideCondition) effects.add('field')
  if (m?.effect?.volatile === 'protect' || PROTECT_MOVES.has(raw.name)) effects.add('protect')

  const sdVi = translateShortDesc(SD_TEXT[sdKeyOf(raw.name)] ?? '')
  const lead = cls === 'physical' ? 'Gây sát thương vật lý.' : cls === 'special' ? 'Gây sát thương đặc biệt.' : ''
  const descriptionVi = [lead, sdVi].filter(Boolean).join(' ').trim() || 'Chưa có mô tả tiếng Việt cho chiêu này.'
  return {
    descriptionVi,
    class: cls,
    effects: [...effects].sort(),
    implemented: m ? !m.unsupported : null,
    source: `PokéAPI move/${raw.id}; Showdown text/moves.ts; battle metadata`,
    type: raw.type?.name ?? null,
    power: raw.power,
    accuracy: raw.accuracy,
    pp: raw.pp,
  }
}

export function generate(input = '.superpowers/pokeapi-build/move', output = 'src/pages/MyPokemonPage/build/move-presentations.json') {
  const catalogue = {}
  for (const file of fs.readdirSync(input).filter((f) => f.endsWith('.json')).sort()) {
    const raw = JSON.parse(fs.readFileSync(path.join(input, file), 'utf8'))
    catalogue[raw.name] = buildPresentation(raw)
  }
  for (const id of Object.keys(MOVES).sort()) {
    if (!catalogue[id]) {
      const sdVi = translateShortDesc(SD_TEXT[sdKeyOf(id)] ?? '')
      const lead = MOVES[id].cls === 'physical' ? 'Gây sát thương vật lý.' : MOVES[id].cls === 'special' ? 'Gây sát thương đặc biệt.' : ''
      catalogue[id] = {
        descriptionVi: [lead, sdVi].filter(Boolean).join(' ').trim() || 'Chưa có mô tả tiếng Việt cho chiêu này.',
        class: MOVES[id].cls,
        effects: MOVES[id].cls === 'status' ? [] : ['damage'],
        implemented: !MOVES[id].unsupported,
        source: 'Showdown text/moves.ts; battle metadata',
      }
    }
  }
  fs.writeFileSync(output, JSON.stringify(catalogue, null, 2) + '\n')
  return catalogue
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(`Generated ${Object.keys(generate()).length} move presentations`)
}
