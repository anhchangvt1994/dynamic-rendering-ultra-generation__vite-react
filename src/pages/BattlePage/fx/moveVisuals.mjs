import { MOVES } from '../data/battle-data.mjs'

/**
 * One authored look per move id. A look is three phases (cast at the user, a path to the target, an impact) plus a
 * parameter set that is unique to the id. Iconic moves are hand-picked in SIGNATURE; the rest are composed from
 * naming families and type habits, then seeded by the id so no two moves share the same signature.
 */
export const CASTS = ['gather', 'orbit', 'flare', 'pillar', 'crouch', 'static', 'sigil']
export const PATHS = ['beam', 'spiral', 'bolt', 'arc', 'orbs', 'wave', 'shards', 'rush', 'rain', 'boomerang', 'swarm', 'comet', 'helix', 'ribbon', 'none']
export const IMPACTS = ['burst', 'ring', 'xslash', 'claw', 'fist', 'jaws', 'quake', 'pillar', 'bloom', 'implode', 'glitter', 'shatter', 'dome', 'rise', 'sink', 'mend', 'lotus', 'starburst', 'ripple']
export const EASES = ['out', 'in', 'inout', 'snap', 'bounce', 'linear']

export const TYPE_COLOR = {
  fire: '#ff7a2f', water: '#3fa7ff', ice: '#52e0ff', electric: '#ffd92e', grass: '#6edc5a', poison: '#b45fe0', ground: '#e8a23a', rock: '#c79a5a',
  flying: '#92b2ff', psychic: '#ff6fa3', bug: '#a8c43c', ghost: '#8a62d6', dragon: '#7a5cff', dark: '#8a4dff', steel: '#6fd3ff', fairy: '#ff9fdc',
  fighting: '#ff4a36', normal: '#ffc43d',
}

export const TYPE_ACCENT = {
  fire: '#ffe14a', water: '#b8f1ff', ice: '#ffffff', electric: '#fff8b0', grass: '#d8ff7a', poison: '#ff7ad9', ground: '#fff0b8', rock: '#e8dcc8',
  flying: '#e6f0ff', psychic: '#ffd1f0', bug: '#eaff8a', ghost: '#c8a8ff', dragon: '#7af0ff', dark: '#ff5a7a', steel: '#ffffff', fairy: '#ffffff',
  fighting: '#ffd24a', normal: '#ffffff',
}

