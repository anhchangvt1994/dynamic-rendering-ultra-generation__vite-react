const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

/**
 * The red-versus-blue bar: red is the player. `winrate` = { p0, p1, draws } from the simulation; draws are left out
 * of the shares. Returns { redPct, bluePct, label } with each share kept in 5..95 so both colours stay visible.
 */
export function tugFrom(winrate, playerSide = 0) {
  if (!winrate) return { redPct: 50, bluePct: 50, label: 'Đang tính…' }
  const mine = playerSide === 0 ? winrate.p0 : winrate.p1
  const theirs = playerSide === 0 ? winrate.p1 : winrate.p0
  const total = mine + theirs
  if (total <= 0) return { redPct: 50, bluePct: 50, label: 'Cân bằng' }
  const share = Math.round((100 * mine) / total)
  const redPct = clamp(share, 5, 95)
  const diff = Math.abs(2 * share - 100)
  const who = share > 50 ? 'Đỏ' : 'Xanh'
  const label = diff <= 10 ? 'Cân bằng' : diff <= 40 ? `${who} nhỉnh hơn ${diff}%` : diff <= 70 ? `${who} chiếm ưu thế` : `${who} áp đảo`
  return { redPct, bluePct: 100 - redPct, label }
}
