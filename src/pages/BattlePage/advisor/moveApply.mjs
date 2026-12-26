/**
 * Saves a suggested moveset. `deps`: { readMoves(uid) -> four slots, setMove(uid, slot, move | null) }.
 * The game has one call per slot, so nothing is atomic: every moveset is checked before the first write, and a failure half
 * way puts the written slots back. Rejects with code 'stale' | 'aborted' (nothing written), 'reverted' (put back) or
 * 'partial' (`uids` still carry some new moves).
 */
const fail = (code, message, extra) => Object.assign(Error(message), { code, ...extra })

const differs = (want, saved) => want.some((move, slot) => (saved[slot] ?? null) !== move)

export async function applyMoveChanges(deps, members, { signal = null } = {}) {
  const changed = members.filter((m) => m.changes.length)
  const cancelled = () => { if (signal?.aborted) throw fail('aborted', 'Cancelled') }
  cancelled()
  const now = await Promise.all(changed.map((m) => deps.readMoves(m.uid)))
  cancelled()
  if (changed.some((m, i) => differs(m.before, now[i]))) {
    throw fail('stale', 'Bộ chiêu đã đổi từ lúc gợi ý. Hãy gợi ý lại.')
  }
  // from here on the writes finish or are put back, even if the card is closed
  const written = []
  try {
    // what cannot be put back goes last: a failure before it costs nothing
    const writes = changed.flatMap((m) => m.changes.map((c) => ({ uid: m.uid, ...c }))).sort((x, y) => Number(Boolean(x.lost)) - Number(Boolean(y.lost)))
    for (const w of writes) {
      written.push(w) // before the call: a lost answer may still have been saved
      await deps.setMove(w.uid, w.slot, w.to)
    }
  } catch (e) {
    for (const w of written.reverse()) {
      try { await deps.setMove(w.uid, w.slot, w.from) } catch { /* judged below by what is really saved */ }
    }
    const uids = []
    for (const m of changed.filter((x) => written.some((w) => w.uid === x.uid))) {
      const saved = await deps.readMoves(m.uid).catch(() => null)
      if (!saved || differs(m.before, saved)) uids.push(m.uid)
    }
    if (uids.length) throw fail('partial', `${e.message}. Một số Pokémon mới đổi được một phần chiêu.`, { uids })
    throw fail('reverted', `${e.message}. Chiêu vẫn như trước khi bấm.`)
  }
}

/** Why a move could not be set again now (its picker row says so, or there is none), else null. An empty slot always can. */
export function learnBackReason(rows, move) {
  if (!move) return null
  const row = rows?.find((r) => r.move === move)
  return row ? row.reason : 'Loài này không học được'
}

/**
 * Undo of saved changes with the picker rows of now: `back` can be written, `kept` are the moves that cannot return yet.
 * `saved` (uid -> slots of now): evolving may have dropped a new move, which leaves its slot empty and is no reason to refuse.
 */
export function undoChanges(members, options, saved = new Map()) {
  const kept = []
  const back = inverseChanges(members).map((inverse) => {
    const now = saved.get(inverse.uid)
    const onlyDropped = now && inverse.before.every((move, slot) => (now[slot] ?? null) === move || now[slot] == null)
    const before = onlyDropped ? inverse.before.map((_, slot) => now[slot] ?? null) : inverse.before
    const m = { ...inverse, before, changes: inverse.changes.map((c) => ({ ...c, from: before[c.slot] })) }
    const changes = m.changes.filter((c) => {
      const reason = learnBackReason(options.get(m.uid), c.to)
      if (reason) kept.push({ uid: m.uid, move: c.to, reason })
      return !reason
    })
    return { ...m, changes, after: m.before.map((move, slot) => changes.find((c) => c.slot === slot)?.to ?? (changes.some((c) => c.slot === slot) ? null : move)) }
  })
  return { back, kept }
}

export const inverseChanges = (members) => members.map((m) => ({
  uid: m.uid, before: m.after, after: m.before, changes: m.changes.map((c) => ({ slot: c.slot, from: c.to, to: c.from })),
}))