const fnv = (text) => {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}
const mulberry = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// hand-picked looks of well-known moves: [cast, path, impact]
const SIGNATURE = {
  flamethrower: ['flare', 'spiral', 'burst'], 'fire-blast': ['flare', 'orbs', 'ring'], ember: ['static', 'orbs', 'burst'], 'fire-punch': ['flare', 'rush', 'fist'],
  thunderbolt: ['static', 'bolt', 'burst'], thunder: ['pillar', 'bolt', 'pillar'], 'thunder-punch': ['static', 'rush', 'fist'], 'volt-switch': ['static', 'bolt', 'ring'],
  surf: ['crouch', 'wave', 'ring'], 'hydro-pump': ['gather', 'beam', 'burst'], 'water-gun': ['gather', 'orbs', 'burst'], 'aqua-tail': ['crouch', 'rush', 'quake'],
  'ice-beam': ['gather', 'beam', 'shatter'], blizzard: ['pillar', 'swarm', 'ring'], 'ice-punch': ['flare', 'rush', 'fist'],
  'solar-beam': ['gather', 'beam', 'pillar'], 'razor-leaf': ['orbit', 'shards', 'xslash'], 'petal-dance': ['orbit', 'swarm', 'bloom'], 'leaf-storm': ['orbit', 'spiral', 'bloom'], 'giga-drain': ['gather', 'boomerang', 'implode'],
  earthquake: ['crouch', 'rain', 'quake'], 'rock-slide': ['pillar', 'rain', 'shatter'], 'stone-edge': ['crouch', 'shards', 'shatter'], bulldoze: ['crouch', 'rush', 'quake'], 'earth-power': ['crouch', 'beam', 'pillar'],
  'shadow-ball': ['gather', 'orbs', 'implode'], psychic: ['gather', 'spiral', 'ring'], psybeam: ['orbit', 'beam', 'ring'], hex: ['static', 'swarm', 'implode'], 'dark-pulse': ['gather', 'wave', 'implode'], 'night-slash': ['flare', 'rush', 'xslash'],
  'hyper-beam': ['gather', 'beam', 'burst'], 'dragon-claw': ['flare', 'rush', 'claw'], 'dragon-pulse': ['gather', 'wave', 'ring'], 'draco-meteor': ['pillar', 'rain', 'burst'], outrage: ['flare', 'rush', 'burst'], 'dragon-dance': ['orbit', 'none', 'glitter'],
  bite: ['static', 'rush', 'jaws'], crunch: ['flare', 'rush', 'jaws'], 'brick-break': ['gather', 'rush', 'shatter'], 'close-combat': ['flare', 'rush', 'fist'], 'drain-punch': ['gather', 'rush', 'implode'], 'focus-blast': ['gather', 'orbs', 'burst'], 'aura-sphere': ['gather', 'orbs', 'ring'],
  'quick-attack': ['static', 'rush', 'fist'], tackle: ['crouch', 'rush', 'fist'], scratch: ['static', 'rush', 'claw'], slash: ['flare', 'rush', 'xslash'], 'x-scissor': ['flare', 'rush', 'xslash'],
  'sleep-powder': ['orbit', 'swarm', 'glitter'], spore: ['orbit', 'swarm', 'bloom'], 'stun-spore': ['static', 'swarm', 'ring'], 'poison-powder': ['orbit', 'swarm', 'ring'], toxic: ['gather', 'arc', 'bloom'], 'sludge-bomb': ['gather', 'arc', 'burst'], 'leech-seed': ['gather', 'boomerang', 'implode'],
  moonblast: ['orbit', 'orbs', 'glitter'], 'play-rough': ['flare', 'rush', 'glitter'], 'dazzling-gleam': ['flare', 'beam', 'glitter'], 'flash-cannon': ['gather', 'beam', 'ring'], 'iron-head': ['flare', 'rush', 'shatter'], 'meteor-mash': ['flare', 'rush', 'burst'],
  hurricane: ['pillar', 'spiral', 'ring'], 'air-slash': ['flare', 'arc', 'xslash'], 'aerial-ace': ['static', 'rush', 'xslash'], 'bug-buzz': ['orbit', 'wave', 'ring'], 'u-turn': ['static', 'arc', 'fist'],
  'will-o-wisp': ['orbit', 'orbs', 'bloom'], 'confuse-ray': ['orbit', 'orbs', 'ring'], hypnosis: ['orbit', 'wave', 'ring'], sing: ['orbit', 'wave', 'glitter'], explosion: ['gather', 'none', 'burst'], 'self-destruct': ['gather', 'none', 'burst'],
  'energy-ball': ['gather', 'orbs', 'bloom'], 'weather-ball': ['gather', 'orbs', 'ring'], 'swords-dance': ['pillar', 'none', 'glitter'], 'calm-mind': ['orbit', 'none', 'glitter'], recover: ['gather', 'none', 'glitter'], protect: ['crouch', 'none', 'ring'],
  'sludge-wave': ['crouch', 'wave', 'bloom'], 'poison-jab': ['static', 'rush', 'claw'], 'gunk-shot': ['gather', 'arc', 'burst'], 'mud-shot': ['crouch', 'orbs', 'ring'], 'mud-slap': ['static', 'arc', 'fist'], 'sand-attack': ['crouch', 'swarm', 'ring'],
  'shadow-claw': ['static', 'rush', 'claw'], 'shadow-sneak': ['static', 'rush', 'implode'], 'phantom-force': ['gather', 'rush', 'implode'], 'psycho-cut': ['flare', 'shards', 'xslash'], psyshock: ['orbit', 'orbs', 'ring'], 'zen-headbutt': ['gather', 'rush', 'ring'],
  extrasensory: ['pillar', 'spiral', 'ring'], 'ancient-power': ['crouch', 'shards', 'shatter'], 'power-gem': ['orbit', 'shards', 'glitter'], 'rock-throw': ['crouch', 'arc', 'shatter'], 'rock-tomb': ['crouch', 'rain', 'shatter'], 'head-smash': ['flare', 'rush', 'shatter'],
  'high-jump-kick': ['crouch', 'rush', 'burst'], 'mega-punch': ['gather', 'rush', 'fist'], 'mega-kick': ['crouch', 'rush', 'burst'], 'dynamic-punch': ['flare', 'rush', 'burst'], 'cross-chop': ['flare', 'rush', 'xslash'], 'low-kick': ['crouch', 'rush', 'fist'],
  'seismic-toss': ['gather', 'rush', 'quake'], 'body-slam': ['crouch', 'rush', 'quake'], 'double-edge': ['flare', 'rush', 'burst'], 'take-down': ['crouch', 'rush', 'fist'], headbutt: ['gather', 'rush', 'fist'], 'super-fang': ['gather', 'rush', 'jaws'], slam: ['crouch', 'rush', 'quake'],
  wrap: ['static', 'rush', 'implode'], bind: ['static', 'rush', 'implode'], 'vine-whip': ['static', 'rush', 'xslash'], 'bullet-seed': ['static', 'orbs', 'burst'], 'seed-bomb': ['gather', 'arc', 'bloom'], 'magical-leaf': ['orbit', 'swarm', 'glitter'],
  'mach-punch': ['static', 'rush', 'fist'], 'bullet-punch': ['flare', 'rush', 'fist'], 'shadow-punch': ['static', 'rush', 'implode'], 'icy-wind': ['crouch', 'wave', 'shatter'], 'powder-snow': ['orbit', 'swarm', 'shatter'], avalanche: ['pillar', 'rain', 'shatter'],
  'frost-breath': ['gather', 'beam', 'shatter'], 'freeze-dry': ['gather', 'beam', 'ring'], 'sheer-cold': ['pillar', 'wave', 'shatter'], fissure: ['crouch', 'rain', 'quake'], 'horn-drill': ['gather', 'rush', 'pillar'], guillotine: ['flare', 'rush', 'xslash'],
  'rain-dance': ['pillar', 'none', 'ring'], 'sunny-day': ['pillar', 'none', 'burst'], sandstorm: ['crouch', 'none', 'ring'], 'trick-room': ['orbit', 'none', 'ring'], 'light-screen': ['flare', 'none', 'ring'], reflect: ['flare', 'none', 'ring'],
  substitute: ['crouch', 'none', 'glitter'], 'double-team': ['static', 'none', 'ring'], harden: ['gather', 'none', 'ring'], withdraw: ['gather', 'none', 'ring'], growl: ['flare', 'none', 'ring'], leer: ['static', 'none', 'ring'], 'tail-whip': ['crouch', 'none', 'ring'],
  screech: ['flare', 'none', 'shatter'], 'nasty-plot': ['orbit', 'none', 'implode'], 'bulk-up': ['pillar', 'none', 'burst'], 'iron-defense': ['flare', 'none', 'shatter'], agility: ['static', 'none', 'ring'], amnesia: ['orbit', 'none', 'implode'],
  'thunder-fang': ['static', 'rush', 'jaws'], 'fire-fang': ['flare', 'rush', 'jaws'], 'ice-fang': ['gather', 'rush', 'jaws'], 'poison-fang': ['static', 'rush', 'jaws'], 'flare-blitz': ['flare', 'rush', 'burst'], 'wild-charge': ['static', 'rush', 'burst'],
  'brave-bird': ['crouch', 'rush', 'burst'], 'sky-attack': ['gather', 'rush', 'burst'], fly: ['crouch', 'rush', 'burst'], bounce: ['crouch', 'rush', 'quake'], dig: ['crouch', 'rush', 'quake'], 'rock-smash': ['gather', 'rush', 'shatter'],
  cut: ['static', 'rush', 'xslash'], waterfall: ['crouch', 'rush', 'ring'], 'aqua-jet': ['static', 'rush', 'ring'], liquidation: ['gather', 'rush', 'ring'], scald: ['flare', 'wave', 'bloom'], 'bubble-beam': ['gather', 'orbs', 'ring'], 'muddy-water': ['crouch', 'wave', 'bloom'],
  'origin-pulse': ['pillar', 'wave', 'ring'], 'spacial-rend': ['flare', 'beam', 'xslash'], 'roar-of-time': ['gather', 'beam', 'implode'], judgment: ['pillar', 'rain', 'pillar'], 'blast-burn': ['pillar', 'beam', 'burst'], 'frenzy-plant': ['crouch', 'swarm', 'bloom'],
  'hydro-cannon': ['gather', 'beam', 'ring'], eruption: ['crouch', 'rain', 'burst'], 'water-spout': ['crouch', 'rain', 'ring'],
}

