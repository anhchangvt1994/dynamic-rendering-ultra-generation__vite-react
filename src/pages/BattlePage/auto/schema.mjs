export const AUTO_VERSION = 1
export const AUTO_SPEEDS = [1, 2, 4]
export const AUTO_SCOPES = ['pokemon', 'slot']
export const MOVE_MODES = ['optimal', 'stay']
export const REPLACE_MODES = ['best', 'order']
export const STEP_OVERRIDES = ['default', 'optimal', 'stay', 'forward', 'back', 'laneUp', 'laneDown']
export const STEP_TO_DIR = { forward: 'up', back: 'down', laneUp: 'left', laneDown: 'right' }
export const TURN_GATES = ['always', 'at', 'every', 'from']
export const CONDITION_KINDS = [
  'selfHpLt', 'selfHpGt', 'foeHpLt', 'foeHpGt', 'selfEnergyGe',
  'selfStatus', 'foeStatus', 'selfBoostLt', 'foeBoostGt', 'range', 'foesAlive',
]
export const ACTION_ROLES = ['strongest', 'buff', 'heal', 'status', 'area']
export const TARGET_RULES = ['auto', 'lowestHp', 'weakest', 'maxDmg']
export const STAT_KEYS = ['atk', 'def', 'spa', 'spd', 'spe', 'acc', 'eva']
export const STATUS_KEYS = ['any', 'brn', 'par', 'psn', 'tox', 'slp', 'frz', 'confusion']

export const AUTO_LIMITS = { maxPokemon: 60, maxSlots: 6, maxRules: 12, maxConditions: 2, maxBytes: 16384 }

export const TURN_LABELS = { always: 'Mọi lượt', at: 'Đúng lượt', every: 'Mỗi N lượt', from: 'Từ lượt' }
export const STEP_LABELS = {
  default: 'Mặc định', optimal: 'Tự tối ưu ô', stay: 'Đứng yên',
  forward: 'Tiến sát lưới', back: 'Lùi xa lưới', laneUp: 'Đổi làn trên/trái', laneDown: 'Đổi làn dưới/phải',
}
export const ROLE_LABELS = {
  strongest: 'Chiêu mạnh nhất', buff: 'Chiêu buff / hỗ trợ', heal: 'Chiêu hồi máu',
  status: 'Gây trạng thái / bất lợi', area: 'Chiêu diện rộng',
}
export const TARGET_LABELS = {
  auto: 'Tự động', lowestHp: 'Địch % HP thấp nhất', weakest: 'Địch yếu nhất', maxDmg: 'Địch nguy hiểm nhất',
}
export const CONDITION_LABELS = {
  selfHpLt: 'HP ta < %', selfHpGt: 'HP ta > %', foeHpLt: 'HP địch < %', foeHpGt: 'HP địch > %',
  selfEnergyGe: 'Năng lượng >=', selfStatus: 'Trạng thái ta', foeStatus: 'Trạng thái địch',
  selfBoostLt: 'Buff ta < bậc', foeBoostGt: 'Buff địch > bậc', range: 'Khoảng cách', foesAlive: 'Số địch sống',
}

export const AUTO_PRESETS = [
  { id: 'fast', label: 'Đánh nhanh', desc: 'Mọi lượt dùng chiêu mạnh nhất và tự chọn ô tối ưu.' },
  { id: 'buffAttack', label: 'Buff rồi đánh', desc: 'Lượt 1 buff, HP < 40% hồi máu, còn lại đánh mạnh nhất.' },
  { id: 'holdStatus', label: 'Giữ vị trí & bào trạng thái', desc: 'Đứng yên, gây trạng thái nếu địch chưa bị, rồi dồn sát thương.' },
]

export const defaultAutoConfig = () => ({
  v: AUTO_VERSION,
  enabled: false,
  speed: 1,
  replace: 'best',
  scope: 'pokemon',
  byPokemon: {},
  bySlot: {},
})

const clamp = (n, lo, hi, fb) => {
  const v = Number(n)
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fb
}

