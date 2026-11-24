/** A battle link carries only its one-use ticket (see progress.mjs) and the region to return to. */
export function battleUrl({ ticket, region }) {
  const query = new URLSearchParams({ ticket: String(ticket) })
  if (region) query.set('region', String(region))
  return `/doi-khang?${query}`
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
