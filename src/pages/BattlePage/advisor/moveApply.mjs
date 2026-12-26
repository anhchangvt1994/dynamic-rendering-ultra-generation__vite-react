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
    for (const m of changed) for (const c of m.changes) {
      written.push({ uid: m.uid, ...c }) // before the call: a lost answer may still have been saved
      await deps.setMove(m.uid, c.slot, c.to)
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

export const inverseChanges = (members) => members.map((m) => ({
  uid: m.uid, before: m.after, after: m.before, changes: m.changes.map((c) => ({ slot: c.slot, from: c.to, to: c.from })),
}))