// moves redrawn with the newer casts, paths and impacts (sigils, comets, helixes, ribbons, lotuses, starbursts, ripples)
const ART = {
  psychic: ['sigil', 'helix', 'ripple'], psybeam: ['sigil', 'ribbon', 'ripple'], 'shadow-ball': ['sigil', 'comet', 'implode'], moonblast: ['sigil', 'comet', 'lotus'],
  'dazzling-gleam': ['sigil', 'ribbon', 'starburst'], 'dragon-pulse': ['sigil', 'helix', 'starburst'], 'fire-blast': ['flare', 'comet', 'starburst'], 'water-gun': ['gather', 'ribbon', 'ripple'],
  'leaf-storm': ['orbit', 'helix', 'lotus'], 'petal-dance': ['orbit', 'ribbon', 'lotus'], 'energy-ball': ['gather', 'comet', 'lotus'], 'dark-pulse': ['sigil', 'ribbon', 'implode'],
  hex: ['sigil', 'swarm', 'implode'], 'ancient-power': ['sigil', 'shards', 'starburst'], 'power-gem': ['sigil', 'shards', 'starburst'], 'weather-ball': ['gather', 'comet', 'ripple'],
  'aura-sphere': ['sigil', 'comet', 'ripple'], 'bubble-beam': ['gather', 'ribbon', 'ripple'], scald: ['flare', 'ribbon', 'ripple'], 'sludge-wave': ['crouch', 'helix', 'bloom'],
  'air-slash': ['flare', 'ribbon', 'xslash'], hurricane: ['pillar', 'helix', 'ripple'], 'bug-buzz': ['sigil', 'ribbon', 'ring'], 'draco-meteor': ['sigil', 'rain', 'starburst'],
  judgment: ['sigil', 'rain', 'starburst'], 'origin-pulse': ['sigil', 'wave', 'ripple'], 'mud-shot': ['crouch', 'comet', 'ripple'], 'spacial-rend': ['sigil', 'beam', 'starburst'],
}
Object.assign(SIGNATURE, ART)

