import { useEffect, useRef } from 'react'
import { TYPE_DATA } from 'components/pokemon-page/type-data.mjs'
import { METHOD_VI, titleCase } from './format.mjs'
import { CLASS_LABELS, EFFECT_LABELS, presentationFor } from './movePresentation.mjs'
import { MoveSubModal } from './movePickerStyles'

export type DetailTarget = {
  move: string
  info?: any
  method?: string
  level?: number
  reason?: string | null
  canSelect?: boolean
} | null

export default function MoveDetailModal({
  target,
  catalogue,
  onSelect,
  onClose,
}: {
  target: DetailTarget
  catalogue: any
  onSelect?: (move: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (target && !d.open) d.showModal()
    if (!target && d.open) d.close()
  }, [target])

  const p = target ? presentationFor(target.move, target.info ?? {}, catalogue) : null
  const type = p ? (TYPE_DATA as any)[p.type] : null
  return (
    <MoveSubModal
      ref={ref}
      aria-labelledby="mp-detail-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <header>
        <h3 id="mp-detail-title">{target ? titleCase(target.move) : 'Chi tiết chiêu'}</h3>
        <button type="button" aria-label="Đóng chi tiết" onClick={onClose}>✕</button>
      </header>
      {p && target && (
        <div className="mp-modal-body">
          <div className="mp-detail-badges">
            <span className="mp-detail-type" style={{ background: type?.color ?? '#888' }}>
              {type?.label ?? 'Chưa rõ hệ'}
            </span>
            <span className="mp-detail-chip">{(CLASS_LABELS as any)[p.class] ?? 'Chưa phân loại'}</span>
            {p.effects.map((e: string) => (
              <span key={e} className="mp-detail-chip">{(EFFECT_LABELS as any)[e] ?? e}</span>
            ))}
          </div>
          <p className="mp-detail-stats">
            Sức {p.power ?? '—'} · Chính xác {p.accuracy == null ? '—' : `${p.accuracy}%`} · PP {p.pp ?? '—'}
          </p>
          <p className="mp-detail-desc">{p.descriptionVi}</p>
          {target.method && (
            <p className="mp-meta">
              Cách học: {(METHOD_VI as any)[target.method] ?? target.method}
              {target.method === 'level-up' ? ` (cấp ${target.level ?? 1})` : ''}
            </p>
          )}
          {target.reason && <p className="mp-detail-note">Chưa thể chọn: {target.reason}</p>}
          {p.disclaimer && <p className="mp-detail-note">{p.disclaimer}</p>}
        </div>
      )}
      <footer className="mp-modal-foot">
        <button type="button" onClick={onClose}>Đóng</button>
        {target?.canSelect && onSelect && (
          <button
            type="button"
            data-primary
            onClick={() => {
              onSelect(target.move)
              onClose()
            }}
          >
            Chọn so sánh
          </button>
        )}
      </footer>
    </MoveSubModal>
  )
}
