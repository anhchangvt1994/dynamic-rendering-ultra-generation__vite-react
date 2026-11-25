import { AUTO_SPEEDS } from './auto/schema.mjs'

/** A battle link carries its one-use ticket (see progress.mjs), return region, and optional pre-battle auto overrides. */
export function battleUrl({ ticket, region, auto, speed }) {
  const query = new URLSearchParams({ ticket: String(ticket) })
  if (region) query.set('region', String(region))
  if (typeof auto === 'boolean') query.set('auto', auto ? '1' : '0')
  if (AUTO_SPEEDS.includes(Number(speed))) query.set('speed', String(Number(speed)))
  return `/doi-khang?${query}`
}

/** Parse and validate pre-battle `?auto=0|1&speed=1|2|4` query overrides; invalid params are ignored. */
export function autoOverridesFromUrl(input) {
  let params
  try {
    params = input && String(input).includes('://') ? new URL(input).searchParams : new URLSearchParams(String(input ?? '').replace(/^[^?]*\?/, ''))
  } catch {
    return {}
  }
  const out = {}
  const a = params.get('auto')
  if (a === '1') out.enabled = true
  else if (a === '0') out.enabled = false
  const s = Number(params.get('speed'))
  if (AUTO_SPEEDS.includes(s)) out.speed = s
  return out
}

export function mapReturnUrl(input) {
  let url
  try { url = new URL(input, 'https://battle.invalid') } catch { return '/ban-do' }
  const region = url.searchParams.get('region')
  return region ? `/ban-do?${new URLSearchParams({ region })}` : '/ban-do'
}

export function ticketFromUrl(input) {
  let url
  try { url = new URL(input, 'https://battle.invalid') } catch { return null }
  const t = url.searchParams.get('ticket')
  return t && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(t) ? t : null
}

const VALID_ZONE = new Set(['sea', 'lake', 'mountain', 'cave', 'grass', 'route'])
export const safeZone = (zone) => VALID_ZONE.has(zone) ? zone : 'grass'