// family keywords found in a move's id: first match wins
const FAMILIES = [
  [/punch|fist|hammer|slam|smash|mash|pummel|knuckle/, ['flare', 'rush', 'fist']],
  [/kick|stomp|stamp|dive|lunge|rush|charge|rollout|bash|ram\b|tackle/, ['crouch', 'rush', 'fist']],
  [/claw|scratch|slash|cut\b|blade|sword|scissor|cutter|talon|fury-swipes|razor|shear/, ['flare', 'rush', 'claw']],
  [/bite|fang|crunch|jaw|chomp/, ['static', 'rush', 'jaws']],
  [/beam|ray\b|laser|cannon|blast|snipe|spit|shot/, ['gather', 'beam', 'burst']],
  [/ball|bomb|sphere|orb|pulse|gleam|shell|pellet|seed/, ['gather', 'comet', 'burst']],
  [/storm|tornado|cyclone|whirl|twister|vortex|spin/, ['pillar', 'spiral', 'ring']],
  [/wave|surf|stream|pump|tide|splash|wash|flood|bubble/, ['crouch', 'wave', 'ring']],
  [/thunder|volt|shock|zap|spark|lightning|bolt|electro|charge-beam/, ['static', 'bolt', 'burst']],
  [/fire|flame|blaze|heat|burn|ember|inferno|torch|eruption|lava/, ['flare', 'spiral', 'burst']],
  [/ice|frost|freeze|icicle|snow|hail|aurora|glaciate|avalanche/, ['gather', 'shards', 'shatter']],
  [/leaf|petal|blossom|vine|whip|grass|pollen|bloom|forest/, ['orbit', 'swarm', 'bloom']],
  [/powder|spore|cloud|smog|gas|mist|fog|dust/, ['orbit', 'swarm', 'ring']],
  [/quake|tremor|bulldoze|earth|ground|magnitude|rumble|mud|sand/, ['crouch', 'rain', 'quake']],
  [/rock|stone|boulder|spike|needle|dart|shard|spine|barrage/, ['crouch', 'shards', 'shatter']],
  [/drain|leech|absorb|syphon|siphon|dream-eater|suck/, ['gather', 'boomerang', 'implode']],
  [/dance|swirl|sparkle|glitter|wish|charm|kiss|sweet/, ['orbit', 'ribbon', 'lotus']],
  [/psy|mind|confus|hypno|teleport|trick|zen|calm|cosmic/, ['sigil', 'helix', 'ripple']],
  [/shadow|ghost|night|curse|nightmare|phantom|spite|haunt|hex|dark/, ['static', 'swarm', 'implode']],
  [/star|moon|fairy|dazzl|magical|light|flash|solar|sun/, ['sigil', 'comet', 'starburst']],
  [/wing|air|gust|aerial|feather|peck|drill|sky|fly|aeroblast/, ['static', 'arc', 'xslash']],
  [/poison|toxic|sludge|acid|venom|gunk|belch|corrosive/, ['gather', 'arc', 'bloom']],
  [/dragon|draco|outrage|roar|rage/, ['flare', 'helix', 'starburst']],
  [/meteor|comet|falling|fall|rain|shower|hail|drop/, ['pillar', 'rain', 'burst']],
]

