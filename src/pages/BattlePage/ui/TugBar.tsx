import { tugFrom } from './tug.mjs'

export default function TugBar({ winrate }: { winrate: { p0: number; p1: number; draws: number } | null }) {
  const t = tugFrom(winrate)
  return (
    <div className="bt-tug" role="img" aria-label={`Tỉ lệ thắng ước tính: bạn ${t.redPct}%, đối thủ ${t.bluePct}%`}>
      <div className="bt-tug-head">
        <span style={{ color: '#c4202f' }}>ĐỎ · BẠN {t.redPct}%</span>
        <span className="bt-chip" data-tone="gold">{t.label} · ước tính từ mô phỏng</span>
        <span style={{ color: '#2255c4' }}>{t.bluePct}% · XANH</span>
      </div>
      <div className="bt-tug-bar">
        <div className="bt-tug-red" style={{ width: `${t.redPct}%` }} />
        <div className="bt-tug-knob" style={{ left: `${t.redPct}%` }} />
      </div>
    </div>
  )
}
