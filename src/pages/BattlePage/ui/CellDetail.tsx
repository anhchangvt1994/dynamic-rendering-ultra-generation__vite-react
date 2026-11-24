import { MOVES } from '../data/battle-data.mjs'
import { REASON_TEXT } from './cellPreview.mjs'
import { arrowsFor, effectLabel } from './CellBars'
const fill = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '')

/** Three fixed lines for the picked cell: where and at what cost, what it deals, what it may take and why. */
export default function CellDetail({ p, nameOf, moveId, stacked = false }: { p: any; nameOf: (uid: string | null) => string; moveId: string | null; stacked?: boolean }) {
  const WORD = arrowsFor(stacked)
  const moveName = (id: string | null) => (id ? (MOVES as any)[id]?.name ?? id : '')
  const head = p ? (p.path.length ? `${p.path.map((d: string) => WORD[d]).join(' ')} Đi ${p.path.length} ô · −${p.energy} năng lượng` : 'Đứng yên') : 'Chọn một ô để xem ước tính'
  const deal = !p
    ? ''
    : p.deal
      ? `⚔ ${moveName(moveId)} gây ${pctOf(p.deal.min, p.deal)}–${p.deal.pct}% HP${p.note ? ` · ${p.note}` : ''}`
      : effectLabel(p.effects) ? `✨ ${moveName(moveId)}: ${effectLabel(p.effects)}` : '⚔ Chưa chọn chiêu'
  const take = !p ? '' : p.take.move ? `🛡 Nhận tối đa ${p.take.pct}% HP (${moveName(p.take.move)} của ${nameOf(p.take.foe)})` : '🛡 Không nhận sát thương'
  const r = p?.reason
  const why = r && r.code !== 'none'
    ? fill(REASON_TEXT[r.code as keyof typeof REASON_TEXT], { status: r.status ?? '', chance: String(r.chance ?? ''), move: moveName(r.move ?? null), foe: nameOf(r.foe ?? null), ally: nameOf(r.ally ?? null) })
    : ''
  return (
    <section className="bt-cd" aria-live="polite" aria-label="Ước tính ô đã chọn">
      <span className="bt-cd-line bt-cd-head">{head}</span>
      <span className="bt-cd-line" data-tone="deal">{deal}</span>
      <span className="bt-cd-line" data-tone="take">{take}{why ? ` · ${why}` : ''}</span>
      {p?.others?.length > 0 && (
        <ul className="bt-cd-others" aria-label="Mục tiêu khác cũng trúng">
          {p.others.map((o: any) => <li key={o.uid}>{o.ally ? '⚠ ' : '+ '}{nameOf(o.uid)} {o.min}–{o.max} HP{o.pierce ? ' (xuyên)' : o.ally ? ' (đồng đội)' : ''}</li>)}
        </ul>
      )}
    </section>
  )
}

const pctOf = (n: number, deal: any) => (deal.max > 0 ? Math.round((n / deal.max) * deal.pct) : 0)
