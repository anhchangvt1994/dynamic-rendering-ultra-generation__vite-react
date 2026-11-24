import { BattleStyle } from 'pages/BattlePage/styles'

/** Stable loading shell while the battle route's engine and sprite code load. */
export default function BattleSkeleton() {
  return <BattleStyle data-page-skeleton role="status" aria-busy="true" aria-label="Đang chuẩn bị trận đấu…"><div className="bt-veil"><div><div className="bt-ball" /><p>Đang chuẩn bị trận đấu…</p></div></div></BattleStyle>
}
