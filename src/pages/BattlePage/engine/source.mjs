import { MOVES } from '../data/battle-data.mjs'
/** Where a change of HP, stat stage or status came from: { kind, id }. */
export const src = (kind, id) => ({ kind, id })

// what is acting right now (a move, an ability or item hook); synchronous, so a plain stack is enough
const stack = []
export function withSource(source, fn) {
  stack.push(source)
  try {
    return fn()
  } finally {
    stack.pop()
  }
}
export const currentSource = () => stack.at(-1) ?? null

const CAUSE = {
  burn: src('status', 'brn'), poison: src('status', 'psn'), toxic: src('status', 'tox'),
  sand: src('weather', 'sand'), hail: src('weather', 'hail'), grassy: src('terrain', 'grassy'),
  trap: src('volatile', 'trap'), leechseed: src('volatile', 'leechseed'), curse: src('volatile', 'curse'), nightmare: src('volatile', 'nightmare'),
  ingrain: src('volatile', 'ingrain'), aquaring: src('volatile', 'aquaring'), confusion: src('volatile', 'confusion'), flinch: src('volatile', 'flinch'),
  substitute: src('volatile', 'substitute'),
  spikes: src('side', 'spikes'), spiky: src('move', 'spiky-shield'), wish: src('move', 'wish'),
  leftovers: src('item', 'leftovers'), blacksludge: src('item', 'blacksludge'), sitrusberry: src('item', 'sitrusberry'), oranberry: src('item', 'oranberry'),
  shellbell: src('item', 'shellbell'), rockyhelmet: src('item', 'rockyhelmet'), lifeorb: src('item', 'lifeorb'),
  waterabsorb: src('ability', 'waterabsorb'), voltabsorb: src('ability', 'voltabsorb'),
}

/** The source of an indirect change named by its `cause`; unknown causes belong to whatever is acting (else the move named so). */
export const sourceOfCause = (cause) => CAUSE[cause] ?? currentSource() ?? src('move', cause)

/** Pick the source for an event: an explicit one, else its cause, else what is acting, else the fallback. */
export const resolveSource = (meta = {}, fallback = null) => meta.source ?? (meta.cause ? sourceOfCause(meta.cause) : null) ?? currentSource() ?? fallback

/** The real multiplier after `stages` (Showdown tables): stats 2/2 based, accuracy and evasion 3/3 based. */
export function boostFactor(stat, stages) {
  const base = stat === 'acc' || stat === 'eva' ? 3 : 2
  return stages >= 0 ? (base + stages) / base : base / (base - stages)
}

const KIND_OK = {
  move: (id) => Boolean(MOVES[id]) || id === 'struggle',
  ability: (id) => typeof id === 'string' && id.length > 0,
  item: (id) => typeof id === 'string' && id.length > 0,
  terrain: (id) => ['grassy', 'electric', 'misty', 'psychic'].includes(id),
  weather: (id) => ['sun', 'rain', 'sand', 'snow', 'hail'].includes(id),
  status: (id) => ['brn', 'par', 'psn', 'tox', 'slp', 'frz'].includes(id),
  volatile: (id) => typeof id === 'string' && id.length > 0,
  side: (id) => typeof id === 'string' && id.length > 0,
  field: (id) => typeof id === 'string' && id.length > 0,
}
/** A source that names a real move, ability, item, status, field or weather: `{kind:'move', id:'boost'}` and the like do not count. */
export const isSpecificSource = (s) => Boolean(s && KIND_OK[s.kind]?.(s.id))