// habits per type when no keyword fits
const BY_TYPE = {
  fire: ['flare', 'comet', 'starburst'], water: ['gather', 'ribbon', 'ripple'], electric: ['static', 'bolt', 'burst'], ice: ['gather', 'shards', 'shatter'], grass: ['orbit', 'ribbon', 'lotus'],
  poison: ['gather', 'helix', 'bloom'], ground: ['crouch', 'rain', 'quake'], rock: ['crouch', 'shards', 'shatter'], flying: ['static', 'arc', 'xslash'], psychic: ['sigil', 'helix', 'ripple'],
  bug: ['orbit', 'swarm', 'burst'], ghost: ['sigil', 'swarm', 'implode'], dragon: ['flare', 'helix', 'starburst'], dark: ['static', 'rush', 'xslash'], steel: ['flare', 'comet', 'shatter'],
  fairy: ['sigil', 'ribbon', 'lotus'], fighting: ['flare', 'rush', 'fist'], normal: ['gather', 'orbs', 'burst'],
}

/** status moves have no path: their drama is the cast and an aura on the target or user */
const STATUS_BY_TYPE = {
  fire: ['flare', 'none', 'bloom'], water: ['crouch', 'none', 'ring'], electric: ['static', 'none', 'ring'], ice: ['gather', 'none', 'shatter'], grass: ['orbit', 'none', 'bloom'],
  poison: ['orbit', 'none', 'ring'], ground: ['crouch', 'none', 'quake'], rock: ['crouch', 'none', 'shatter'], flying: ['static', 'none', 'ring'], psychic: ['orbit', 'none', 'ring'],
  bug: ['orbit', 'none', 'glitter'], ghost: ['static', 'none', 'implode'], dragon: ['pillar', 'none', 'glitter'], dark: ['static', 'none', 'implode'], steel: ['flare', 'none', 'ring'],
  fairy: ['orbit', 'none', 'glitter'], fighting: ['flare', 'none', 'burst'], normal: ['gather', 'none', 'ring'],
}

