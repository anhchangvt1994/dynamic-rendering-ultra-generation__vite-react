// One-use battle tickets and the opponents a trainer has beaten. Both live on the server
// (supabase/migrations/20261125000000_battle_tickets.sql): the browser asks for a ticket, claims it once,
// reports the result once, and reads back what to hide. It never writes the beaten list itself.
// Keys mirror public.battle_key(): gym:<id>, npc:<id>, pokemon:<region>:<id>:<slot>.

export const BATTLE_ERRORS = {
  not_signed_in: 'Đăng nhập để thách đấu.',
  missing: 'Đường dẫn trận đấu không hợp lệ. Hãy chọn đối thủ trên bản đồ và bấm Thách đấu.',
  used: 'Đường dẫn này đã được dùng. Mỗi lần Thách đấu chỉ đấu được một trận: thắng là thắng, thua là thua.',
  defeated: 'Bạn đã đánh bại đối thủ này rồi.',
  bad_target: 'Không thể thách đấu đối thủ này.',
  bad_result: 'Kết quả trận không hợp lệ.',
  too_fast: 'Kết quả trận không hợp lệ.',
  not_unlocked: 'Chưa mở khoá. Hãy đánh bại đối thủ đứng trước trong vùng này.',
  locked: 'Chưa mở khoá danh hiệu này.',
  network: 'Mất kết nối, thử lại nhé.',
}
const CODES = Object.keys(BATTLE_ERRORS)
const fail = (message = '') => {
  const code = CODES.find((c) => message.includes(c)) ?? 'network'
  return Object.assign(new Error(BATTLE_ERRORS[code]), { code })
}
async function rpc(supabase, name, args) {
  if (!supabase) throw fail('not_signed_in')
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw fail(error.message)
  return data
}

/** A press on "Thách đấu": a fresh one-use ticket id. pick = { kind, id, region?, zone? } */
export async function issueTicket(supabase, pick) {
  const data = await rpc(supabase, 'battle_issue', { p_kind: pick.kind, p_target: String(pick.id), p_region: pick.region ?? null, p_zone: pick.zone ?? null })
  return data.ticket
}

// React may mount the battle page twice at once: both mounts share the one claim
const claims = new Map()
/** Spend a ticket → { kind, id, region, zone, slot, seed }. A second claim (reload, pasted link) fails with 'used'. */
export function claimTicket(supabase, ticket) {
  if (!claims.has(ticket)) claims.set(ticket, rpc(supabase, 'battle_claim', { p_ticket: ticket }).catch((e) => { claims.delete(ticket); throw e }))
  return claims.get(ticket)
}
/** The battle page is gone: coming back to its URL claims again, and finds it spent. */
export const releaseTicket = (ticket) => claims.delete(ticket)

const finished = new Set()
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
/**
 * Report the end of a claimed battle, once. winner: 0 (player) | 1 (foe) | 'draw'. → { status, rewards } (rewards rolled by the server).
 * Network drops and `too_fast` (e.g. a 1-turn Auto ×4 win finishing before the 2 s server clock floor) are retried after `waits`
 * (battle_finish replays its stored result, so a repeat is safe); when a try throws, the ticket is released so Thử lại can report it again.
 */
export async function finishTicket(supabase, ticket, winner, turns, { waits = [800, 2400] } = {}) {
  if (finished.has(ticket)) return null
  finished.add(ticket)
  const args = { p_ticket: ticket, p_winner: winner === 0 ? 'player' : winner === 1 ? 'foe' : 'draw', p_turns: Math.max(1, Math.min(200, turns | 0)) }
  for (let attempt = 0; ; attempt++) {
    try {
      const data = await rpc(supabase, 'battle_finish', args)
      void refreshDefeated(supabase).catch(() => {})
      void fetchRematchCounts(supabase).catch(() => {})
      return data
    } catch (e) {
      const retryable = e?.code === 'network' || e?.code === 'too_fast'
      if (!retryable || attempt >= waits.length) {
        finished.delete(ticket)
        throw e
      }
      await sleep(waits[attempt])
    }
  }
}

/** The trainer's case: { badges: [{ gym, at }], titles: [id], title, beaten: [gym id] }. */
export const fetchBattleProfile = (supabase) => rpc(supabase, 'battle_profile', {})
/** Wear an earned title (null takes it off). */
export const setTitle = (supabase, title) => rpc(supabase, 'battle_set_title', { p_title: title })

export function defeatedKey(pick) {
  if (pick.kind === 'pokemon') return `pokemon:${pick.region ?? ''}:${pick.id}:${pick.slot ?? ''}`
  return `${pick.kind}:${pick.id}`
}

// the server's beaten list, cached for the map (which draws synchronously)
let defeated = new Set()
const listeners = new Set()
export const getDefeated = () => defeated
export async function refreshDefeated(supabase) {
  const keys = await rpc(supabase, 'battle_defeated_keys', {})
  defeated = new Set(Array.isArray(keys) ? keys : [])
  listeners.forEach((l) => l())
  return defeated
}
/** Signed out: nothing is hidden. */
export function clearDefeated() {
  defeated = new Set()
  listeners.forEach((l) => l())
}
export function subscribeDefeated(listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

let rematchCounts = new Map()
const rematchListeners = new Set()
export const getRematchCounts = () => rematchCounts
export async function fetchRematchCounts(supabase) {
  const raw = await rpc(supabase, 'battle_rematch_counts', {})
  rematchCounts = new Map(Object.entries(raw && typeof raw === 'object' ? raw : {}).map(([k, v]) => [k, Number(v) || 0]))
  rematchListeners.forEach((l) => l())
  return rematchCounts
}
export function clearRematchCounts() {
  rematchCounts = new Map()
  rematchListeners.forEach((l) => l())
}
export function subscribeRematchCounts(listener) {
  rematchListeners.add(listener)
  return () => {
    rematchListeners.delete(listener)
  }
}

/** Persistent residents: keep all NPCs and leaders visible on the map; filter only wild Pokémon in the active spawn slot. */
export function withoutDefeated({ npcs, pokemon, gyms }, slot, beaten = getDefeated()) {
  return {
    npcs,
    pokemon: pokemon.filter((p) => !beaten.has(defeatedKey({ kind: 'pokemon', id: p.id, region: p.regionId, slot }))),
    gyms,
  }
}

/** The same filter on one region's roll: { zoneId: [speciesId] }. */
export function rolledWithoutDefeated(rolled, regionId, slot, beaten = getDefeated()) {
  return Object.fromEntries(Object.entries(rolled).map(([zone, ids]) => [zone, ids.filter((id) => !beaten.has(defeatedKey({ kind: 'pokemon', id, region: regionId, slot })))]))
}
