import { memo } from 'react'
import { STUCK_LABEL } from './cellPreview.mjs'

// side by side the net is to the right of the player's court; stacked on a phone it is above it
export const arrowsFor = (stacked: boolean): Record<string, string> => (stacked ? { up: '↑', down: '↓', left: '←', right: '→' } : { up: '→', down: '←', left: '↑', right: '↓' })
const STAT: Record<string, string> = { atk: 'Công', def: 'Thủ', spa: 'C.ĐB', spd: 'T.ĐB', spe: 'Tốc', acc: 'C.xác', eva: 'Né' }
const STATUS: Record<string, string> = { brn: 'Bỏng', par: 'Tê liệt', psn: 'Độc', tox: 'Độc nặng', slp: 'Ngủ', frz: 'Băng' }

/** Short label of a support move's first effect ("Công +2", "Tê liệt", "Hồi 1/2"). */
export function effectLabel(effects: any[]): string | null {
  const e = effects?.[0]
  if (!e) return null
  if (e.kind === 'boost') return `${STAT[e.stat] ?? e.stat} ${e.stages > 0 ? '+' : '−'}${Math.abs(e.stages)}`
  if (e.kind === 'status') return STATUS[e.status] ?? e.status
  if (e.kind === 'heal') return `Hồi ${e.id}`
  return 'Hiệu ứng'
}

/** Arrow, a green "deal" bar and a red "take" bar, a lock badge. Fixed sizes: only the bar widths change. */
const CellBars = memo(function CellBars({ p, stacked = false }: { p: any; stacked?: boolean }) {
  const ARROW = arrowsFor(stacked)
  const arrow = p.path.length ? p.path.map((d: string) => ARROW[d] ?? '').join('') : '•'
  const fx = p.deal ? null : effectLabel(p.effects)
  return (
    <span className="bt-cb" data-off={!p.affordable || p.blockedAll} aria-hidden="true">
      <span className="bt-cb-arrow">{arrow}</span>
      {p.deal ? <i className="bt-cb-deal" style={{ ['--pct' as string]: `${p.deal.pct}%` }} /> : fx ? <span className="bt-cb-fx">{fx}</span> : <i className="bt-cb-gap" />}
      <i className="bt-cb-take" style={{ ['--pct' as string]: `${p.take.pct}%` }} />
      {(p.stuck || !p.affordable || p.allyHere) && (
        <span className="bt-cb-badges">
          {p.stuck && <span className="bt-cb-lock">🔒 {p.stuck.chance === 100 ? (STUCK_LABEL as any)[p.stuck.reason] ?? '' : `${p.stuck.chance}%`}</span>}
          {!p.affordable && <span className="bt-cb-lock">⚡</span>}
          {p.allyHere && <span className="bt-cb-lock">⚠</span>}
        </span>
      )}
    </span>
  )
})
export default CellBars

/** Screen-reader summary for a cell's aria-label. */
export const cellSummary = (p: any) =>
  `${p.deal ? `gây ${Math.round((p.deal.min / Math.max(1, p.deal.max)) * p.deal.pct)}–${p.deal.pct}%, ` : ''}nhận tối đa ${p.take.pct}%${p.stuck ? `, ${p.stuck.chance}% bị kẹt` : ''}`
