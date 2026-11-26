import { useEffect, useRef } from 'react'
import { CLASS_LABELS, EFFECT_LABELS } from './movePresentation.mjs'
import { MoveSubModal } from './movePickerStyles'

export default function MoveFilterModal({
  open,
  damageClass,
  effects,
  hasCatalogue,
  matchedCount,
  onDamageClass,
  onToggleEffect,
  onReset,
  onClose,
}: {
  open: boolean
  damageClass: string
  effects: string[]
  hasCatalogue: boolean
  matchedCount: number
  onDamageClass: (id: string) => void
  onToggleEffect: (id: string) => void
  onReset: () => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <MoveSubModal
      ref={ref}
      aria-labelledby="mp-filter-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <header>
        <h3 id="mp-filter-title">Bộ lọc chiêu thức</h3>
        <button type="button" aria-label="Đóng bộ lọc" onClick={onClose}>✕</button>
      </header>
      <div className="mp-modal-body">
        <p className="mp-filter-label">Dạng sát thương</p>
        <div className="mp-modal-chips" role="group" aria-label="Dạng sát thương">
          {[['all', 'Tất cả'], ...Object.entries(CLASS_LABELS)].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={damageClass === id} onClick={() => onDamageClass(id)}>
              {label}
            </button>
          ))}
        </div>
        <p className="mp-filter-label">Công dụng · có thể chọn nhiều</p>
        <div className="mp-modal-chips" role="group" aria-label="Công dụng">
          {Object.entries(EFFECT_LABELS).map(([id, label]) => (
            <button
              key={id}
              type="button"
              disabled={!hasCatalogue}
              aria-pressed={effects.includes(id)}
              onClick={() => onToggleEffect(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <footer className="mp-modal-foot">
        <button type="button" onClick={onReset}>Xóa bộ lọc</button>
        <button type="button" data-primary onClick={onClose}>Xem {matchedCount} chiêu</button>
      </footer>
    </MoveSubModal>
  )
}
