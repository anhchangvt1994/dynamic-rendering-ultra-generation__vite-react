/** Keep the whole bench visible even when no switch is legal; engine legality remains authoritative. */
export function benchView(state, unit, switches, taken = new Set()) {
  const side = state.sides[unit.side ?? 0]
  const bench = side.team.filter(c => !side.active.includes(c.uid))
  const alive = bench.filter(c => !c.fainted && c.hp > 0)
  const v = unit.volatile ?? {}
  let reason = null
  if (!bench.length) reason = 'Đội hình không có Pokémon dự bị.'
  else if (!alive.length) reason = 'Không còn Pokémon dự bị đủ sức chiến đấu.'
  else if (!switches.length) {
    if (v.ingrain || v.noRetreat || v.trapped || state.field.fairyLock > 0) reason = 'Pokémon đang bị giữ chân, chưa thể đổi.'
    else if (v.recharge) reason = 'Pokémon đang hồi sức, chưa thể đổi trong lượt này.'
    else if (v.charging || v.locked) reason = 'Pokémon đang bị khóa vào chiêu, chưa thể đổi trong lượt này.'
    else reason = 'Chưa thể đổi Pokémon trong lượt này.'
  }
  return {
    reason,
    members: bench.map(c => ({
      ...c,
      reason: c.fainted || c.hp <= 0 ? 'Đã ngất'
        : taken.has(c.uid) ? 'Đã chọn thay cho đồng đội'
        : switches.includes(c.uid) ? null : reason ?? 'Chưa thể vào sân',
    })),
  }
}