const sanitizeTurn = (t) => {
  if (!t || typeof t !== 'object') return { kind: 'always' }
  if (t.kind === 'at' || t.kind === 'from') return { kind: t.kind, turn: clamp(t.turn, 1, 99, 1) }
  if (t.kind === 'every') return { kind: 'every', n: clamp(t.n, 1, 20, 2), offset: clamp(t.offset ?? 1, 0, 20, 1) }
  return { kind: 'always' }
}

const sanitizeCondition = (c) => {
  if (!c || typeof c !== 'object' || !CONDITION_KINDS.includes(c.kind)) return null
  switch (c.kind) {
    case 'selfHpLt': case 'selfHpGt': case 'foeHpLt': case 'foeHpGt':
      return { kind: c.kind, pct: clamp(c.pct, 1, 99, 50) }
    case 'selfEnergyGe':
      return { kind: c.kind, n: clamp(c.n, 0, 100, 20) }
    case 'selfStatus': case 'foeStatus': {
      const status = STATUS_KEYS.includes(c.status) ? c.status : 'any'
      return { kind: c.kind, has: Boolean(c.has), ...(status !== 'any' ? { status } : {}) }
    }
    case 'selfBoostLt':
      return { kind: c.kind, stat: STAT_KEYS.includes(c.stat) ? c.stat : 'atk', stages: clamp(c.stages, -5, 6, 1) }
    case 'foeBoostGt':
      return { kind: c.kind, stat: STAT_KEYS.includes(c.stat) ? c.stat : 'atk', stages: clamp(c.stages, -6, 5, 0) }
    case 'range':
      return { kind: 'range', value: c.value === 'far' ? 'far' : 'melee' }
    case 'foesAlive':
      return { kind: 'foesAlive', op: c.op === 'eq' ? 'eq' : 'ge', n: clamp(c.n, 1, 2, 2) }
    default:
      return null
  }
}

const sanitizeAction = (a) => {
  if (!a || typeof a !== 'object') return { kind: 'role', role: 'strongest', target: 'auto' }
  const target = TARGET_RULES.includes(a.target) ? a.target : 'auto'
  if (a.kind === 'move' && typeof a.moveId === 'string' && a.moveId.trim()) {
    return { kind: 'move', moveId: a.moveId.trim().slice(0, 48), target }
  }
  if (a.kind === 'slotMove') return { kind: 'slotMove', index: clamp(a.index, 0, 3, 0), target }
  if (a.kind === 'switch') return { kind: 'switch', mode: a.mode === 'next' ? 'next' : 'best' }
  return { kind: 'role', role: ACTION_ROLES.includes(a.role) ? a.role : 'strongest', target }
}

const sanitizeRule = (r, i) => {
  if (!r || typeof r !== 'object') return null
  const when = []
  if (Array.isArray(r.when)) {
    for (const raw of r.when) {
      if (when.length >= AUTO_LIMITS.maxConditions) break
      const clean = sanitizeCondition(raw)
      if (clean) when.push(clean)
    }
  }
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 32) : `r${i + 1}`,
    enabled: r.enabled !== false,
    turn: sanitizeTurn(r.turn),
    when,
    action: sanitizeAction(r.action),
    step: STEP_OVERRIDES.includes(r.step) ? r.step : 'default',
  }
}

const sanitizeScript = (s, withActive = false) => {
  const rules = []
  if (Array.isArray(s?.rules)) {
    for (let i = 0; i < s.rules.length && rules.length < AUTO_LIMITS.maxRules; i++) {
      const clean = sanitizeRule(s.rules[i], i)
      if (clean) rules.push(clean)
    }
  }
  const base = { moveMode: MOVE_MODES.includes(s?.moveMode) ? s.moveMode : 'optimal', rules }
  return withActive ? { ...base, active: Boolean(s?.active) } : base
}

// Match Postgres jsonb::text formatting (spaces after : and ,) so anything passing client sanitization passes SQL octet_length <= 16384.
const byteLen = (obj) => new TextEncoder().encode(JSON.stringify(obj).replace(/([,:])/g, '$1 ')).length

