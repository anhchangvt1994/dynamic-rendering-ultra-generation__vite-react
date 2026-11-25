import { MOVES } from '../../data/battle-data.mjs'
import { MATERIALS } from '../materials.mjs'
import { supportImpact } from '../moveVisuals.mjs'
import { archetypeRecipe } from './archetypes.mjs'
import { GATE_HEROES } from './hero/index.mjs'
import { EXTRA_HERO_IDS } from './hero/ids.mjs'
import { upgradeToHero } from './hero/upgrade.mjs'
import { recipeSignature } from './schema.mjs'

const HERO = new Map(GATE_HEROES.map((r) => [r.id, r]))
const CACHE = new Map()
const USED_SIGNATURES = new Map()

/** Register a hand-authored tier-S hero recipe. */
export function registerHero(recipe) {
  HERO.set(recipe.id, { ...recipe, tier: 'S' })
  CACHE.delete(recipe.id)
}

const EXTRA = new Set(EXTRA_HERO_IDS)
const LOADED = new Set()
export const hasHero = (id) => HERO.has(id) || EXTRA.has(id)
/** Every move id that has a tier-S recipe. */
export const HERO_IDS = [...GATE_HEROES.map((r) => r.id), ...EXTRA_HERO_IDS]
/** Build the tier-S recipes of just the moves in the two teams (called while the battle loads). Returns the ids it loaded. */
export function preloadRecipes(moveIds) {
  const out = []
  for (const id of new Set(moveIds)) if (hasHero(id)) { recipeFor(id); LOADED.add(id); out.push(id) }
  return out
}
export const loadedHeroes = () => [...LOADED]

const KEYWORD_ARCHETYPE = [
  [/beam|cannon|hyper|laser|solar|hydro-pump|flamethrower|fire-blast|ice-beam|signal-beam/, 'beam'],
  [/thunder|bolt|volt|zap|spark|shock|electro|discharge/, 'lightning'],
  [/quake|fissure|earth|tremor|magnitude|stomping|bulldoze/, 'quake'],
  [/surf|wave|muddy-water|lava-plume|heat-wave|discharge|snarl|dazzling-gleam/, 'sweep'],
  [/blizzard|hail|rain|meteor|draco|barrage|icicle|rock-slide|rock-blast|pin-missile|bullet|spike-cannon/, 'rain'],
  [/hurricane|twister|whirlpool|tornado|sandstorm|petal-blizzard|leaf-storm|fire-spin/, 'storm'],
  [/slash|cut|blade|claw|chop|scissor|razor|aerial-ace|air-cutter|night-slash|leaf-blade|psycho-cut|x-scissor/, 'slash'],
  [/bite|crunch|fang|jaw|chomp|gnaw/, 'bite'],
  [/punch|fist|palm|karate|chop|uppercut|close-combat|mach-punch|bullet-punch|drain-punch|focus-punch/, 'punch'],
  [/slam|tail|hammer|stomp|smash|crash|tackle|take-down|double-edge|headbutt|body-slam|heavy-slam|giga-impact/, 'slam'],
  [/drain|leech|absorb|giga-drain|mega-drain|dream-eater|parabolic|oblivion|horn-leech/, 'drain'],
  [/swap|split|psych-up|topsy-turvy|haze|clear-smog|spectral-thief/, 'swap'],
  [/dance|quiver|swords-dance|dragon-dance|calm-mind|nasty-plot|bulk-up|coil|shell-smash/, 'dance'],
  [/lob|bomb|ball|orb|sphere|sludge|mud|acid|rock-throw|seed-bomb|shadow-ball|aura-sphere|energy-ball|focus-blast/, 'lob'],
  [/swift|homing|magical-leaf|shock-wave|aerial|feint-attack|aura-sphere|smart-strike/, 'homing'],
  [/burst|explosion|self-destruct|eruption|nova|boomburst|hyper-voice/, 'burst'],
]

function pickArchetype(id, move) {
  if (!move) return 'projectile'
  if (move.cls === 'status') {
    const e = move.effect ?? {}
    if (e.weather) return 'weather'
    if (e.terrain) return 'terrain'
    const sup = supportImpact(move)
    if (sup === 'shield' || sup === 'dome') return 'shield'
    if (sup === 'heal' || sup === 'mend') return 'heal'
    if (e.copyBoosts || /swap|split|haze|topsy/.test(id)) return 'swap'
    if (/dance/.test(id)) return 'dance'
    if (sup === 'rise' || sup === 'sink' || e.boosts || e.selfBoosts) return 'power-up'
    return 'projectile'
  }
  if (move.spatial === 'melee') {
    for (const [re, arch] of KEYWORD_ARCHETYPE) if (re.test(id) && ['rush', 'slash', 'bite', 'punch', 'slam'].includes(arch)) return arch
    return 'rush'
  }
  for (const [re, arch] of KEYWORD_ARCHETYPE) {
    if (!re.test(id)) continue
    if (move.spatial === 'area' && ['rush', 'slash', 'bite', 'punch', 'slam'].includes(arch)) continue
    return arch
  }
  if (move.spatial === 'area') return 'burst'
  if (move.spatial === 'homing') return 'homing'
  return 'projectile'
}

/** Resolve the full recipe for any of the 797 moves (hero S-tier first, else generated A/B with unique signature). */
export function recipeFor(moveId) {
  if (HERO.has(moveId)) return HERO.get(moveId)
  if (CACHE.has(moveId)) return CACHE.get(moveId)
  const move = MOVES[moveId] ?? { id: moveId, type: 'normal', cls: 'physical', spatial: 'line', power: 50, effect: {} }
  const mat = MATERIALS[move.type] ?? MATERIALS.normal
  const arch = pickArchetype(moveId, move)
  let salt = 0
  let recipe = archetypeRecipe(arch, mat, move, salt)
  while (USED_SIGNATURES.has(recipeSignature(recipe)) && USED_SIGNATURES.get(recipeSignature(recipe)) !== moveId) {
    salt++
    recipe = archetypeRecipe(arch, mat, move, salt)
  }
  if (EXTRA.has(moveId)) { recipe = upgradeToHero(recipe, move); LOADED.add(moveId) }
  USED_SIGNATURES.set(recipeSignature(recipe), moveId)
  CACHE.set(moveId, recipe)
  return recipe
}

export { recipeSignature }
