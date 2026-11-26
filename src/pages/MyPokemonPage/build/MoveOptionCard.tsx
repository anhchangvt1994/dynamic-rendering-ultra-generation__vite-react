import type { CSSProperties } from 'react'
import { TYPE_DATA } from 'components/pokemon-page/type-data.mjs'
import { titleCase, METHOD_VI } from './format.mjs'
import { CLASS_LABELS, EFFECT_LABELS, presentationFor } from './movePresentation.mjs'

export default function MoveOptionCard({
  row,
  catalogue,
  selected,
  current,
  reason,
  busy,
  onSelect,
  onDetail,
}: {
  row: any
  catalogue: any
  selected: boolean
  current: boolean
  reason: string | null
  busy: boolean
  onSelect: () => void
  onDetail: () => void
}) {
  const p = presentationFor(row.move, row, catalogue)
  const type = (TYPE_DATA as any)[p.type]
  return (
    <li className="mp-card" data-selected={selected || undefined} style={{ '--tc': type?.color } as CSSProperties}>
      <button
        type="button"
        className="mp-option"
        aria-pressed={selected}
        disabled={busy}
        aria-label={`So sánh ${titleCase(row.move)}${reason ? ` · ${reason}` : ''}`}
        onClick={() => !busy && onSelect()}
      >
        <b>{titleCase(row.move)}{current ? ' · Đang dùng' : ''}</b>
        <p className="mp-meta">
          {type?.label ?? 'Chưa rõ hệ'} · {(CLASS_LABELS as any)[p.class] ?? 'Chưa phân loại'}
          <br />
          Sức {p.power ?? '—'} · Chính xác {p.accuracy == null ? '—' : `${p.accuracy}%`} · PP {p.pp ?? '—'}
        </p>
        {p.effects.length > 0 && (
          <div className="mp-tags">
            {p.effects.map((e: string) => <span key={e}>{(EFFECT_LABELS as any)[e]}</span>)}
          </div>
        )}
        <p className={reason ? 'mp-lock' : 'mp-meta'}>
          {reason ?? `${(METHOD_VI as any)[row.method]}${row.method === 'level-up' ? ` ${row.level}` : ''}`}
        </p>
      </button>
      <button
        type="button"
        className="mp-detail-btn"
        aria-label={`Chi tiết ${titleCase(row.move)}`}
        onClick={onDetail}
      >
        Chi tiết
      </button>
    </li>
  )
}