/** Normalize and enforce all caps (<=60 Pokémon, 1..6 slots, <=12 rules, <=2 conditions, <=16KB). */
export function sanitizeAutoConfig(input) {
  const base = defaultAutoConfig()
  if (!input || typeof input !== 'object') return base
  const out = {
    v: AUTO_VERSION,
    enabled: input.enabled === true,
    speed: AUTO_SPEEDS.includes(input.speed) ? input.speed : 1,
    replace: REPLACE_MODES.includes(input.replace) ? input.replace : 'best',
    scope: AUTO_SCOPES.includes(input.scope) ? input.scope : 'pokemon',
    byPokemon: {},
    bySlot: {},
  }
  if (input.bySlot && typeof input.bySlot === 'object') {
    for (let slot = 1; slot <= AUTO_LIMITS.maxSlots; slot++) {
      const raw = input.bySlot[slot] ?? input.bySlot[String(slot)]
      if (raw && typeof raw === 'object') out.bySlot[slot] = sanitizeScript(raw, true)
    }
  }
  if (input.byPokemon && typeof input.byPokemon === 'object') {
    const entries = Object.entries(input.byPokemon).filter(([k, v]) => typeof k === 'string' && k.trim() && v && typeof v === 'object')
    for (const [k, v] of entries.slice(0, AUTO_LIMITS.maxPokemon)) {
      out.byPokemon[k.trim().slice(0, 64)] = sanitizeScript(v, false)
    }
  }
  // Enforce the 16 KB server ceiling by dropping excess Pokémon scripts from the end first, then trimming rules.
  const keys = Object.keys(out.byPokemon)
  while (byteLen(out) > AUTO_LIMITS.maxBytes && keys.length > 0) {
    delete out.byPokemon[keys.pop()]
  }
  if (byteLen(out) > AUTO_LIMITS.maxBytes) {
    for (const slot of Object.keys(out.bySlot)) {
      out.bySlot[slot].rules = out.bySlot[slot].rules.slice(0, 4)
      if (byteLen(out) <= AUTO_LIMITS.maxBytes) break
    }
  }
  return out
}

/** Resolve which script governs `(uid, slot)` under the configured A/B scope rules. */
export function resolveScript(config, uid, slot) {
  const cfg = config ?? defaultAutoConfig()
  const slotScript = cfg.bySlot?.[slot] ?? cfg.bySlot?.[String(slot)] ?? null
  if (cfg.scope === 'slot') {
    return slotScript ? { moveMode: slotScript.moveMode, rules: slotScript.rules } : { moveMode: 'optimal', rules: [] }
  }
  if (slotScript?.active) return { moveMode: slotScript.moveMode, rules: slotScript.rules }
  const poke = cfg.byPokemon?.[uid]
  return poke ? { moveMode: poke.moveMode, rules: poke.rules } : { moveMode: 'optimal', rules: [] }
}

/** Build one of the 3 starter scripts (deep-copied so callers can mutate safely). */
export function presetScript(id) {
  if (id === 'buffAttack') {
    return {
      moveMode: 'optimal',
      rules: [
        { id: 'p-buff', enabled: true, turn: { kind: 'at', turn: 1 }, when: [], action: { kind: 'role', role: 'buff', target: 'auto' }, step: 'default' },
        { id: 'p-heal', enabled: true, turn: { kind: 'always' }, when: [{ kind: 'selfHpLt', pct: 40 }], action: { kind: 'role', role: 'heal', target: 'auto' }, step: 'default' },
        { id: 'p-atk', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest', target: 'auto' }, step: 'default' },
      ],
    }
  }
  if (id === 'holdStatus') {
    return {
      moveMode: 'stay',
      rules: [
        { id: 'p-st', enabled: true, turn: { kind: 'always' }, when: [{ kind: 'foeStatus', has: false }], action: { kind: 'role', role: 'status', target: 'auto' }, step: 'stay' },
        { id: 'p-atk', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest', target: 'auto' }, step: 'stay' },
      ],
    }
  }
  return {
    moveMode: 'optimal',
    rules: [
      { id: 'p-fast', enabled: true, turn: { kind: 'always' }, when: [], action: { kind: 'role', role: 'strongest', target: 'auto' }, step: 'optimal' },
    ],
  }
}
