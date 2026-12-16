/** Match a public species snapshot to this player's eligible individuals. No writes or build edits. */
export function matchRoster(snapshot, owned, slots) {
  const limit = Number.isFinite(slots) ? Math.max(0, Math.min(6, Math.floor(slots))) : 0
  const source = Array.isArray(snapshot) ? snapshot.slice(0, 6) : []
  const pool = (Array.isArray(owned) ? owned : []).filter((p) => p?.eligible === true && typeof p.uid === 'string' && p.uid && Number.isInteger(p.species) && p.species > 0)
  const ids = [], missing = [], overflow = [], used = new Set()
  for (const [index, entry] of source.entries()) {
    if (!entry || !Number.isInteger(entry.species) || entry.species <= 0) continue
    const gap = { index, species: entry.species }
    if (ids.length >= limit) { overflow.push(gap); continue }
    const distance = (p) => Number.isFinite(entry.level) && Number.isFinite(p.level) ? Math.abs(entry.level - p.level) : 0
    const matches = pool.filter((p) => p.species === entry.species && !used.has(p.uid))
      .sort((a, b) => distance(a) - distance(b) || (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0))
    if (!matches.length) { missing.push(gap); continue }
    ids.push(matches[0].uid)
    used.add(matches[0].uid)
  }
  return { ids, missing, overflow }
}