const pick = (list, r) => list[Math.floor(r() * list.length) % list.length]

// What a support move does comes from PokéAPI's official classification (move.official), not from its name.
const BARRIER = new Set(['reflect', 'lightscreen', 'auroraveil', 'safeguard', 'mist', 'wideguard', 'quickguard', 'matblock', 'craftyshield'])
const PROTECTS = new Set(['protect', 'banefulbunker', 'spikyshield', 'kingsshield', 'obstruct', 'silktrap', 'burningbulwark', 'endure'])
const ON_USER = new Set(['user', 'users-field', 'user-and-allies', 'user-or-ally', 'all-allies'])
/** The impact a support move ends on: a barrier, a stat rising or sinking, HP mending; null for anything else. */
export function supportImpact(move) {
  if (!move || move.cls !== 'status') return null
  const o = move.official ?? {}
  const e = move.effect ?? {}
  if (PROTECTS.has(e.volatile) || BARRIER.has(e.sideCondition)) return 'dome'
  if (o.category === 'heal' || move.heal) return 'mend'
  const stats = o.stats ?? e.boosts
  if (o.category === 'net-good-stats' && stats) {
    const up = Object.values(stats).some((d) => d > 0)
    return ON_USER.has(o.target) ? (up ? 'rise' : 'sink') : up ? 'rise' : 'sink'
  }
  return null
}

function base(id, move) {
  const support = supportImpact(move)
  if (support) return { source: 'support', phases: [SIGNATURE[id]?.[0] ?? 'gather', 'none', support] }
  if (SIGNATURE[id]) return { source: 'authored', phases: SIGNATURE[id] }
  const status = move?.cls === 'status'
  if (!status) for (const [pattern, phases] of FAMILIES) if (pattern.test(id)) return { source: 'family', phases }
  const byType = (status ? STATUS_BY_TYPE : BY_TYPE)[move?.type] ?? (status ? STATUS_BY_TYPE.normal : BY_TYPE.normal)
  return { source: 'type', phases: byType }
}

function spatialTweak([cast, path, impact], move) {
  if (!move || move.cls === 'status') return [cast, 'none', impact]
  // spatial class keeps the motion honest: a melee move always rushes, a homing one always curves, an area one always lands from above or around
  if (move.spatial === 'melee' && !['rush'].includes(path)) return [cast, 'rush', impact]
  if (move.spatial === 'homing' && !['arc', 'boomerang', 'orbs', 'swarm', 'comet', 'ribbon'].includes(path)) return [cast, 'arc', impact]
  if (move.spatial === 'area' && !['rain', 'wave', 'spiral', 'swarm', 'shards', 'helix', 'ribbon'].includes(path)) return [cast, 'rain', impact]
  if ((move.spatial === 'line' || move.spatial === 'long') && ['rush', 'rain'].includes(path)) return [cast, 'beam', impact]
  return [cast, path, impact]
}

const q = (n, k = 100) => Math.round(n * k) / k

/** The full look of one move, always the same for the same id. `salt` only grows when two ids ever collide. */
export function visualFor(id, move = MOVES[id], salt = 0) {
  const { source, phases } = base(id, move)
  const [cast, path, impact] = spatialTweak(phases, move)
  const r = mulberry(fnv(`${id}#${salt}`))
  const type = move?.type ?? 'normal'
  const profile = {
    id,
    type,
    color: TYPE_COLOR[type] ?? TYPE_COLOR.normal,
    accent: TYPE_ACCENT[type] ?? '#ffffff',
    source,
    status: move?.cls === 'status',
    cast,
    path,
    impact,
    // parameters that make every id its own: counts, spin, wobble, thickness, tail, easing, timing, hue shift
    n: 8 + Math.floor(r() * 12),
    rays: 4 + Math.floor(r() * 8),
    spin: q((r() - 0.5) * 7, 4),
    wobble: q(0.15 + r() * 0.85),
    thick: q(0.7 + r() * 0.8),
    tail: q(0.25 + r() * 0.55),
    turns: q(1.2 + r() * 3.6, 10),
    hue: Math.round((r() - 0.5) * 36),
    ease: pick(EASES, r),
    arc: q(0.5 + r() * 1.3),
    glow: q(0.7 + r() * 0.6),
    seed: Math.floor(r() * 1e6),
  }
  profile.signature = [profile.cast, profile.path, profile.impact, profile.n, profile.rays, profile.spin, profile.wobble, profile.thick, profile.tail, profile.turns, profile.hue, profile.ease, profile.arc, profile.glow].join('|')
  return profile
}

/** Every id with its own signature: salts a colliding id until it is unique. */
export function buildCatalog(ids = Object.keys(MOVES)) {
  const seen = new Set()
  const out = {}
  for (const id of ids) {
    let salt = 0
    let v = visualFor(id, MOVES[id], salt)
    while (seen.has(v.signature)) v = visualFor(id, MOVES[id], ++salt)
    seen.add(v.signature)
    out[id] = v
  }
  return out
}

let catalog = null
/** Look of a move id (any id, including future or unknown ones). */
export function moveVisual(id) {
  catalog ??= buildCatalog()
  return catalog[id] ?? visualFor(id ?? 'struggle', MOVES[id])
}

export const AUTHORED_IDS = Object.keys(SIGNATURE)

// status, boost and heal beats have their own small looks
export const AURA = {
  heal: { color: '#5dff8f', cast: 'pillar', impact: 'mend' },
  up: { color: '#ffb300', cast: 'pillar', impact: 'rise' },
  down: { color: '#4f6bff', cast: 'crouch', impact: 'sink' },
  shield: { color: '#4fd8ff', cast: 'gather', impact: 'dome' },
  reflect: { color: '#ffd24a', cast: 'gather', impact: 'dome' },
  lightscreen: { color: '#ff7ad9', cast: 'gather', impact: 'dome' },
  auroraveil: { color: '#9defff', cast: 'gather', impact: 'dome' },
  tailwind: { color: '#b6f0ff', cast: 'orbit', impact: 'rise' },
  hazard: { color: '#c79a5a', cast: 'crouch', impact: 'quake' },
  field: { color: '#ff6fa3', cast: 'orbit', impact: 'ring' },
  effect: { color: '#ffffff', cast: 'orbit', impact: 'glitter' },
  brn: { color: '#ff7a2f', cast: 'flare', impact: 'bloom' },
  psn: { color: '#b45fe0', cast: 'orbit', impact: 'bloom' },
  tox: { color: '#8f3fc4', cast: 'orbit', impact: 'bloom' },
  par: { color: '#ffd92e', cast: 'static', impact: 'ring' },
  slp: { color: '#9fb4ff', cast: 'orbit', impact: 'glitter' },
  frz: { color: '#9defff', cast: 'gather', impact: 'shatter' },
  confusion: { color: '#ff9fdc', cast: 'orbit', impact: 'ring' },
}
